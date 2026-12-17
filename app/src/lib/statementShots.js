// A picture of each Statement Solution design as the room sees it: one Fly or
// Pebble in that preset, from straight below. Asked for: "Statement solutions
// need a view in detail where each has a pictorial reference of it shown of
// what the statement solution would look like in the bottom view" — see
// ui/StatementViewer.
//
// Taken by the same shooter as the layout presets' cards (shootOnce in
// lib/presetShots, three/PresetShooter, untouched): the sets are rendered in a
// scene of their own, from below, through the live renderer. The ROOM it is
// given is a ceiling cut to the one assembly with a little margin, so the
// design fills its picture rather than sitting small in a whole ceiling.
//
// KEPT, in the browser (IndexedDB), under everything that shapes the picture
// — the design, its textures' files, the ceiling colour behind — so a second
// opening is instant, a reload included. Asked for: "when i open the view in
// detail modal, for some time it shows the previous thumbnails".

import { shootOnce } from './presetShots.js'
import { gridOf } from './grid.js'
import { productCells, useStore } from './store.js'
import { holdStatement, loadStatementTexture, statementTexture } from './pebbleStatement.js'
import { statementPictureParams, statementDesigns, STATEMENT_EXT, STATEMENT_QUALITY } from './statementPictures.js'

/** The picture's longer side, in pixels: a card's, at twice its size. */
export const STATEMENT_PX = 480
/**
 * When it is taken. Its textures are loaded before it is set up (see pump),
 * so the takes need only wait for the model and the upload; the last is the
 * answer.
 */
export const STATEMENT_TIMES = [400, 1400, 2600]
/** Longer than its takes; past it, the shot is given up (and tried again once). */
export const STATEMENT_WAIT_MS = 30000
/**
 * BRIGHTER: "can u please brighten the thumbnails". The shooter lights a scene
 * softly, as the plan sheet does, and the Statement prints and cloths are
 * deep colours; seen small they read dark. Each picture is lifted once, as it
 * comes back, by a gamma curve — the darks and middles most, the light ones
 * hardly at all, so nothing is pushed to a flat white the way a straight
 * brightness would push it. 1 would leave it as taken.
 */
export const STATEMENT_GAMMA = 0.72

/** The curve, 0..255 to 0..255: what brighten() does to each channel. */
export const liftChannel = (v, gamma = STATEMENT_GAMMA) => Math.round(255 * (v / 255) ** gamma)

/**
 * BLACK: "why these are black". A design was drawn with its pebbles a flat
 * black — its textures there but not drawable when the picture was taken
 * (freed under it, or the graphics memory short). Lit cloth and print are
 * never black: under the shooter's lights the darkest navy comes out near
 * 30. A channel at BLACK_LEVEL or under, all three, is black; more of the
 * picture than STATEMENT_BLACK_MAX black — a single pebble is about 4% of it —
 * and the picture is not kept but taken again.
 */
export const BLACK_LEVEL = 3
export const STATEMENT_BLACK_MAX = 0.03

/** How much of a picture (RGBA bytes) is black, 0 to 1. */
export function blackShare(px) {
  let n = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] <= BLACK_LEVEL && px[i + 1] <= BLACK_LEVEL && px[i + 2] <= BLACK_LEVEL) n++
  }
  return px.length ? n / (px.length / 4) : 0
}

/** A ceiling colour dark enough that black is the ceiling, not a fault. */
export const darkCeiling = (hex) => {
  const v = parseInt(String(hex ?? '').replace('#', ''), 16)
  if (!Number.isFinite(v)) return false
  return ((v >> 16) & 255) + ((v >> 8) & 255) + (v & 255) < 3 * 40
}

/**
 * A picture lifted by STATEMENT_GAMMA, as a JPEG data URL; the picture as it
 * was if it cannot be (no canvas here, or it would not decode). Null if it is
 * too black to be the design (see BLACK) — unless the ceiling behind is dark.
 */
export function brighten(url, { darkBehind = false } = {}) {
  if (!url || typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(url)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        const x = c.getContext('2d')
        x.drawImage(img, 0, 0)
        const data = x.getImageData(0, 0, c.width, c.height)
        if (!darkBehind && blackShare(data.data) > STATEMENT_BLACK_MAX) {
          resolve(null)
          return
        }
        const lut = new Uint8ClampedArray(256)
        for (let v = 0; v < 256; v++) lut[v] = liftChannel(v)
        const px = data.data
        for (let i = 0; i < px.length; i += 4) {
          px[i] = lut[px[i]]
          px[i + 1] = lut[px[i + 1]]
          px[i + 2] = lut[px[i + 2]]
        }
        x.putImageData(data, 0, 0)
        resolve(c.toDataURL('image/jpeg', 0.9))
      } catch {
        resolve(url)
      }
    }
    img.onerror = () => resolve(url)
    img.src = url
  })
}

/** Clear round the assembly, in metres, each side. */
export const STATEMENT_MARGIN_M = 0.12

