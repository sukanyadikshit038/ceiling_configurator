// CLEAN UP — asked for as "please add a cleanup button , on clicking which ,
// the models on the ceiling auto aligns in a good way".
//
// What "a good way" is taken to mean: the sets in NEAT ROWS AND COLUMNS, the
// same clear gap between every two of them, and the whole arrangement centred
// on the ceiling — in the ORDER they are in now. Tidying, not shuffling: the
// set that was top-left is still top-left, and a ceiling laid out as three
// rows of three comes back as three rows of three, straightened.
//
//   1. UNITS. A group moves as one, its members keeping their places inside
//      it; every other set is a unit of its own. Ceiling TILES are not moved:
//      a tile block is part of the ceiling's own module, laid where its tees
//      go, not a set hanging in space to be spread out. They, and the
//      obstructions, are what the rest is tidied around.
//   2. ALREADY A GRID, ROUGHLY? Rows and columns are read off where the units
//      are (a unit joins the band before it when its middle is within half a
//      band's size of that band's middle). If the rows and columns between
//      them hold every unit with less than a row's worth of places empty —
//      a messy three by three, a row of four, a column — that grid is kept,
//      its rows as they are, and straightened.
//   3. SCATTERED — or a grid too big for the ceiling — is not a shape to
//      keep. The units are dealt into rows front to back, each row left to
//      right, in the column count that fits and spaces them most evenly both
//      ways (between them, or to the walls when there is only one). The first
//      try kept the scattered shape: seven clouds dropped anywhere on a ceiling
//      wider than deep came back as two columns of four, with two-metre gaps
//      across and tight rows. A tie keeps more columns.
//   4. EVEN SPACING. Each column is as wide as its widest set and each row as
//      deep as its deepest; the gaps between them are equal, in whole 10 mm,
//      and what is left over is split between the two walls. A set is centred
//      in its column and its row, so rows line up across and columns down. A
//      short last row is centred, at the same gap.
//   5. Anything that would land on a tile or an obstruction is nudged, a
//      100 mm step at a time, up to half the gap each way. If it still cannot
//      go anywhere, NOTHING moves and it says why.
//
// Pure — no store, no three.js — so verify can drive it with numbers. The
// store's cleanUp() applies what this returns as one undo step.

import { footprint, overlaps, onGrid, maskBlocks, SNAP_M } from './grid.js'

/** The least clear gap between two sets, and to a wall, in metres. */
export const CLEANUP_MIN_GAP_M = 0.1
/** The gaps come out in whole steps of this, in metres. */
export const CLEANUP_STEP_M = 0.01

/**
 * The units a clean-up moves: each group as one, every other set on its own.
 * Tiles are left out (they are `fixed`). Coordinates are cells.
 */
export function cleanupUnits(items, g) {
  const byGroup = new Map()
  const units = []
  const fixed = []
  for (const it of items) {
    const fp = footprint(it, g)
    if (it.type === 'tiles') { fixed.push(fp); continue }
    if (it.groupId) {
      let u = byGroup.get(it.groupId)
      if (!u) { u = { ids: [], fps: [] }; byGroup.set(it.groupId, u); units.push(u) }
      u.ids.push(it.id); u.fps.push(fp)
    } else units.push({ ids: [it.id], fps: [fp] })
  }
  for (const u of units) {
    u.x0 = Math.min(...u.fps.map((f) => f.i0))
    u.z0 = Math.min(...u.fps.map((f) => f.j0))
    u.w = Math.max(...u.fps.map((f) => f.i0 + f.ci)) - u.x0
    u.h = Math.max(...u.fps.map((f) => f.j0 + f.cj)) - u.z0
    u.cx = u.x0 + u.w / 2
    u.cz = u.z0 + u.h / 2
  }
  return { units, fixed }
}

/** The rows the units are in now, front to back, each read left to right. */
export function rowsOf(units) {
  return bands(units, 'cz', 'h', 'cx')
}

/** The columns, the same way: left to right, each read front to back. */
export function columnsOf(units) {
  return bands(units, 'cx', 'w', 'cz')
}

