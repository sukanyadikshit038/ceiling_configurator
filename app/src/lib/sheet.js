// The downloadable sheet: the ceiling seen from below, to scale, with its bill
// of materials beside it — one image a salesperson can send instead of a link.
//
// Asked for at the September meeting ("a download button like the wall
// configurator's, but it should give the below plan view, and on the side the
// data — 23 clouds, circle, this size and this pattern") and again as
// "Download: a JPEG/PNG of the below view with the BOM beside it". Decided
// with the user: a TRUE PLAN — orthographic, to scale, no perspective — and a
// choice of PNG or JPEG.
//
// Two halves. The top of this file is pure — the frame, the pixel size, the
// scale bar, what the BOM says — so it can be checked without a browser. The
// bottom draws: the plan is taken off the live renderer (registered by the
// scene, which owns it) and the sheet is composed on a 2D canvas.

import * as THREE from 'three'
import { useStore, buildSchedule, scheduleByGroup, coveredArea } from './store.js'
import { finishName, swatchSpec } from './swatch.js'
import { toMm, groupedMm } from './units.js'
import { GRID_CAVEAT } from './tiles.js'

// ---------------------------------------------------------------------------
// the pure part
// ---------------------------------------------------------------------------

/** The plan's longer side, in pixels. Sharp on a phone, sane as an attachment. */
export const PLAN_PX = 2000

/**
 * What the plan frames, in metres: the ceiling zone and a margin round it, so a
 * set at the edge is not cut by the edge of the picture.
 */
export function planFrame(room) {
  const c = room.ceiling
  const w = c.maxX - c.minX
  const d = c.maxZ - c.minZ
  const margin = Math.max(w, d) * 0.04
  return {
    cx: (c.minX + c.maxX) / 2,
    cz: (c.minZ + c.maxZ) / 2,
    y: c.y,
    halfW: w / 2 + margin,
    halfD: d / 2 + margin,
    w,
    d,
  }
}

/**
 * The plan's size in pixels, and how many millimetres one pixel is.
 *
 * ONE SCALE BOTH WAYS — that is what "to scale" means. The longer side gets
 * PLAN_PX and the other follows the frame's own proportion, so a pixel is the
 * same distance across as down.
 */
export function planPixels(frame, longSide = PLAN_PX) {
  const spanW = frame.halfW * 2
  const spanD = frame.halfD * 2
  const k = longSide / Math.max(spanW, spanD) // px per metre
  return { w: Math.round(spanW * k), h: Math.round(spanD * k), mmPerPx: 1000 / k }
}

/** A round length for the scale bar, close to `targetPx` long. */
export function scaleBarMm(mmPerPx, targetPx = 260) {
  const nice = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000]
  const want = mmPerPx * targetPx
  return nice.reduce((best, n) => (Math.abs(n - want) < Math.abs(best - want) ? n : best), nice[0])
}

/**
 * What the BOM column says: the zone, the totals, and the lines — by zone
 * where there are zones, as the Schedule tab shows them.
 *
 * Read off the same schedule the Schedule tab reads, through the same finish
 * names and swatches (lib/swatch.js), so the sheet a client is sent and the
 * screen it was made on cannot disagree.
 */
export function sheetContent(items, groups, room) {
  const f = planFrame(room)
  const zoneM2 = f.w * f.d
  const bom = buildSchedule(items)
  const covered = coveredArea(items)
  const line = (r) => ({
    item: r.name,
    size: `${r.lengthMm} × ${r.depthMm}${r.thickness ? ` × ${r.thickness}` : ''} mm`,
    finish: finishName(r),
    swatch: swatchSpec(r),
    qty: r.qty,
  })
  const zones = scheduleByGroup(items, groups)
  return {
    zone: `${toMm(f.w)} × ${toMm(f.d)} mm zone · ${zoneM2.toFixed(1)} m²`,
    totals: {
      units: bom.totalQty,
      // Only a ceiling with baffles has a run — see the Schedule tab.
      run: items.some((i) => i.type === 'baffles') ? `${groupedMm(bom.totalRunM)} mm` : null,
      ceiling: `${covered.toFixed(1)} m²`,
      covered: zoneM2 ? `${((covered / zoneM2) * 100).toFixed(0)}% of the zone is covered` : '',
    },
    sections: zones
      ? zones.map((z) => ({ name: z.name, rows: z.schedule.rows.map(line) }))
      : [{ name: null, rows: bom.rows.map(line) }],
    // Under the BOM. A tile block is drawn in its grid, and the sheet must not
    // read as quoting one: the grid is shown, never supplied.
    notes: items.some((i) => i.type === 'tiles') ? [GRID_CAVEAT] : [],
  }
}