const shots = new Map() // key -> data URL, or null if none could be taken
const pending = new Set()
const subs = new Set()
let version = 0
const notify = () => { version++; for (const fn of subs) fn() }

export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn) }
export const statementShotsVersion = () => version

/**
 * Bumped when how a picture is drawn changes — the lights, the framing — so
 * the pictures kept in browsers are taken again.
 */
export const STATEMENT_SHOT_VERSION = 2

/** A short hash of a string (FNV-1a, 32 bits), as hex. */
export function hashText(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * What a design's picture is kept under: the product and preset, and a hash
 * of all that shapes the picture — the scene (the cut ceiling, the assembly,
 * its spec), each texture's file (by its size, as the texture's own address
 * has it), the ceiling colour behind, and how it is drawn. The ceiling's
 * height is not in it: from straight below it changes nothing.
 */
export function statementShotKey(type, params, scene, background) {
  const it = scene?.items?.[0]
  const c = scene?.room?.ceiling ?? {}
  const files = statementKeys(type, params).map((k) => [k, statementTexture(k)?.bytes ?? null])
  const what = JSON.stringify([
    STATEMENT_SHOT_VERSION, STATEMENT_PX, STATEMENT_GAMMA, background ?? null,
    [c.minX, c.maxX, c.minZ, c.maxZ], it && [it.cell, it.ci, it.cj, it.rot, it.params], files,
  ])
  return `${type}|${params?.preset ?? ''}|${hashText(what)}`
}

// ---------------------------------------------------------------------------
// kept in the browser
// ---------------------------------------------------------------------------

const DB_NAME = 'univicoustic-statement-shots'
const DB_STORE = 'shots'
/** Past this many kept, the store is emptied before the next is put. */
export const STATEMENT_KEEP_MAX = 120
let dbOpen = null

function shotsDB() {
  if (dbOpen) return dbOpen
  dbOpen = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbOpen
}

/** A picture kept under this key, or null. Never throws. */
export async function readKept(key) {
  const db = await shotsDB()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const req = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key)
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

/** Keep a picture; a full store is emptied first. Never throws. */
export async function keepShot(key, url) {
  const db = await shotsDB()
  if (!db || !url) return
  try {
    const st = db.transaction(DB_STORE, 'readwrite').objectStore(DB_STORE)
    const count = st.count()
    count.onsuccess = () => {
      if (count.result >= STATEMENT_KEEP_MAX) st.clear()
      st.put(url, key)
    }
  } catch {
    // private browsing, a full disk: the picture is kept for the session only
  }
}

/**
 * The scene for one design: the room's ceiling cut to the assembly and
 * `STATEMENT_MARGIN_M` round it, a whole number of grid steps each way, and
 * the assembly centred in it. `{ room, items }`, or null for a product with no
 * size yet.
 *
 * LYING LONG WAYS: a design longer than it is wide — a Fly 8 is a column of
 * wings — is turned a quarter for its picture, so it fills the card's
 * landscape box rather than standing small in the middle of it. The same
 * design from below, turned; nothing else changes.
 */
export function statementScene(type, params, room) {
  if (!room?.ceiling || !params) return null
  const pitch = room.pitch ?? gridOf(room).pitch
  const cells = productCells({ type, params }, pitch)
  if (!(cells?.ci > 0) || !(cells?.cj > 0)) return null
  const rot = cells.cj > cells.ci * 1.2 ? 90 : 0
  // the footprint as turned
  const [wi, dj] = rot ? [cells.cj, cells.ci] : [cells.ci, cells.cj]
  const margin = Math.ceil(STATEMENT_MARGIN_M / pitch)
  const w = (wi + 2 * margin) * pitch
  const d = (dj + 2 * margin) * pitch
  const cut = {
    ...room,
    id: `${room.id ?? 'room'}#statement`,
    ceiling: { ...room.ceiling, minX: -w / 2, maxX: w / 2, minZ: -d / 2, maxZ: d / 2 },
  }
  const g = gridOf(cut)
  const item = {
    id: `statement-${type}-${params.preset ?? 'none'}`,
    type,
    params: { ...params, rot },
    rot,
    ...cells,
    cell: [Math.round((g.cols - wi) / 2), Math.round((g.rows - dj) / 2)],
  }
  return { room: cut, items: [item] }
}

/**
 * How many designs are being shot at once, and how many times one is tried.
 * Asked for all at once — fourteen of the Fly's — the shooter lost one in a
 * batch (it came back empty) though alone it takes seven seconds. So a few at
 * a time, and one that comes back empty, or not at all, is tried again once.
 */
export const STATEMENT_PARALLEL = 3
export const STATEMENT_TRIES = 2

/**
 * The Statement textures a design wears: its colour and each piece's own —
 * the keys PebbleSet and FlySet load (pebbleColourAt, flyColourAt), and the
 * ones main.jsx keeps for a worn design.
 */
export function statementKeys(type, params) {
  const own = type === 'fly' ? params?.wingOverrides : params?.pebbleOverrides
  const keys = [params?.colour, ...Object.values(own ?? {}).map((o) => o?.colour)]
  return [...new Set(keys.filter(Boolean))]
}