function bands(units, mid, size, other) {
  const out = []
  for (const u of [...units].sort((a, b) => a[mid] - b[mid] || a[other] - b[other])) {
    const band = out[out.length - 1]
    if (band && Math.abs(u[mid] - band.mid) <= Math.max(band.size, u[size]) / 2) {
      band.units.push(u)
      band.mid = band.units.reduce((s, v) => s + v[mid], 0) / band.units.length
      band.size = Math.max(band.size, u[size])
    } else out.push({ units: [u], mid: u[mid], size: u[size] })
  }
  for (const band of out) band.units.sort((a, b) => a[other] - b[other])
  return out.map((b) => b.units)
}

/**
 * Are the units already a grid — roughly? Rows AND columns both read off where
 * they are, and their crossings hold them all with less than a row's worth
 * left empty. A messy three by three is (3 rows, 3 columns, 9); a row of four
 * is (1, 4, 4); seven dropped anywhere is not (4 rows, 5 columns, 20 places
 * for 7) — and keeping THAT shape was two columns of four in a room wider
 * than it is deep.
 */
export function isRoughGrid(units) {
  const rows = rowsOf(units).length
  const cols = columnsOf(units).length
  return rows * cols - units.length < cols
}

/**
 * The units dealt into rows of `cols`: front to back, then each row left to
 * right — so a set that was at the back on the left is still at the back on
 * the left.
 */
const dealt = (order, cols) => {
  const out = []
  for (let k = 0; k < order.length; k += cols) out.push(order.slice(k, k + cols).sort((a, b) => a.cx - b.cx))
  return out
}

/**
 * Space `sizes` evenly along `length`: equal gaps between them, in whole
 * `step`s, the remainder split between the two ends. The start of each, or
 * null when they do not fit with `min` clear everywhere.
 */
export function spaced(sizes, length, min, step) {
  const used = sizes.reduce((s, v) => s + v, 0)
  const n = sizes.length
  const even = (length - used) / (n + 1)
  if (even < min) return null
  const gap = n > 1 ? Math.max(min, Math.floor(even / step) * step) : 0
  const end = Math.floor((length - used - (n - 1) * gap) / 2)
  const starts = []
  let at = end
  for (const s of sizes) { starts.push(at); at += s + gap }
  return { starts, gap, end, even }
}

/**
 * Where every unit goes for a grid of these rows: { at: Map(unit -> [x0, z0]),
 * gapX, gapZ } in cells, or null when it does not fit.
 */
function layout(rows, g, min, step) {
  const cols = Math.max(...rows.map((r) => r.length))
  const colW = Array.from({ length: cols }, (_, c) => Math.max(0, ...rows.map((r) => r[c]?.w ?? 0)))
  const rowH = rows.map((r) => Math.max(...r.map((u) => u.h)))
  const across = spaced(colW, g.cols, min, step)
  const down = spaced(rowH, g.rows, min, step)
  if (!across || !down) return null
  const at = new Map()
  rows.forEach((r, k) => {
    const z = down.starts[k]
    // A full row on the columns; a short one centred, at the same gap.
    let xs
    if (r.length === cols) xs = r.map((u, c) => across.starts[c] + Math.floor((colW[c] - u.w) / 2))
    else {
      const gap = across.gap || step
      const widths = r.map((u) => u.w)
      const span = widths.reduce((s, v) => s + v, 0) + (r.length - 1) * gap
      let x = Math.floor((g.cols - span) / 2)
      xs = widths.map((w) => { const here = x; x += w + gap; return here })
    }
    r.forEach((u, c) => at.set(u, [xs[c], z + Math.floor((rowH[k] - u.h) / 2)]))
  })
  // The room a set has round it to be nudged in: the gap to its neighbours,
  // or — alone across or down — the space to the walls.
  const room = (n, s) => (n > 1 ? s.gap : 2 * s.end)
  return {
    at, cols, rows: rows.length, gapX: across.gap, gapZ: down.gap, evenX: across.even, evenZ: down.even,
    roomX: room(cols, across), roomZ: room(rows.length, down),
  }
}

