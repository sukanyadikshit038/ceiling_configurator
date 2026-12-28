// The API. node:http, no framework.
//
// JSON in and JSON out, one cookie, and the asset files. Express would be a
// dependency tree to parse a body and read a header, and this file is shorter
// than the explanation of why it is not here.
//
//   POST /api/auth/signup   { email, signup_source? } -> { user, created }
//   POST /api/auth/login    { email }            -> { user, created: false }
//        no password since 21 December ("remove the password from login
//        signup"); a password sent by an older page is ignored — auth.mjs
//   POST /api/auth/logout                        -> { ok }
//   GET  /api/auth/me                            -> { user } or 401
//
//   GET    /api/drafts                           -> { drafts: [...] }, newest first
//   POST   /api/drafts     { name, doc, brush, background, thumb } -> { draft }
//   GET    /api/drafts/:id                       -> { draft } with its document
//   GET    /api/drafts/:id/thumb                 -> its picture, a JPEG
//   PATCH  /api/drafts/:id { name }              -> { draft }
//   DELETE /api/drafts/:id                       -> { ok }
//
//   GET  /api/pebble-designs                     -> { designs: [...] }, newest first
//   POST /api/pebble-designs { name, pebbles, prints, preview, replace } -> { design }
//        the Pebble print lab's; signed in, and off in production — see
//        pebbleDesigns.mjs
//
//   GET  /api/catalog                            -> { documents: [...] }
//   GET  /api/catalog/:name                      -> that catalogue document
//   GET  /assets/*                               -> an asset file (until S3)
//
// The drafts' rules are in drafts.mjs, the catalogue and the files in
// catalog.mjs and static.mjs.
//
// EVERY /api PATH IS ALSO UNDER /ceiling — /ceiling/api/auth/me is the same as
// /api/auth/me. In production the app shares its domain with the wall
// configurator and lives at /ceiling/, so that is where it calls the API.
// With ORIGIN_SECRET set, only CloudFront is answered. Both, and who is
// guessing passwords from where, are in edge.mjs.
//
// ---------------------------------------------------------------------------
// THE COOKIE
// ---------------------------------------------------------------------------
//
// httpOnly, so script cannot read it and an XSS bug cannot walk off with the
// session. SameSite=Lax, so another site cannot make a browser use it. Secure
// whenever this is not plain local http — set SECURE_COOKIES=0 to override.
//
// It is an OPAQUE TOKEN, not a JWT: a row in the sessions table, which means
// signing out actually ends the session rather than asking the holder to stop
// using a token that stays valid until it expires.
//
// Path=/ceiling, so it goes to the ceiling's pages and API and not to every
// page of the wall configurator it shares a domain with. It was Path=/: a
// cookie from then is cleared on the next sign-in or sign-out, or a sign-out
// would leave the old one behind, still signed in.

import http from 'node:http'
import { openDb, sweepSessions, SESSION_DAYS } from './db.mjs'
import { API_PORT } from './ports.mjs'
import { logIn, logOut, signUp, whoAmI } from './auth.mjs'
import { DRAFT_BODY, deleteDraft, draftsOf, openDraft, renameDraft, saveDraft, thumbOf } from './drafts.mjs'
import { ASSET_DIR } from './paths.mjs'
import { isDocument, listDocuments, readDocument, rebuild, watchSources } from './catalog.mjs'
import { assetsPresent, serveAsset } from './static.mjs'
import path from 'node:path'
import { DESIGN_BODY, DESIGNS_SUBDIR, labEnabled, listDesigns, saveDesign } from './pebbleDesigns.mjs'
import { COOKIE_PATH, apiPath, clientIp, fromCloudFront } from './edge.mjs'

