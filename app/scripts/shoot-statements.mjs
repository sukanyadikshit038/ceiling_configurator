// Takes the Statement Solution pictures, once, and saves them as files.
//
// Asked for: "in fly and pebble, instead of drawing in real time for statement
// solutions just take pics. save in device in appropriate folder and use it."
// The app's View in detail loads them (lib/statementPictures); this takes
// them, with the app's own renderer — the one that drew them live before
// (lib/statementShots) — in a headless browser:
//
//   assets/previews/statement/fly/<design id>.webp
//   assets/previews/statement/pebble/<design id>.webp
//
// RUN IT AGAIN when a design is added or changed. One the app offers with no
// picture saved shows its textures, saying "Picture not available".
//
//   npm run dev                                  (the app, in another terminal)
//   node scripts/shoot-statements.mjs [--app http://localhost:5190/ceiling/]
//                                     [--only fly|pebble] [--chrome <chrome.exe>]
//
// Against the DEV server: the camera is put on the page only there (main.jsx).
//
// NEEDS puppeteer-core, which is not one of the app's dependencies (it is a
// download, and only this script wants it). Install it where you like and say
// where, or install it here:
//   PUPPETEER_CORE_DIR=<a folder whose node_modules has puppeteer-core> node scripts/shoot-statements.mjs
// and a Chrome or Chromium: --chrome, or CHROME, else the usual Windows place.
//
// The pictures are UniVicoustic's designs, and assets/ is kept out of the
// repo as a whole (.gitignore), so they are never committed.

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { STATEMENT_TYPES, statementPictureFile } from '../src/lib/statementPictures.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const ASSET_DIR = path.resolve(process.env.ASSET_DIR ?? path.join(here, '..', '..', 'assets'))

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : null
}
const APP = arg('app') ?? process.env.APP_URL ?? 'http://localhost:5190/ceiling/'
const ONLY = arg('only')
const CHROME = arg('chrome') ?? process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const types = ONLY ? STATEMENT_TYPES.filter((t) => t === ONLY) : STATEMENT_TYPES
if (!types.length) {
  console.error(`--only must be one of: ${STATEMENT_TYPES.join(', ')}`)
  process.exit(2)
}

async function loadPuppeteer() {
  const from = process.env.PUPPETEER_CORE_DIR
  try {
    const req = createRequire(from ? path.join(path.resolve(from), 'x.js') : import.meta.url)
    const mod = await import(pathToFileURL(req.resolve('puppeteer-core')).href)
    return mod.default ?? mod
  } catch {
    console.error('puppeteer-core was not found. It is not one of the app\'s dependencies — install it somewhere\n'
      + 'and give that folder as PUPPETEER_CORE_DIR (see the top of this file).')
    process.exit(2)
  }
}

const puppeteer = await loadPuppeteer()
const gpu = process.platform === 'win32'
  ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--enable-gpu', '--ignore-gpu-blocklist']
const browser = await puppeteer.launch({ executablePath: CHROME, protocolTimeout: 0, args: ['--window-size=1500,920', ...gpu] })
let failed = 0
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.warn('  page error:', e.message))
  await page.setViewport({ width: 1500, height: 920 })
  await page.goto(APP, { waitUntil: 'networkidle2', timeout: 120000 })
  // a fresh start: nothing kept from an earlier visit (a ceiling colour, a draft)
  await page.evaluate(() => { try { localStorage.clear() } catch { /* none */ } })
  await page.reload({ waitUntil: 'networkidle2', timeout: 120000 })
  try {
    await page.waitForFunction(() => !!window.__ceiling && !!window.__statementShots, { timeout: 60000 })
  } catch {
    console.error(`No camera on ${APP} — run this against the DEV server (npm run dev), not a build.`)
    process.exit(2)
  }
  await page.evaluate(() => window.__ceiling.getState().closeLanding?.())

  for (const type of types) {
    const ids = await page.evaluate((t) => window.__statementShots.designs(t), type)
    console.log(`${type}: ${ids.length} designs`)
    const dir = path.join(ASSET_DIR, path.dirname(statementPictureFile(type, 'x')))
    fs.mkdirSync(dir, { recursive: true })
    // all asked for at once: the app's own queue takes them a few at a time
    const urls = await page.evaluate((t, list) => Promise.all(list.map((id) => window.__statementShots.take(t, id))), type, ids)
    let bytes = 0
    ids.forEach((id, n) => {
      const url = urls[n]
      if (!url) { failed++; console.warn(`  ${id}: NO PICTURE — its textures will show; run this again`); return }
      const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
      fs.writeFileSync(path.join(ASSET_DIR, statementPictureFile(type, id)), buf)
      bytes += buf.length
    })
    // pictures of designs no longer offered: said, never deleted
    const known = new Set(ids.map((id) => path.basename(statementPictureFile(type, id))))
    const stale = fs.readdirSync(dir).filter((f) => !known.has(f))
    console.log(`  saved ${ids.length - urls.filter((u) => !u).length} to ${path.relative(process.cwd(), dir)} — ${(bytes / 1024).toFixed(0)} KB`)
    if (stale.length) console.log(`  not offered any more (left where they are): ${stale.join(', ')}`)
  }
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
