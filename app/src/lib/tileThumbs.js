// Small pictures of the tile panels, for the picker.
//
// The supplied panels are 7205 px square: 2.7 MB for a wood, up to 14 MB for a
// perforation, 66.7 MB across the twenty of them. Using those as the swatch
// images would download the entire range to draw twenty chips the size of a
// fingernail — so each one is decoded once at THUMB_PX and kept.
//
// Kept in localStorage as well as in memory, because the cost is the DOWNLOAD,
// not the decode, and a reload should not pay it again. Twenty chips at 96 px
// come to about 60 KB of JPEG, which sits inside the quota with room to spare;
// the full-size originals never go near it.
//
// The right fix is smaller source files — a 600 mm panel does not need 52
// megapixels — and when those arrive this module keeps working and simply
// finishes sooner.

import { TILE_TEX } from './tiles.js'
import { assetUrl } from './assets.js'

/**
 * A thumb is keyed by its path under the TILES ROOT, not under one range.
 *
 * This module used to prefix every file with Wood Classic's folder, which is
 * fine while that is the only range with pictures. The printed families live a
 * level up — textures/ceiling-tiles/CT2/… against
 * textures/ceiling-tiles/wood-classic/WoodClassic/… — so the caller now says
 * which folder its files are in and the key is the two joined. Two ranges, one
 * cache, no collisions.
 */
const joined = (dir, file) => `${dir}${file}`

const THUMB_PX = 96
// v2: the keys changed shape when the printed families arrived, so the v1
// entries would never be hit again and would sit in the quota forever.
const STORE_KEY = 'univ.tileThumbs.v2'

const thumbs = new Map() // file -> dataURL
const failed = new Set()
const listeners = new Set()
const notify = () => listeners.forEach((l) => l())

// ---------------------------------------------------------------------------
// the browser's copy
// ---------------------------------------------------------------------------

function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return
    for (const [file, url] of Object.entries(JSON.parse(raw))) thumbs.set(file, url)
  } catch {
    // A corrupt or unreadable entry is not worth reporting: the pictures are
    // rebuilt from the images, so the worst case is doing the work again.
  }
}

let writePending = null
function writeStore() {
  // Coalesced: warming a range writes twenty times in a few seconds otherwise,
  // and each write serialises the whole map.
  clearTimeout(writePending)
  writePending = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(thumbs)))
    } catch {
      // Over quota, or storage disabled. Nothing to do about it and nothing
      // lost — the memory cache still serves this session.
    }
  }, 400)
}

readStore()

// ---------------------------------------------------------------------------
// making one
// ---------------------------------------------------------------------------

async function makeThumb(key) {
  // The key is the path INSIDE the asset folder, never a URL — which is why
  // every thumbnail already stored survived the assets moving out of the app.
  const url = assetUrl(key)
  const res = await fetch(url, { cache: 'force-cache' })
  if (!res.ok) throw new Error(String(res.status))
  // WIDTH only, so the height follows the panel. Asking for both made every
  // chip square, and a 1200 x 600 panel is 2:1 — its grain came out at half
  // width, so the two sizes of the same code looked like different woods.
  const bmp = await createImageBitmap(await res.blob(), {
    resizeWidth: THUMB_PX, resizeQuality: 'high',
  })
  const canvas = document.createElement('canvas')
  canvas.width = bmp.width
  canvas.height = bmp.height
  canvas.getContext('2d').drawImage(bmp, 0, 0)
  bmp.close()
  return canvas.toDataURL('image/jpeg', 0.72)
}

// ---------------------------------------------------------------------------
// the queue
// ---------------------------------------------------------------------------
//
// ONE at a time, deliberately. Twenty parallel fetches of a 2.7 MB file would
// saturate the connection and hold up the composite the 3D view is waiting for,
// which is the picture that actually matters. Sequential means the chips fill
// in over a few seconds and everything else stays responsive.

const queue = []
let running = false

async function drain() {
  if (running) return
  running = true
  while (queue.length) {
    const file = queue.shift()
    if (thumbs.has(file) || failed.has(file)) continue
    try {
      thumbs.set(file, await makeThumb(file))
      writeStore()
      notify()
    } catch (e) {
      // Marked failed rather than retried: a missing file will still be missing
      // next time round, and a queue that retries is a queue that never drains.
      failed.add(file)
      console.warn('[tiles] thumbnail', file, e.message)
    }
  }
  running = false
}

/** Ask for pictures of these panels. Returns at once; they arrive as they land. */
export function warmThumbs(files, dir = TILE_TEX) {
  let added = 0
  for (const f of files) {
    if (!f) continue
    const k = joined(dir, f)
    if (thumbs.has(k) || failed.has(k) || queue.includes(k)) continue
    queue.push(k)
    added++
  }
  if (added) drain()
  return added
}

export const thumbFor = (file, dir = TILE_TEX) =>
  (file ? thumbs.get(joined(dir, file)) ?? null : null)

/**
 * A LARGER picture of a face, for the range viewer — written ahead of time by
 * scripts/build-tile-previews.py at 320 px on its shorter side, at the face's
 * own path under previews/ceiling-tiles. A file, not a thumbnail made here:
 * the viewer shows every face of every range, and making those here would be
 * downloading close to 400 MB of originals to draw them.
 *
 * Null for a file outside the tiles root. A face whose copy has not been built
 * 404s, and the viewer falls back to thumbFor — slower, never blank.
 */
const TILES_ROOT = 'textures/ceiling-tiles/'
export function previewUrl(file, dir = TILE_TEX) {
  const key = file ? joined(dir, file) : null
  if (!key?.startsWith(TILES_ROOT)) return null
  return assetUrl(`previews/ceiling-tiles/${key.slice(TILES_ROOT.length).replace(/\.[^./]+$/, '')}.webp`)
}

export function subscribeThumbs(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** A version stamp, so a React subscriber has something stable to compare. */
export const thumbVersion = () => thumbs.size + failed.size * 1000