/** "office-open-ceiling-2026-10-07.png" */
export function sheetFilename(room, date, ext) {
  const name = String(room?.id ?? 'ceiling').replace(/^sc:/, '').replace(/[^a-z0-9-]+/gi, '-')
  const day = date.toISOString().slice(0, 10)
  return `${name}-ceiling-${day}.${ext}`
}

// ---------------------------------------------------------------------------
// the plan, off the live renderer
// ---------------------------------------------------------------------------

// Set by the scene, which owns the renderer. Null while there is no canvas.
let planShooter = null
export const registerPlanShot = (fn) => {
  planShooter = fn
  return () => { if (planShooter === fn) planShooter = null }
}

/**
 * Render the ceiling from straight below with an ORTHOGRAPHIC camera.
 *
 * The camera sits just above the floor looking up, with +z up the picture and
 * +x to the right — the same way round the cube's Bottom view is, so the plan
 * is not a mirror of what was on screen.
 *
 * Taken off the live renderer rather than a second one, so it is the same
 * tone mapping and textures as the screen; a second renderer would have to
 * upload every texture again.
 *
 * NOT QUITE THE SAME LIGHTS. The two point lights hang 350 mm under the slab
 * to keep undersides from going black in a perspective view; seen straight
 * from below, anything near one burns out to white — a cloud under a light
 * came out as a white disc with a blue rim. A plan is for reading colours and
 * positions, so those two (tagged `glare` in the scene) are off for the shot,
 * and every face is lit by the soft hemisphere and ambient alone. The drawing buffer is resized for the
 * one render, copied out in the same task — before the browser can clear it —
 * and put back, and the screen redrawn at once so it never shows the shot.
 */
export function shootPlan(gl, scene, screenCamera, room, longSide = PLAN_PX) {
  const f = planFrame(room)
  const { w, h } = planPixels(f, longSide)
  const cam = new THREE.OrthographicCamera(-f.halfW, f.halfW, f.halfD, -f.halfD, 0.005, f.y + 5)
  cam.position.set(f.cx, 0.01, f.cz)
  cam.up.set(0, 0, 1)
  cam.lookAt(f.cx, f.y, f.cz)
  cam.updateProjectionMatrix()

  const size = gl.getSize(new THREE.Vector2())
  const ratio = gl.getPixelRatio()
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  // The glare lights, and anything that is scenery rather than the ceiling —
  // the cutaway room's walls would stand edge-on round the plan's border.
  const glare = []
  scene.traverse((o) => {
    if (((o.isLight && o.userData.glare) || o.userData.planHide) && o.visible) glare.push(o)
  })
  try {
    for (const l of glare) l.visible = false
    gl.setPixelRatio(1)
    gl.setSize(w, h, false)
    gl.render(scene, cam)
    out.getContext('2d').drawImage(gl.domElement, 0, 0, w, h)
  } finally {
    for (const l of glare) l.visible = true
    gl.setPixelRatio(ratio)
    gl.setSize(size.x, size.y, false)
    gl.render(scene, screenCamera)
  }
  return out
}

const frames = (n) => new Promise((done) => {
  const tick = (left) => (left ? requestAnimationFrame(() => tick(left - 1)) : done())
  tick(n)
})

/**
 * The plan as a client should see it: no selection outline, no hover outline,
 * no measuring lines, no placement ghost, and no room — from below, a room's
 * furniture stands between the camera and the ceiling. All of that is the
 * editor's, so it is cleared for the shot and put back the moment it is taken.
 */
export async function takePlan(room) {
  if (!planShooter) throw new Error('the 3D view is not ready yet')
  const s = useStore.getState()
  const keep = {
    selectedIds: s.selectedIds, selectedId: s.selectedId, selectedFin: s.selectedFin,
    showRoom: s.showRoom, hoverId: s.hoverId, hoverCell: s.hoverCell,
  }
  useStore.setState({
    selectedIds: [], selectedId: null, selectedFin: null,
    showRoom: false, hoverId: null, hoverHeld: false, hoverCell: null,
  })
  try {
    await frames(2) // let React take the outlines and the room away
    return planShooter(room)
  } finally {
    useStore.setState(keep)
  }
}

// ---------------------------------------------------------------------------
// the sheet
// ---------------------------------------------------------------------------

const INK = '#1f2630'
const DIM = '#6b7480'
const RULE = '#e3e7ec'
const FONT = 'Inter, "Segoe UI", Arial, sans-serif'
const DISPLAY = 'Manrope, Inter, "Segoe UI", Arial, sans-serif'

const loadImage = (src) => new Promise((done) => {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => done(img)
  img.onerror = () => done(null)
  img.src = src
})

/** Words onto lines no wider than `width`. */
function wrap(ctx, text, width) {
  const words = String(text).split(' ')
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  return lines
}

