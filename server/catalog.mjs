// The asset catalogue: which models and textures exist, and what they measure.
//
// Eight documents, served by NAME at /api/catalog/:name. Three are BUILT —
// app/scripts/build-manifest.mjs measures every model with three.js and lists
// every ceiling-tile texture — and rebuilt here whenever one of their sources
// changes. One is built by the Cloud Series artwork script, which is run by
// hand because it makes images. The rest are supplied data, read as they are.
//
// WHY THE API AND NOT A STATIC FILE. A browser cannot list a folder, so
// "drop a model in and it appears" has always needed a generated catalogue.
// That used to be the dev server's job, which meant production had whatever
// catalogue was baked in at the last frontend build: a new texture needed a
// rebuild and a redeploy of an app that had not changed. And when the files
// move to their own S3 bucket, the bucket cannot build anything — so the
// catalogue belongs with the server that can.

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { APP_DIR, ASSET_DIR } from './paths.mjs'
// Dependency-free on purpose — see the file. The SAME predicate the builder's
// own folders are described by, so the watcher cannot drift from the builder.
import { isCatalogSource } from '../app/scripts/model-files.mjs'

/**
 * Every document the frontend may ask for, by name.
 *
 * A NAME, NEVER A PATH. The request picks a key and this table supplies the
 * file, so no string from a URL ever reaches the filesystem. Looked up with
 * Object.hasOwn, so `__proto__` and `constructor` are not documents either.
 */
export const DOCUMENTS = Object.freeze({
  models:                { file: 'models/manifest.json', built: true },
  'tile-patterns':       { file: 'textures/ceiling-tiles/patterns.json', built: true },
  'tile-wood-classic':   { file: 'textures/ceiling-tiles/wood-classic/manifest.json', built: true },
  'cloud-series':        { file: 'textures/clouds/cloud-series/manifest.json' },
  'pebble-statement':    { file: 'textures/pebble/statement/manifest.json' },
  textiles:              { file: 'textures/baffles/designer-textile/textures.json' },
  'baffle-wood-classic': { file: 'textures/baffles/wood-classic/manifest.json' },
  'colour-core':         { file: 'colour-core-textures.json' },
  'colour-core-ombre':   { file: 'flat-colour-core-ombre-textures.json' },
})

export const isDocument = (name) => Object.hasOwn(DOCUMENTS, name)

// ---------------------------------------------------------------------------
// READING
// ---------------------------------------------------------------------------

const cache = new Map()

/**
 * A document's text, re-read only when the file under it has changed.
 *
 * Returns { text, etag, updatedAt }, or { missing } when the file is not there,
 * or { invalid } when it is not JSON and there is no earlier copy to fall back
 * on. Null for a name that is not a document.
 *
 * NEVER A HALF-WRITTEN FILE. The builder writes these in place, so a request
 * that lands mid-write reads a truncated document — and a truncated manifest
 * breaks every module that parses it, which is five of them. So the text is
 * parsed before it is trusted, and if it does not parse, the last copy that did
 * is served instead. A hand edit with a typo gets the same treatment, plus a
 * line in the log saying which file.
 */
export function readDocument(name) {
  if (!isDocument(name)) return null
  const doc = DOCUMENTS[name]
  const file = path.join(ASSET_DIR, doc.file)

  // GONE MEANS GONE. The builder truncates and rewrites, it never deletes, so a
  // failed stat is a file somebody removed — and serving the cached copy of it
  // would advertise assets that no longer exist.
  let st
  try { st = fs.statSync(file) } catch { cache.delete(name); return { missing: true } }
  const stamp = `${st.size}:${st.mtimeMs}`
  const hit = cache.get(name)
  if (hit && hit.stamp === stamp) return hit

  let text
  try { text = fs.readFileSync(file, 'utf8') } catch { return hit ?? { missing: true } }
  try {
    JSON.parse(text)
  } catch {
    console.error(`  [catalog] ${doc.file} is not valid JSON right now`
      + (hit ? ' — serving the last copy that was' : ''))
    return hit ?? { invalid: true }
  }

  const etag = `"${crypto.createHash('sha1').update(text).digest('base64url').slice(0, 20)}"`
  const entry = { stamp, text, etag, updatedAt: st.mtime.toISOString() }
  cache.set(name, entry)
  return entry
}