// Not process.env.PORT — see ports.mjs for the morning this cost.
const PORT = API_PORT
const COOKIE = 'univ_session'
// Set in production only, from SSM / Secrets Manager — never in git. See edge.mjs.
const ORIGIN_SECRET = process.env.ORIGIN_SECRET ?? ''
// An email (a password, from an older page) and, on a sign-up, where the
// browser first came from: seven values of at most 500 characters each
// (db.mjs, SIGNUP_MAX). Anything more is not one.
const MAX_BODY = 8 * 1024
const SECURE = process.env.SECURE_COOKIES !== '0'
  && process.env.NODE_ENV === 'production'

const db = openDb(process.env.DB_FILE)
sweepSessions(db)

// ---------------------------------------------------------------------------
// the small amount of HTTP this needs
// ---------------------------------------------------------------------------

const send = (res, status, body, headers = {}) => {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  })
  res.end(text)
}

/**
 * The request body, with a ceiling on it.
 *
 * Without the limit a POST can hold the process open pushing bytes at it,
 * which is a denial of service anybody can perform with curl. MAX_BODY unless
 * the route says otherwise: saving a draft, a whole ceiling and its picture,
 * passes DRAFT_BODY, and only that route does.
 *
 * Past the limit it stops LISTENING, and the connection is dropped only once
 * the 413 has gone (see the catch below). Dropped at once, as it was, the
 * answer never arrived: the dev proxy saw a dead socket and said the API was
 * not running — measured, a 503 for an oversized draft.
 */
function readBody(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > max) {
        req.removeAllListeners('data')
        req.pause()
        reject(Object.assign(new Error('body too large'), { status: 413 }))
        return
      }
      chunks.push(c)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(new Error('body is not JSON')) }
    })
    req.on('error', reject)
  })
}

