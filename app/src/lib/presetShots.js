// The preset carousel's pictures, rendered from below — see PresetCarousel and
// three/PresetShooter.
//
// Asked for: "make the carousel smaller, maybe use bottom screenshot for the
// thumbs?" — the real 3D view from straight below, where the cards had drawn
// diagrams (lib/planPreview.js, which stays as what a card shows until its
// picture is ready).
//
// The carousel says which pictures it wants; the shooter, inside the canvas,
// takes several at a time and puts each back here. Kept for the session, keyed
// by everything that changes the picture — the layout, the ceiling, the
// obstructions — so a card is shot once, and again only when what it shows
// has changed.

import * as THREE from 'three'
import { planFrame, planPixels } from './sheet.js'

const shots = new Map() // key -> data URL
let queue = [] // { key, items, room }
// Pictures somebody is waiting on — a draft's, as it is saved. Ahead of the
// carousel's queue and never replaced by it; handed back, not kept.
const urgent = [] // { key, items, room, px, times }
const waiting = new Map() // key -> { resolve, url }
let onceN = 0
const busy = new Set() // the keys being shot — several at once
let version = 0
const subs = new Set()
const notify = () => { version++; for (const fn of subs) fn() }

export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn) }
export const shotsVersion = () => version

/** The picture for this key, or null until it has been taken. */
export const shotOf = (key) => shots.get(key) ?? null

/**
 * The key a card's picture is kept under: what it is, and the ceiling and the
 * obstructions it was laid out on. The ceiling's own corners rather than the
 * room's name, so resizing the zone retakes it.
 */
export function shotKey(what, room, obstructions = [], extra = '') {
  const c = room?.ceiling ?? {}
  const zone = [c.minX, c.maxX, c.minZ, c.maxZ, c.y].map((v) => Math.round((v ?? 0) * 1000)).join(',')
  return `${what}|${room?.id ?? ''}|${zone}|${[...obstructions].sort().join(',')}|${extra}`
}

/**
 * The pictures the carousel wants now. Replaces what was waiting rather than
 * adding to it: a card for a ceiling size that has since changed is not worth
 * a render.
 */
export function wantShots(jobs) {
  queue = jobs.filter((j) => !shots.has(j.key) && !busy.has(j.key))
  if (queue.length) notify()
}

/** The next picture to take, now being taken; null when none is waiting. */
export function takeJob() {
  const job = urgent.shift() ?? queue.shift() ?? null
  if (job) busy.add(job.key)
  return job
}

/**
 * A job still being shot, said again as its shooter mounts. React mounts
 * twice in development, and the first unmount frees the key; this takes it
 * back, so the job is not asked for a second time while it runs.
 */
export const holdJob = (key) => { busy.add(key) }

/**
 * A job unmounted before its last take — the canvas going, say. The carousel's
 * is let go, to be asked for again. One somebody is waiting on goes back to
 * the front of the line instead, unless it is held again at once: React's
 * double mount lets go and holds in the same breath, and answering "no
 * picture" to that would save a draft without one.
 */
export function letGo(key) {
  busy.delete(key)
  const w = waiting.get(key)
  if (!w) return
  queueMicrotask(() => {
    if (busy.has(key) || !waiting.has(key) || urgent.includes(w.job)) return
    urgent.unshift(w.job)
    notify()
  })
}

/**
 * A picture taken. `done` frees its key. A take the same as the last one
 * changes nothing, so the cards are not redrawn for it.
 */
export function putShot(key, url, done = false) {
  if (done) busy.delete(key)
  const w = waiting.get(key)
  if (w) {
    if (url) w.url = url
    if (done) { waiting.delete(key); w.resolve(w.url) }
    return
  }
  if (!url || shots.get(key) === url) return
  shots.set(key, url)
  notify()
}

/** Whether anything is waiting to be shot. */
export const hasJobs = () => urgent.length > 0 || queue.length > 0

/**
 * One picture of these sets in this ceiling, wanted now: a promise of the
 * last take, or null if none could be taken. `px` along its longer side, and
 * taken at `times` (see SHOT_TIMES) — the last one is the answer.
 */
export function shootOnce({ items, room, px, times }) {
  const key = `once|${++onceN}`
  const job = { key, items, room, px, times }
  return new Promise((resolve) => {
    waiting.set(key, { resolve, url: null, job })
    urgent.push(job)
    notify()
  })
}

/**
 * The plan sheet's camera (see shootPlan in lib/sheet.js) for a card's
 * picture: orthographic, just above the floor, looking up, with +z up the
 * picture. And the picture's size, `longSide` along its longer side.
 */