/** What the catalogue holds: each document, whether it is there, and when it last changed. */
export function listDocuments() {
  return Object.entries(DOCUMENTS).map(([name, doc]) => {
    const d = readDocument(name)
    return { name, built: !!doc.built, available: !!d?.text, updatedAt: d?.updatedAt ?? null }
  })
}

// ---------------------------------------------------------------------------
// BUILDING
// ---------------------------------------------------------------------------

const BUILDER = path.join(APP_DIR, 'scripts', 'build-manifest.mjs')
let building = false
let queued = null

/**
 * Run the builder, in a CHILD PROCESS.
 *
 * The reason the dev server ran it this way still holds: the builder imports
 * the frontend's own measurement code (src/lib/models.js, modelFins.js), and a
 * long-lived process keeps whatever version of those it first loaded. Imported
 * here, an API left running since breakfast would rebuild the catalogue with
 * breakfast's code. A child process has no cache to be stale — and a model file
 * that crashes three.js takes down the child, not the API.
 *
 * One build at a time. A change that arrives during a build queues ONE more,
 * which picks up everything that changed in the meantime.
 */
export function rebuild(why) {
  return new Promise((resolve) => {
    if (building) { queued = why; resolve(false); return }
    building = true
    const started = Date.now()
    execFile(
      process.execPath,
      ['--no-warnings', BUILDER],
      {
        cwd: APP_DIR,
        // The builder reports every model it corrects, and the default 1 MB of
        // output would kill it partway through a full catalogue.
        maxBuffer: 16 * 1024 * 1024,
        // RESOLVED, not inherited: an ASSET_DIR given as a relative path means
        // one folder to this process and another to a child started in app/.
        env: { ...process.env, ASSET_DIR },
      },
      (err, stdout, stderr) => {
        building = false
        const secs = ((Date.now() - started) / 1000).toFixed(1)
        if (err) {
          const why2 = String(stderr).trim().split('\n').slice(-3).join(' | ') || err.message
          console.error(`  [catalog] rebuild failed (${why}): ${why2}`)
        } else {
          const tail = String(stdout).trim().split('\n').pop()?.trim() ?? ''
          console.log(`  [catalog] ${why}: ${tail} (${secs}s)`)
        }
        if (queued) {
          const next = queued
          queued = null
          rebuild(`${next}, while the last build ran`)
        }
        resolve(!err)
      },
    )
  })
}

/**
 * Rebuild when a file the catalogue is built FROM arrives, changes or goes.
 *
 * Models AND ceiling-tile textures, and every model folder the builder reads.
 * The dev server's watcher used to cover only some model folders, so a new
 * texture, cloud or Fly model sat on disk unlisted until something restarted.
 *
 * Settled for half a second first: dropping twelve textures is twelve events,
 * and copying one 90 MB model is many more. One build for the lot. The
 * builder's own output never matches the filter, so a build cannot set off
 * another one.
 */
export function watchSources() {
  let timer = null
  const changed = new Set()
  let watcher
  try {
    watcher = fs.watch(ASSET_DIR, { recursive: true }, (_event, file) => {
      if (!file || !isCatalogSource(String(file))) return
      changed.add(path.basename(String(file)))
      clearTimeout(timer)
      timer = setTimeout(() => {
        const names = [...changed]
        changed.clear()
        rebuild(names.length === 1 ? `${names[0]} changed` : `${names.length} files changed`)
      }, 500)
    })
  } catch (e) {
    console.error(`  [catalog] cannot watch ${ASSET_DIR} (${e.message}) — restart the API to pick up new assets`)
    return null
  }
  watcher.on('error', (e) => console.error(`  [catalog] watcher: ${e.message}`))
  return watcher
}
