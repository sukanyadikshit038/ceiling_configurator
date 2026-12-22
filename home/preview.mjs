// node home/preview.mjs — the chooser page on http://localhost:4291/, to look
// at while editing it. It serves home/ at / and the ceiling app's public files
// (the wordmark, the favicon, the room pictures) at /ceiling/, where the live
// page finds them. The two markers' links (/wall/, /ceiling/) go nowhere here.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.HOME_PORT ?? 4291)
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain' }

http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const [root, rel] = url.startsWith('/ceiling/')
    ? [path.join(here, '..', 'app', 'public'), url.slice('/ceiling/'.length)]
    : [here, url === '/' ? 'index.html' : url.slice(1)]
  const file = path.resolve(root, rel)
  if (!file.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' })
    return res.end('not here (only the chooser and its wordmark are served)')
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  fs.createReadStream(file).pipe(res)
}).listen(PORT, () => console.log(`  [home] http://localhost:${PORT}/`))