export function thumbCamera(room, longSide) {
  const f = planFrame(room)
  const { w, h } = planPixels(f, longSide)
  const cam = new THREE.OrthographicCamera(-f.halfW, f.halfW, f.halfD, -f.halfD, 0.005, f.y + 5)
  cam.position.set(f.cx, 0.01, f.cz)
  cam.up.set(0, 0, 1)
  cam.lookAt(f.cx, f.y, f.cz)
  cam.updateProjectionMatrix()
  return { cam, w, h }
}

/**
 * Render a scene into the corner of the live drawing buffer and read it back
 * WITHOUT WAITING for it: a promise of the picture as a small JPEG.
 *
 * Through the live renderer, so the textures are the ones already on the card
 * and the tone mapping is the screen's. Call it from a frame callback, before
 * the screen is drawn: that draw clears the whole buffer, so the corner is
 * never seen and nothing has to be redrawn for it.
 *
 * It replaced a shot that resized the drawing buffer for the one render and
 * copied the canvas out. That copy made the page wait for the GPU to finish
 * everything queued — measured on this machine's Intel GPU at 50 to 290 ms of
 * frozen page a take, fifteen takes for five cards. Read into a pixel buffer
 * and fenced instead, the page only checks back every few milliseconds until
 * the GPU says it is done, and the buffer is never resized.
 */
export function shootThumb(gl, scene, cam, w, h) {
  const ctx = gl.getContext()
  const pr = gl.getPixelRatio()
  // A window smaller than the picture: the picture shrinks to fit.
  const fit = Math.min(1, ctx.drawingBufferWidth / w, ctx.drawingBufferHeight / h)
  const pw = Math.floor(w * fit)
  const ph = Math.floor(h * fit)
  // three takes the viewport in logical pixels, and rounds it one place and
  // floors it in another; a quarter-pixel over lands on the same whole pixel
  // either way.
  const lw = (pw + 0.25) / pr
  const lh = (ph + 0.25) / pr

  const viewport = gl.getViewport(new THREE.Vector4())
  const scissor = gl.getScissor(new THREE.Vector4())
  const scissorTest = gl.getScissorTest()
  const autoClear = gl.autoClear
  const target = gl.getRenderTarget()
  const buf = ctx.createBuffer()
  try {
    gl.setRenderTarget(null)
    gl.setViewport(0, 0, lw, lh)
    gl.setScissor(0, 0, lw, lh)
    gl.setScissorTest(true) // the clear stops at the corner too
    gl.autoClear = true
    gl.render(scene, cam)
    ctx.bindBuffer(ctx.PIXEL_PACK_BUFFER, buf)
    ctx.bufferData(ctx.PIXEL_PACK_BUFFER, pw * ph * 4, ctx.STREAM_READ)
    ctx.readPixels(0, 0, pw, ph, ctx.RGBA, ctx.UNSIGNED_BYTE, 0)
  } finally {
    ctx.bindBuffer(ctx.PIXEL_PACK_BUFFER, null)
    gl.autoClear = autoClear
    gl.setScissorTest(scissorTest)
    gl.setScissor(scissor)
    gl.setViewport(viewport)
    gl.setRenderTarget(target)
  }
  const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0)
  ctx.flush()
  return gpuDone(ctx, sync)
    .then(() => {
      const px = new Uint8Array(pw * ph * 4)
      ctx.bindBuffer(ctx.PIXEL_PACK_BUFFER, buf)
      ctx.getBufferSubData(ctx.PIXEL_PACK_BUFFER, 0, px)
      ctx.bindBuffer(ctx.PIXEL_PACK_BUFFER, null)
      return toJpeg(px, pw, ph)
    })
    .finally(() => {
      ctx.deleteBuffer(buf)
      ctx.deleteSync(sync)
    })
}

/** Resolves once the GPU has passed `sync`, checking every few milliseconds. */
function gpuDone(ctx, sync) {
  return new Promise((resolve, reject) => {
    const check = () => {
      const r = ctx.clientWaitSync(sync, 0, 0)
      if (r === ctx.WAIT_FAILED) reject(new Error('the GPU did not answer')) // a lost context, say
      else if (r === ctx.TIMEOUT_EXPIRED) setTimeout(check, 4)
      else resolve()
    }
    check()
  })
}

/**
 * Pixels as GL reads them — rows bottom up — into a JPEG. On a canvas kept in
 * memory rather than on the GPU, so encoding it waits for nothing. Opaque: a
 * JPEG has no alpha, and anything less than 1 would come out black.
 */
function toJpeg(px, w, h) {
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const c = out.getContext('2d', { willReadFrequently: true })
  const img = c.createImageData(w, h)
  const row = w * 4
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
  c.putImageData(img, 0, 0)
  return out.toDataURL('image/jpeg', 0.85)
}
