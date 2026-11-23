// The asset FILES, at /assets/*, until they move to their own S3 bucket.
//
// When they do, this file stops being used: VITE_ASSET_BASE points the
// frontend at the bucket and nothing asks the API for a texture again. Until
// then, something has to hand a browser 769 MB of models and textures that are
// no longer inside the frontend, and the server that owns their catalogue is
// the obvious thing.
//
// Public, deliberately — the same as the bucket will be. The catalogue says
// what exists; nothing here is a secret, and the app's sign-in is about who can
// use the configurator, not who can download a JPEG of a ceiling tile.
//
// ---------------------------------------------------------------------------
// WHAT IT REFUSES, because a URL is a path somebody else typed
// ---------------------------------------------------------------------------
//
//   - anything that resolves outside the asset folder: `..`, an absolute path,
//     a drive letter, a backslash — checked on the resolved path, and again on
//     the real one, so a symlink cannot point out of it either;
//   - any segment starting with a dot: the builder's .cache, and any dotfile
//     somebody drops in;
//   - a colon anywhere: no asset needs one, and on Windows it is how a drive
//     letter or an alternate data stream gets into a path;
//   - any file type that is not an asset. An allowlist, not a blocklist — so
//     Thumbs.db, desktop.ini and whatever else Windows leaves in an image
//     folder are not served simply because nobody thought to forbid them.
//
// All of those answer 404 rather than 403: telling a prober which paths exist
// but are forbidden is telling them something.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from './paths.mjs'

const TYPES = Object.freeze({
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.fbx': 'application/octet-stream',
  '.json': 'application/json; charset=utf-8',
})

// The real path of the folder, once — so a symlinked or subst'd drive compares
// like with like. Null when the folder is missing, which is reported once at
// start rather than as a 404 per request with no explanation.
let REAL = null
try { REAL = fs.realpathSync(ASSET_DIR) } catch { /* reported by start() */ }

export const assetsPresent = () => REAL !== null

const notFound = (res) => {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
  res.end('not found')
}

const inside = (root, p) => p === root || p.startsWith(root + path.sep)

/**
 * Serve one asset. `rel` is the URL path after /assets/, still percent-encoded.
 */
export function serveAsset(req, res, rel) {
  if (!REAL) return notFound(res)

  let decoded
  try { decoded = decodeURIComponent(rel) } catch { return notFound(res) }
  if (!decoded || decoded.includes('\0') || decoded.includes(':')) return notFound(res)
  if (decoded.split(/[\\/]+/).some((seg) => seg.startsWith('.'))) return notFound(res)

  const type = TYPES[path.extname(decoded).toLowerCase()]
  if (!type) return notFound(res)

  const file = path.resolve(ASSET_DIR, decoded)
  if (!inside(ASSET_DIR, file)) return notFound(res)

  fs.realpath(file, (err, real) => {
    if (err || !inside(REAL, real)) return notFound(res)
    fs.stat(real, (err2, st) => {
      if (err2 || !st.isFile()) return notFound(res)

      // Size and modification time: cheap, and changes whenever the file does.
      // `no-cache` means "check first", not "never keep" — the check is a 304
      // with no body, which for a 6 MB texture is the whole point.
      const etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`
      const headers = {
        'content-type': type,
        etag,
        'last-modified': st.mtime.toUTCString(),
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      }
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, headers)
        return res.end()
      }
      res.writeHead(200, { ...headers, 'content-length': st.size })
      if (req.method === 'HEAD') return res.end()

      const stream = fs.createReadStream(real)
      // A file removed between the stat and the read, or a client that hangs up
      // partway through a 90 MB model: end the response, not the server.
      stream.on('error', () => res.destroy())
      stream.pipe(res)
    })
  })
}