/**
 * Where a clean-up puts every set.
 *
 * Returns { moves: Map(id -> [i, j]), rows, cols, gapMm: [x, z], changed } —
 * or { moves: null, why } when it cannot, in which case nothing should move.
 */
export function cleanupPlacements(items, g, obstructions = []) {
  const { units, fixed } = cleanupUnits(items, g)
  if (!units.length) return { moves: null, why: 'nothing to tidy — tiles stay where they are laid' }
  const min = Math.round(CLEANUP_MIN_GAP_M / g.pitch)
  const step = Math.max(1, Math.round(CLEANUP_STEP_M / g.pitch))
  const mm = (cells) => Math.round(cells * g.pitch * 1000)

  // Already a grid, roughly: that grid, straightened — its rows as they are.
  const current = rowsOf(units)
  const order = [...units].sort((a, b) => a.cz - b.cz || a.cx - b.cx)
  let plan = isRoughGrid(units) ? layout(current, g, min, step) : null
  // Scattered, or too wide or deep for the ceiling: dealt in reading order
  // into the column count that fits and spaces most evenly both ways.
  if (!plan) {
    let best = null
    // From the most columns down, so a tie keeps the shape nearer a row —
    // which is what a row too long for the ceiling was.
    for (let c = order.length; c >= 1; c--) {
      const p = layout(dealt(order, c), g, min, step)
      if (!p) continue
      // The even space each way — between, or to the walls when alone.
      const score = Math.abs(p.evenX - p.evenZ)
      if (!best || score < best.score) best = { p, score }
    }
    plan = best?.p ?? null
  }
  if (!plan) return { moves: null, why: `no room to space ${units.length === 1 ? 'it' : `all ${units.length}`} out with ${mm(min)} mm between` }

  // Tiles and obstructions: nudged clear, 100 mm a step, up to half a gap.
  const blocked = (fp) => !onGrid(fp, g) || maskBlocks(fp, g, obstructions) || fixed.some((f) => overlaps(f, fp))
  const box = (u, [x, z]) => ({ i0: x, j0: z, ci: u.w, cj: u.h })
  const nudge = Math.max(1, Math.round(SNAP_M / g.pitch))
  // Half the room each way, less the least gap: two neighbours nudged towards
  // each other still keep that much between them.
  const reach = (space) => Math.max(0, Math.floor((space - min) / 2))
  // 0, then whole steps out each way, then the reach itself.
  const offsets = (r) => {
    const out = [0]
    for (let d = nudge; d <= r; d += nudge) out.push(d, -d)
    if (r > 0 && r % nudge) out.push(r, -r)
    return out
  }
  for (const u of units) {
    const [x, z] = plan.at.get(u)
    if (!blocked(box(u, [x, z]))) continue
    let found = null
    // Nearest first.
    const tries = []
    for (const dx of offsets(reach(plan.roomX))) for (const dz of offsets(reach(plan.roomZ))) tries.push([dx, dz])
    tries.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    for (const [dx, dz] of tries) {
      if (!blocked(box(u, [x + dx, z + dz]))) { found = [x + dx, z + dz]; break }
    }
    if (!found) return { moves: null, why: 'a tile block or an obstruction is in the way of an even layout' }
    plan.at.set(u, found)
  }
  // Nothing on anything: a last word, whatever the nudges did.
  const boxes = units.map((u) => box(u, plan.at.get(u)))
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a + 1; b < boxes.length; b++) {
      if (overlaps(boxes[a], boxes[b])) return { moves: null, why: 'the sets would not fit side by side' }
    }
  }

  const moves = new Map()
  let changed = false
  for (const u of units) {
    const [x, z] = plan.at.get(u)
    const dx = x - u.x0
    const dz = z - u.z0
    if (dx || dz) changed = true
    u.ids.forEach((id, k) => moves.set(id, [u.fps[k].i0 + dx, u.fps[k].j0 + dz]))
  }
  return { moves, rows: plan.rows, cols: plan.cols, gapMm: [mm(plan.gapX), mm(plan.gapZ)], units: units.length, changed }
}