function paintSwatch(ctx, spec, x, y, size, photos) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, 5)
  ctx.clip()
  if (spec.kind === 'solid') {
    ctx.fillStyle = spec.hex
    ctx.fillRect(x, y, size, size)
  } else if (spec.kind === 'split') {
    // A mixed Pebble: its colours side by side, as on screen.
    const w = size / spec.colours.length
    spec.colours.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x + i * w, y, Math.ceil(w), size) })
  } else if (spec.kind === 'gradient' || spec.kind === 'photo') {
    const g = ctx.createLinearGradient(x, y, x + size, y + size)
    g.addColorStop(0, spec.from ?? spec.base ?? '#888')
    g.addColorStop(1, spec.to ?? spec.grain ?? '#555')
    ctx.fillStyle = g
    ctx.fillRect(x, y, size, size)
    const img = spec.kind === 'photo' && photos.get(spec.src)
    if (img) {
      const s = Math.min(img.width, img.height)
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, x, y, size, size)
    }
  } else {
    ctx.fillStyle = '#c9ced6'
    ctx.fillRect(x, y, size, size)
    ctx.strokeStyle = '#8f99a6'
    for (let i = -size; i < size; i += 6) {
      ctx.beginPath(); ctx.moveTo(x + i, y + size); ctx.lineTo(x + i + size, y); ctx.stroke()
    }
  }
  ctx.restore()
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(x + 0.5, y + 0.5, size - 1, size - 1, 5)
  ctx.stroke()
}

/**
 * Lay the sheet out: header, the plan with its scale bar, the BOM beside it.
 * Returns the canvas. The BOM column is measured first, so a long schedule
 * makes the sheet taller rather than running off it.
 */