/**
 * One design's picture, its textures held for it: loaded first, so it is not
 * taken before they arrive, and kept until it is taken (holdStatement) — a
 * click on another design frees what the ceiling no longer wears, and this
 * design's could have gone with it, drawn black. Let go once taken, so the
 * viewer does not leave every design's sheets loaded (22 MB each decoded;
 * nineteen were, after one look at the Pebble's). A texture that will not
 * load, or a picture too black to be the design, is no picture, to be tried
 * again.
 */
async function takeOne(job) {
  const keys = statementKeys(job.scene.items[0].type, job.scene.items[0].params)
  const release = holdStatement(keys)
  try {
    const loaded = await Promise.all(keys.map((k) => loadStatementTexture(k).catch(() => null)))
    if (loaded.some((t) => !t)) return null
    const url = await Promise.race([
      shootOnce({ ...job.scene, px: STATEMENT_PX, times: STATEMENT_TIMES }),
      new Promise((done) => setTimeout(() => done(null), STATEMENT_WAIT_MS)),
    ])
    return url ? await brighten(url, { darkBehind: darkCeiling(job.background) }) : null
  } catch {
    return null
  } finally {
    release()
  }
}

const queue = [] // { key, scene, tries }
let running = 0

function pump() {
  while (running < STATEMENT_PARALLEL && queue.length) {
    const job = queue.shift()
    running++
    // Not waited on for ever: with no canvas to take it — the view not
    // drawn, the context lost — it gives up, and the card keeps its swatch.
    takeOne(job)
      .then((url) => {
        running--
        if (!url && job.tries + 1 < STATEMENT_TRIES) {
          queue.push({ ...job, tries: job.tries + 1 })
        } else {
          pending.delete(job.key)
          shots.set(job.key, url ?? null)
          if (url) keepShot(job.key, url)
          notify()
        }
        pump()
      })
  }
}

/**
 * This design's picture: the data URL once taken, else null — and asked for,
 * once, the first time: from the browser's store if it was kept there, else
 * shot. `params` is the product's spec in that preset, as reconcileFly or
 * reconcilePebble gives it.
 */
export function statementShot(type, params, room) {
  const scene = statementScene(type, params, room)
  if (!scene) return null
  const background = useStore.getState().background
  const key = statementShotKey(type, params, scene, background)
  if (shots.has(key)) return shots.get(key)
  if (pending.has(key)) return null
  pending.add(key)
  readKept(key).then((kept) => {
    if (kept) {
      pending.delete(key)
      shots.set(key, kept)
      notify()
      return
    }
    queue.push({ key, scene, background, tries: 0 })
    pump()
  })
  return null
}

/**
 * Where a design's picture is: 'ready', 'waiting' (being read or shot, or not
 * asked for yet) or 'failed' (no picture after its tries). Asks for nothing.
 */
export function statementShotState(type, params, room) {
  const scene = statementScene(type, params, room)
  if (!scene) return 'failed'
  const key = statementShotKey(type, params, scene, useStore.getState().background)
  if (!shots.has(key)) return 'waiting'
  return shots.get(key) ? 'ready' : 'failed'
}

/** Forget the designs that came back with nothing, to try them again. */
export function retryFailedShots() {
  let n = 0
  for (const [k, v] of [...shots]) if (!v) { shots.delete(k); n++ }
  if (n) notify()
  return n
}

/**
 * FOR THE SHOOTING SCRIPT ONLY — scripts/shoot-statements.mjs, through the
 * hook main.jsx puts on window in development. The app itself no longer draws
 * these: it loads the pictures this takes, saved once (lib/statementPictures,
 * "instead of drawing in real time for statement solutions just take pics").
 *
 * A design's picture, of the design itself (statementPictureParams) in the
 * room as it is, as a WebP data URL — or null if none could be taken.
 */
export function takeStatementPicture(type, id) {
  const room = useStore.getState().room()
  const params = statementPictureParams(type, id)
  return new Promise((resolve) => {
    let done = false
    let off = null
    const look = () => {
      if (done) return
      const url = statementShot(type, params, room)
      if (!url && statementShotState(type, params, room) !== 'failed') return
      done = true
      off?.()
      if (!url) return resolve(null)
      toWebp(url).then(resolve, () => resolve(null))
    }
    off = subscribe(look)
    look()
  })
}

/** A picture as WebP, at STATEMENT_QUALITY. */
function toWebp(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      c.getContext('2d').drawImage(img, 0, 0)
      const out = c.toDataURL(`image/${STATEMENT_EXT}`, STATEMENT_QUALITY)
      // a browser that cannot write WebP hands back a PNG: refused, so a .webp
      // is never a PNG under another name
      if (!out.startsWith(`data:image/${STATEMENT_EXT}`)) reject(new Error(`no ${STATEMENT_EXT}`))
      else resolve(out)
    }
    img.onerror = reject
    img.src = url
  })
}

/** The ids of the designs a product's pictures are taken of (for the script). */
export const statementDesignIds = (type) => statementDesigns(type).map((p) => p.id)