const cookieOf = (req, name) => {
  const raw = req.headers.cookie
  if (!raw) return null
  for (const part of raw.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return null
}

const setCookie = (token) => [
  `${COOKIE}=${encodeURIComponent(token)}`,
  'HttpOnly',
  'SameSite=Lax',
  `Path=${COOKIE_PATH}`,
  `Max-Age=${SESSION_DAYS * 24 * 60 * 60}`,
  ...(SECURE ? ['Secure'] : []),
].join('; ')

const clearCookie = (where = COOKIE_PATH) =>
  `${COOKIE}=; HttpOnly; SameSite=Lax; Path=${where}; Max-Age=0${SECURE ? '; Secure' : ''}`

// A cookie set when it was Path=/ (see THE COOKIE above), cleared alongside.
const OLD_COOKIE_PATH = '/'

// ---------------------------------------------------------------------------
// SLOWING DOWN GUESSES
// ---------------------------------------------------------------------------
//
// With no password (auth.mjs) there is nothing to guess but which addresses
// have accounts, and the limit still slows that and keeps a script from
// making sessions as fast as it can ask. Per address and per IP, in memory: a
// restart forgets it, which is the honest limit of a single process and worth
// naming rather than pretending otherwise.
const ATTEMPTS = new Map()
const WINDOW_MS = 15 * 60 * 1000
const MAX_TRIES = 10

function throttled(key) {
  const now = Date.now()
  const hits = (ATTEMPTS.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  ATTEMPTS.set(key, hits)
  return hits.length >= MAX_TRIES
}

const noteAttempt = (key) => ATTEMPTS.get(key)?.push(Date.now()) ?? ATTEMPTS.set(key, [Date.now()])

// ---------------------------------------------------------------------------

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`)
  // /ceiling/api/... is /api/... — one set of routes for both.
  url.pathname = apiPath(url.pathname)
  const route = `${req.method} ${url.pathname}`
  const token = cookieOf(req, COOKIE)

  // Not through CloudFront while the secret is set: nothing else is looked at.
  if (!fromCloudFront(req.headers, ORIGIN_SECRET)) return send(res, 403, { error: 'Forbidden.' })

  try {
    if (route === 'GET /api/auth/me') {
      const user = whoAmI(db, token)
      return user ? send(res, 200, { user }) : send(res, 401, { user: null })
    }

    if (route === 'POST /api/auth/logout') {
      logOut(db, token)
      return send(res, 200, { ok: true }, { 'set-cookie': [clearCookie(), clearCookie(OLD_COOKIE_PATH)] })
    }

    if (route === 'POST /api/auth/signup' || route === 'POST /api/auth/login') {
      const body = await readBody(req)
      // The visitor's own address, not CloudFront's — see edge.mjs.
      const ip = clientIp(req, ORIGIN_SECRET)
      const key = `${ip}|${String(body.email ?? '').toLowerCase()}`
      if (throttled(key)) {
        return send(res, 429, { error: 'Too many attempts. Try again in a few minutes.' })
      }
      noteAttempt(key)

      const out = route.endsWith('signup')
        ? await signUp(db, body)
        : await logIn(db, body)
      if (!out.ok) return send(res, 400, { error: out.error })
      // A success is not an attempt worth counting against the next one.
      ATTEMPTS.delete(key)
      return send(res, 200, { user: out.user, created: out.created }, { 'set-cookie': [setCookie(out.token), clearCookie(OLD_COOKIE_PATH)] })
    }

    // --- drafts ------------------------------------------------------------
    // Signed in or nothing: a draft belongs to an account, and there is no
    // such thing as somebody else's draft to look at.
    if (url.pathname === '/api/drafts' || url.pathname.startsWith('/api/drafts/')) {
      const user = whoAmI(db, token)
      if (!user) return send(res, 401, { error: 'Sign in to use drafts.' })
      const [id, part, ...more] = url.pathname.slice('/api/drafts/'.length).split('/')
      const answer = (out, ok = 200) => (out.ok ? send(res, ok, out) : send(res, out.status, { error: out.error }))

      if (!id && url.pathname === '/api/drafts') {
        if (req.method === 'GET') return send(res, 200, { drafts: draftsOf(db, user) })
        if (req.method === 'POST') return answer(saveDraft(db, user, await readBody(req, DRAFT_BODY)), 201)
      } else if (id && !more.length && part === 'thumb' && req.method === 'GET') {
        const jpeg = thumbOf(db, user, id)
        if (!jpeg) return send(res, 404, { error: 'No picture for that draft.' })
        // A draft is never changed once saved — a rename leaves its picture
        // alone — so the browser may keep this for good. Private: it is one
        // account's ceiling, not something a shared cache should hold.
        res.writeHead(200, {
          'content-type': 'image/jpeg',
          'content-length': jpeg.length,
          'cache-control': 'private, max-age=31536000, immutable',
        })
        return res.end(jpeg)
      } else if (id && !part) {
        if (req.method === 'GET') return answer(openDraft(db, user, id))
        if (req.method === 'PATCH') return answer(renameDraft(db, user, id, (await readBody(req)).name))
        if (req.method === 'DELETE') return answer(deleteDraft(db, user, id))
      }
      return send(res, 404, { error: 'no such endpoint' })
    }

    // --- the Pebble print lab ----------------------------------------------
    // Designs saved as files in the asset folder. Not there at all in
    // production (labEnabled): it writes into the catalogue. Signed in, as
    // drafts are, since it writes at all.
    if (url.pathname === '/api/pebble-designs') {
      if (!labEnabled()) return send(res, 404, { error: 'no such endpoint' })
      const user = whoAmI(db, token)
      if (!user) return send(res, 401, { error: 'Sign in to save Pebble designs.' })
      const dir = path.join(ASSET_DIR, DESIGNS_SUBDIR)
      if (req.method === 'GET') return send(res, 200, { designs: listDesigns(dir) })
      if (req.method === 'POST') {
        const out = saveDesign(dir, await readBody(req, DESIGN_BODY))
        if (out.ok) console.log(`  [pebble-lab] saved "${out.design.name}" (${user.email})`)
        return out.ok
          ? send(res, 201, { design: out.design })
          : send(res, out.status, { error: out.error, ...(out.exists ? { exists: true, slug: out.slug } : {}) })
      }
      return send(res, 404, { error: 'no such endpoint' })
    }

    // --- the catalogue -----------------------------------------------------
    if (route === 'GET /api/catalog') {
      return send(res, 200, { documents: listDocuments() }, { 'cache-control': 'no-cache' })
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/catalog/')) {
      const name = url.pathname.slice('/api/catalog/'.length)
      if (!isDocument(name)) return send(res, 404, { error: 'no such catalogue document' })
      const doc = readDocument(name)
      if (doc.missing) return send(res, 404, { error: `${name} is not there yet — has it been built?` })
      if (doc.invalid) return send(res, 503, { error: `${name} is being rewritten; try again in a moment` })
      // The document's own bytes, not re-serialised: the builder formats them,
      // and parsing and printing 180 KB per request would buy nothing.
      // `no-cache` with an ETag: a browser keeps it and checks, and an unchanged
      // catalogue costs a 304 with no body.
      const headers = { etag: doc.etag, 'cache-control': 'no-cache', 'last-modified': new Date(doc.updatedAt).toUTCString() }
      if (req.headers['if-none-match'] === doc.etag) {
        res.writeHead(304, headers)
        return res.end()
      }
      res.writeHead(200, { ...headers, 'content-type': 'application/json; charset=utf-8' })
      return res.end(doc.text)
    }

    // --- the files ---------------------------------------------------------
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/assets/')) {
      // The RAW path: URL has already folded `..` segments away, but it leaves
      // percent-escapes alone, and an escaped slash is exactly what has to be
      // decoded and checked rather than trusted. static.mjs does both.
      return serveAsset(req, res, url.pathname.slice('/assets/'.length))
    }

    return send(res, 404, { error: 'no such endpoint' })
  } catch (e) {
    // The message goes to the log, not to the caller: a stack trace in a
    // response is a map of the server.
    console.error(`[api] ${route}:`, e.message)
    if (e.status === 413) {
      // The rest of the body is never read: answer, then drop the line.
      res.on('finish', () => req.destroy())
      return send(res, 413, { error: 'That is too big to send.' }, { connection: 'close' })
    }
    return send(res, 400, { error: 'Bad request.' })
  }
})

server.listen(PORT, () => {
  console.log(`  [api] http://localhost:${PORT}  (${process.env.DB_FILE ?? 'server/data/univ.db'})`)
  if (ORIGIN_SECRET) console.log('  [api] ORIGIN_SECRET is set: answering only requests that come through CloudFront')
  if (!assetsPresent()) {
    // Said once, at start, and plainly. The supplied assets are not in the
    // repository, so a fresh checkout has none — and without this line that
    // looks like every model and texture 404ing for no reason.
    console.error(`  [api] no asset folder at ${ASSET_DIR} — models and textures will not load.\n`
      + '        Copy the supplied assets there, or set ASSET_DIR. See the Assets section of app/README.md.')
    return
  }
  console.log(`  [api] assets from ${ASSET_DIR}`)
  // PREBUILT IN PRODUCTION (DEPLOY-CEILING.md 6.6, option B): with
  // CATALOG_BUILD=off the catalogue is built on the machine that uploads the
  // files and copied here with them, and this server never builds. The
  // builder needs every model on disk and up to 3.6 GB of memory, and a build
  // over a folder of documents alone would write an empty catalogue.
  if (process.env.CATALOG_BUILD === 'off') {
    console.log('  [api] CATALOG_BUILD=off: serving the catalogue as uploaded, never rebuilding it')
    return
  }
  // After listening, not before: the first build takes several seconds, and
  // the catalogue already on disk is good enough to serve in the meantime.
  rebuild('scanned on start')
  watchSources()
})

// Housekeeping, not correctness — userForToken already refuses an expired row.
setInterval(() => sweepSessions(db), 60 * 60 * 1000).unref()