export async function composeSheet({ plan, mmPerPx, content, date, logoSrc }) {
  if (document.fonts?.ready) await document.fonts.ready
  const M = 64
  const HEAD = 150
  const GAP = 64
  const COL = 980
  const FOOT = 80
  const SW = 34 // swatch
  const ROW_FONT = `400 25px ${FONT}`

  const photos = new Map()
  const srcs = [...new Set(content.sections.flatMap((s) => s.rows)
    .filter((r) => r.swatch.kind === 'photo').map((r) => r.swatch.src))]
  await Promise.all(srcs.map(async (src) => { const img = await loadImage(src); if (img) photos.set(src, img) }))
  const logo = logoSrc ? await loadImage(logoSrc) : null

  // --- measure the BOM column ----------------------------------------------
  const probe = document.createElement('canvas').getContext('2d')
  const itemW = 400
  const finW = COL - itemW - SW - 16 - 90
  probe.font = ROW_FONT
  const laid = content.sections.map((sec) => ({
    name: sec.name,
    rows: sec.rows.map((r) => {
      const item = [...wrap(probe, r.item, itemW - 16), r.size]
      const fin = wrap(probe, r.finish, finW)
      return { ...r, item, fin, h: Math.max(item.length, fin.length) * 32 + 22 }
    }),
  }))
  const BOM_TOP = 64 + 130 + 56 + 50 // heading, stats, coverage, column heads
  const notes = content.notes ?? []
  const NOTE_H = 38
  const bomH = BOM_TOP + laid.reduce((n, s) => n + (s.name ? 60 : 0) + s.rows.reduce((m, r) => m + r.h, 0), 0) + 40
    + (notes.length ? 16 + notes.length * NOTE_H : 0)

  const W = M + plan.width + GAP + COL + M
  const H = HEAD + Math.max(plan.height + 110, bomH) + FOOT
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'

  // --- header ----------------------------------------------------------------
  if (logo) {
    const lh = 58
    ctx.drawImage(logo, M, 44, (logo.width / logo.height) * lh, lh)
  }
  ctx.textAlign = 'right'
  ctx.fillStyle = INK
  ctx.font = `700 40px ${DISPLAY}`
  ctx.fillText('Ceiling layout', W - M, 76)
  ctx.fillStyle = DIM
  ctx.font = `400 25px ${FONT}`
  ctx.fillText(`${content.zone} · ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, W - M, 116)
  ctx.textAlign = 'left'
  ctx.fillStyle = RULE
  ctx.fillRect(M, HEAD - 2, W - 2 * M, 2)

  // --- the plan -----------------------------------------------------------------
  const px = M
  const py = HEAD + 30
  ctx.drawImage(plan, px, py)
  ctx.strokeStyle = '#cfd5dc'
  ctx.lineWidth = 2
  ctx.strokeRect(px + 1, py + 1, plan.width - 2, plan.height - 2)
  // the scale bar: it is to scale, so it says how much
  const barMm = scaleBarMm(mmPerPx)
  const barPx = barMm / mmPerPx
  const by = py + plan.height + 46
  ctx.fillStyle = INK
  ctx.fillRect(px, by, barPx, 6)
  ctx.fillRect(px, by - 10, 3, 26)
  ctx.fillRect(px + barPx - 3, by - 10, 3, 26)
  ctx.font = `600 24px ${FONT}`
  ctx.fillText(`${barMm} mm`, px + barPx + 18, by + 10)
  ctx.fillStyle = DIM
  ctx.font = `400 22px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText('Seen from below · to scale', px + plan.width, by + 10)
  ctx.textAlign = 'left'

  // --- the BOM -------------------------------------------------------------------
  const bx = M + plan.width + GAP
  let y = HEAD + 30
  ctx.fillStyle = INK
  ctx.font = `700 34px ${DISPLAY}`
  ctx.fillText('Bill of materials', bx, y + 34)
  y += 64
  const stats = [['Units', String(content.totals.units)], ['Total baffle length', content.totals.run], ['Ceiling', content.totals.ceiling]]
    .filter(([, value]) => value != null)
  const sw = (COL - (stats.length - 1) * 16) / stats.length
  stats.forEach(([label, value], i) => {
    const sx = bx + i * (sw + 16)
    ctx.fillStyle = '#f2f4f7'
    ctx.beginPath(); ctx.roundRect(sx, y, sw, 110, 12); ctx.fill()
    ctx.fillStyle = DIM
    ctx.font = `600 20px ${FONT}`
    ctx.fillText(label.toUpperCase(), sx + 22, y + 38)
    ctx.fillStyle = INK
    ctx.font = `700 36px ${DISPLAY}`
    ctx.fillText(value, sx + 22, y + 86)
  })
  y += 130
  ctx.fillStyle = DIM
  ctx.font = `400 23px ${FONT}`
  ctx.fillText(content.totals.covered, bx, y + 26)
  y += 56
  // column heads
  ctx.font = `600 21px ${FONT}`
  ctx.fillText('ITEM', bx, y + 24)
  ctx.fillText('FINISH', bx + itemW, y + 24)
  ctx.textAlign = 'right'
  ctx.fillText('QTY', bx + COL, y + 24)
  ctx.textAlign = 'left'
  y += 50
  for (const sec of laid) {
    if (sec.name) {
      ctx.fillStyle = INK
      ctx.font = `700 26px ${DISPLAY}`
      ctx.fillText(sec.name, bx, y + 40)
      y += 60
    }
    for (const r of sec.rows) {
      ctx.fillStyle = RULE
      ctx.fillRect(bx, y, COL, 2)
      ctx.font = ROW_FONT
      r.item.forEach((t, i) => {
        ctx.fillStyle = i === r.item.length - 1 ? DIM : INK
        ctx.fillText(t, bx, y + 38 + i * 32)
      })
      paintSwatch(ctx, r.swatch, bx + itemW, y + 16, SW, photos)
      ctx.fillStyle = INK
      r.fin.forEach((t, i) => ctx.fillText(t, bx + itemW + SW + 16, y + 38 + i * 32))
      ctx.textAlign = 'right'
      ctx.font = `700 27px ${FONT}`
      ctx.fillText(String(r.qty), bx + COL, y + 38)
      ctx.textAlign = 'left'
      y += r.h
    }
  }
  ctx.fillStyle = RULE
  ctx.fillRect(bx, y, COL, 2)
  y += 16
  ctx.fillStyle = DIM
  ctx.font = `italic 400 22px ${FONT}`
  notes.forEach((t, i) => ctx.fillText(t, bx, y + 28 + i * NOTE_H))

  // --- footer ---------------------------------------------------------------------
  ctx.fillStyle = RULE
  ctx.fillRect(M, H - FOOT, W - 2 * M, 2)
  ctx.fillStyle = DIM
  ctx.font = `400 21px ${FONT}`
  ctx.fillText('UniVicoustic · Ceiling configurator', M, H - FOOT + 46)
  ctx.textAlign = 'right'
  ctx.fillText('Quantities from the layout as saved', W - M, H - FOOT + 46)
  ctx.textAlign = 'left'
  return out
}

/**
 * The whole job: shoot the plan, compose the sheet, hand it to the browser.
 * `format` is 'png' or 'jpeg'. Resolves to the filename.
 */
export async function downloadSheet(format, { logoSrc } = {}) {
  const s = useStore.getState()
  const room = s.room()
  const plan = await takePlan(room)
  const { mmPerPx } = planPixels(planFrame(room))
  const date = new Date()
  const sheet = await composeSheet({ plan, mmPerPx, content: sheetContent(s.items, s.groups, room), date, logoSrc })
  const type = format === 'jpeg' ? 'image/jpeg' : 'image/png'
  const blob = await new Promise((done) => sheet.toBlob(done, type, 0.92))
  if (!blob) throw new Error('the browser could not encode the image')
  const name = sheetFilename(room, date, format === 'jpeg' ? 'jpg' : 'png')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return name
}
