// DESIGNER TEXTILE CLOSE-UPS, CUT IN THE BROWSER: "can wee have designer
// textile textures thumbnails a bit more zoomed in, same for when we hover
// over them".
//
// The thumbnails the catalogue gives are 200 px pictures of the WHOLE panel,
// 1200 x 2800 mm, about 1 KB each: the weave is not in them, and zooming them
// only enlarges the blur. So, as the user put it: "instead of thumbs we just
// import the panels and u show the zoomed in thing for the 5 panels at a
// time". A swatch on screen asks for its panel; at most CLOSE_AT_ONCE panels
// are fetched at a time; each is decoded SHRUNK (as loadTextileSheet does, so
// its 27 megapixels are never held), its centre CLOSE_MM cut out at CLOSE_PX,
// and that small picture is what the swatch wears. The panel goes.
//
// KEPT BETWEEN VISITS in the browser's Cache Storage: a panel is 1-22 MB, and
// fetching the same ones on every visit for a 47 px swatch would be waste. A
// close-up is about 30 KB.
//
// Until a close-up is ready, and if one cannot be made, the swatch keeps its
// thumbnail — see textileSwatchStyle, and ui/TextileCloseups, which does the
// watching.

import { panelFor } from './textiles.js'

/** How much fabric a close-up shows, square, in mm — "300 mm of fabric". */
export const CLOSE_MM = 300
/** Its side in px: the hover pop is 184 px, so this is sharp at 2x. */
export const CLOSE_PX = 368
/** How many panels are fetched at once: "5 panels at a time". */
export const CLOSE_AT_ONCE = 5
/** The panel's width in mm; its photo spans it edge to edge. */
const PANEL_W_MM = 1200
/** Cache Storage name; a new CLOSE_MM or CLOSE_PX makes a new one. */
const CACHE = `univ-textile-close-${CLOSE_MM}-${CLOSE_PX}`

const ready = new Map()     // key -> object URL of the close-up
const failed = new Set()
const running = new Set()
const queue = []            // keys waiting, in the order they were asked for
const wanted = new Map()    // key -> how many swatches on screen want it
const listeners = new Set()

/** The close-up for a key, as an object URL, or null while there is none. */
export const closeupOf = (key) => ready.get(key) ?? null

/** Is one being made, or waiting its turn? */
export const closeupPending = (key) => running.has(key) || queue.includes(key)

/** Told with the key whenever a close-up becomes ready (or cannot be). */
export function subscribeCloseups(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** How many panels are being fetched right now — never more than CLOSE_AT_ONCE. */
export const closeupsRunning = () => running.size

/**
 * A swatch for `key` is on screen: make its close-up, in its turn. Counted,
 * so that two swatches of one fabric (the picker and its View in detail) ask
 * once and both let go before it is dropped from the queue.
 */
export function wantCloseup(key) {
  if (!key) return
  wanted.set(key, (wanted.get(key) ?? 0) + 1)
  if (ready.has(key) || failed.has(key) || running.has(key) || queue.includes(key)) return
  queue.push(key)
  pump()
}

/** A swatch for `key` has left the screen; if none is left, it waits no longer. */
export function unwantCloseup(key) {
  if (!key) return
  const n = (wanted.get(key) ?? 0) - 1
  if (n > 0) { wanted.set(key, n); return }
  wanted.delete(key)
  const at = queue.indexOf(key)
  if (at >= 0) queue.splice(at, 1)
}

function pump() {
  while (running.size < CLOSE_AT_ONCE && queue.length) {
    const key = queue.shift()
    running.add(key)
    makeCloseup(key)
      .then((url) => { if (url) ready.set(key, url); else failed.add(key) })
      .catch((e) => { failed.add(key); console.warn(`[textile close-up] ${key}:`, e.message) })
      .finally(() => {
        running.delete(key)
        listeners.forEach((l) => l(key))
        pump()
      })
  }
}

const cacheKey = (key) => `${globalThis.location?.origin ?? 'http://local'}/__textile-close/${encodeURIComponent(key)}.jpg`

async function openCache() {
  try { return globalThis.caches ? await globalThis.caches.open(CACHE) : null } catch { return null }
}

/** One close-up: from the cache, else cut from its panel. An object URL, or null. */
async function makeCloseup(key) {
  const panel = panelFor(key)
  if (!panel?.panelUrl) return null
  const cache = await openCache()
  const hit = cache ? await cache.match(cacheKey(key)).catch(() => null) : null
  if (hit) return URL.createObjectURL(await hit.blob())

  // Same as loadTextileSheet: fetched with CORS (the CDN answers
  // Access-Control-Allow-Origin: *), decoded at a resize, so the canvas can be
  // read back and the full-size picture never exists.
  const res = await fetch(panel.panelUrl, { mode: 'cors' })
  if (!res.ok) throw new Error(`${res.status} fetching ${key}`)
  const scale = CLOSE_PX / CLOSE_MM                        // px per mm of the close-up
  const bmp = await createImageBitmap(await res.blob(), {
    resizeWidth: Math.round(PANEL_W_MM * scale), resizeQuality: 'high',
  })
  const side = Math.min(CLOSE_PX, bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = CLOSE_PX
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bmp, Math.round((bmp.width - side) / 2), Math.round((bmp.height - side) / 2), side, side, 0, 0, CLOSE_PX, CLOSE_PX)
  bmp.close()
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.86))
  if (!blob) return null
  if (cache) cache.put(cacheKey(key), new Response(blob, { headers: { 'content-type': 'image/jpeg' } })).catch(() => {})
  return URL.createObjectURL(blob)
}

/**
 * A Designer Textile swatch's style: its close-up once there is one, its
 * thumbnail until then, its colour under both. The close-up arrives as the CSS
 * variable --textile-close, set on the element by ui/TextileCloseups — so a
 * swatch needs nothing but this style and `data-textile-close={key}`, and the
 * hover pop, which copies the swatch, shows the close-up too.
 */
export const textileSwatchStyle = (p) => (p ? {
  backgroundColor: p.hex,
  backgroundImage: `var(--textile-close, url("${p.thumbnailUrl}"))`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
} : {})
