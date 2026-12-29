// One-click layouts.
//
// A preset is two separable things, and keeping them apart is what lets a
// preset work with an imported model as well as a catalogue product:
//
//   product()   the catalogue recipe it places when nothing else is chosen
//   arrange()   WHERE things go — a pure function of the grid and a footprint
//
// With an imported model on the brush the product half is skipped and the model
// is arranged instead. Without the split a preset can only ever place the one
// product it was written around, which is what made "VMT field" silently throw
// away a model the user had picked.
//
// Everything here is a pure function of the room's grid; the store puts the
// results through the same canPlace() rules as a hand-placed set, so no preset
// can produce an overlapping or off-grid layout.

import {
  MM, BAFFLE_TYPES, defaultBaffleParams, baffleCells, finPitch, borrowsModel,
} from './catalog.js'
import { defaultCloudParams, cloudCells, CLOUD_ROTATIONS } from './clouds.js'
import { TILE_SIZES, TILE_FILL_MAX, emptyTileParams, reconcileTile, tileCells } from './tiles.js'
import { defaultFlyParams, flyCells } from './fly.js'
import { defaultPebbleParams, defaultPebbleModel, pebbleCells } from './pebble.js'
import { PEBBLE_PRESETS, pebblePresetFor, presetLabel, designProductOf } from './pebblePresets.js'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

/**
 * Millimetres to whole cells at whatever pitch the grid is on.
 *
 * Every gap and margin below is stated in MILLIMETRES rather than in cells,
 * because a cell is not a fixed distance — it was 300 mm and is now 100. A
 * preset that asked for a gap of two CELLS quietly became a 200 mm gap where
 * 600 mm was meant, packing every arrangement three times tighter than it was
 * designed to be.
 */
const cellsOfMm = (mm, g) => Math.max(0, Math.round((mm / 1000) / g.pitch))

/** The gap `field` leaves between items, so anything reading its rows agrees. */
const FIELD_GAP_MM = 600

/**
 * The longest catalogue length that fits across the grid, leaving a margin.
 * Presets ask for this rather than hardcoding 2780, which does not fit a
 * boardroom.
 */
function longestLength(type, g, marginMm) {
  const availM = (g.cols - 2 * cellsOfMm(marginMm, g)) * g.pitch
  const fits = BAFFLE_TYPES[type].lengths.filter((L) => L * MM <= availM)
  return fits.length ? Math.max(...fits) : Math.min(...BAFFLE_TYPES[type].lengths)
}

/** How many fins fit across the remaining depth, within the catalogue range. */
function fitCount(params, g, marginMm) {
  const availM = (g.rows - 2 * cellsOfMm(marginMm, g)) * g.pitch
  const n = Math.floor((availM - params.thickness * MM) / finPitch(params)) + 1
  return clamp(n, 2, 24)
}

// ---------------------------------------------------------------------------
// arrangements — each takes a footprint and returns cells
// ---------------------------------------------------------------------------

/**
 * Fill the ceiling with a grid of items at a given gap, centred.
 *
 * Centring matters: left-aligning leaves the whole remainder against one wall,
 * which reads as a mistake rather than a layout.
 */
function field(params, g, { gapMm = FIELD_GAP_MM, marginMm = 300,
  cells = baffleCells, stagger = false } = {}) {
  const gap = cellsOfMm(gapMm, g)
  const margin = cellsOfMm(marginMm, g)
  const { ci, cj } = cells(params, g.pitch)
  const usableI = g.cols - 2 * margin
  const usableJ = g.rows - 2 * margin
  if (ci > usableI || cj > usableJ) return []

  const stepI = ci + gap
  const stepJ = cj + gap
  const nI = Math.max(1, Math.floor((usableI + gap) / stepI))
  const nJ = Math.max(1, Math.floor((usableJ + gap) / stepJ))
  const i0 = margin + Math.floor((usableI - (nI * ci + (nI - 1) * gap)) / 2)
  const j0 = margin + Math.floor((usableJ - (nJ * cj + (nJ - 1) * gap)) / 2)

  const out = []
  for (let r = 0; r < nJ; r++) {
    // Alternate rows pushed half a step across. A staggered row reaches half a
    // step further, so the last item in it can fall outside the margin; it is
    // DROPPED rather than allowed to sit in the margin, because a preset that
    // breaks its own margin looks like a bug rather than a layout.
    const shift = stagger && r % 2 === 1 ? Math.round(stepI / 2) : 0
    for (let c = 0; c < nI; c++) {
      const i = i0 + c * stepI + shift
      if (i + ci > g.cols - margin) continue
      out.push([i, j0 + r * stepJ])
    }
  }
  return out
}

/** The row a `field` cell is in, and how many rows the field has — for a vary that runs across them. */
function fieldRowOf(params, g, cell, { gapMm = FIELD_GAP_MM, marginMm = 300, cells = baffleCells } = {}) {
  const gap = cellsOfMm(gapMm, g)
  const margin = cellsOfMm(marginMm, g)
  const { cj } = cells(params, g.pitch)
  const usableJ = g.rows - 2 * margin
  const stepJ = cj + gap
  const rows = Math.max(1, Math.floor((usableJ + gap) / stepJ))
  const j0 = margin + Math.floor((usableJ - (rows * cj + (rows - 1) * gap)) / 2)
  return { r: Math.round((cell[1] - j0) / stepJ), rows }
}

/**
 * A grid of SQUARE places, each as big as the set's longer side, centred —
 * so a set turned a quarter keeps to its own square, for the Woven parquet.
 * The set is centred in its square, turned or not.
 */
function squaresGrid(params, g, { gapMm = 300, marginMm = 300, cells = baffleCells } = {}) {
  const gap = cellsOfMm(gapMm, g)
  const margin = cellsOfMm(marginMm, g)
  const { ci, cj } = cells(params, g.pitch)
  const side = Math.max(ci, cj)
  const usableI = g.cols - 2 * margin
  const usableJ = g.rows - 2 * margin
  if (side > usableI || side > usableJ) return null
  const step = side + gap
  const nI = Math.max(1, Math.floor((usableI + gap) / step))
  const nJ = Math.max(1, Math.floor((usableJ + gap) / step))
  const i0 = margin + Math.floor((usableI - (nI * side + (nI - 1) * gap)) / 2)
  const j0 = margin + Math.floor((usableJ - (nJ * side + (nJ - 1) * gap)) / 2)
  return { ci, cj, side, step, nI, nJ, i0, j0 }
}

function squares(params, g, opts = {}) {
  const q = squaresGrid(params, g, opts)
  if (!q) return []
  const { ci, cj, side, step, nI, nJ, i0, j0 } = q
  const out = []
  for (let r = 0; r < nJ; r++) {
    for (let c = 0; c < nI; c++) {
      const turned = (r + c) % 2 === 1
      // the footprint's own corner, the set centred in the square
      const w = turned ? cj : ci
      const h = turned ? ci : cj
      out.push([i0 + c * step + Math.floor((side - w) / 2), j0 + r * step + Math.floor((side - h) / 2)])
    }
  }
  return out
}

/**
 * Whether a `squares` place is one of the turned ones: the chequer's odd
 * squares, counted on the same grid squares() lays (a set sits inside its
 * square, so the square is the corner's floor over the step).
 */
function squareParity(params, g, cell, opts = {}) {
  const q = squaresGrid(params, g, opts)
  if (!q) return false
  const c = Math.floor((cell[0] - q.i0) / q.step)
  const r = Math.floor((cell[1] - q.j0) / q.step)
  return (r + c) % 2 === 1
}

/** The Sunset gradient's colours, light to dark: Coloured PET's straw through spice to plum. */
const SUNSET = ['Straw', 'Old Gold', 'Marigold', 'Latte', 'Marmalade', 'Arabian Spice', 'Pomegranate', 'Plum']

/**
 * A single centred row spanning the ceiling.
 *
 * A catalogue set grows its own fin count to span the depth, so one set is the
 * whole run. A model cannot grow — so the run becomes as many copies of it as
 * fit end to end, which is the same idea expressed the only way a fixed object
 * can express it.
 */
function row(params, g, { gapMm = 300, marginMm = 300, atJ = null,
  cells = baffleCells } = {}) {
  const gap = cellsOfMm(gapMm, g)
  const margin = cellsOfMm(marginMm, g)
  const { ci, cj } = cells(params, g.pitch)
  const usableI = g.cols - 2 * margin
  if (ci > usableI || cj > g.rows - 2 * margin) return []
  const step = ci + gap
  const n = Math.max(1, Math.floor((usableI + gap) / step))
  const i0 = margin + Math.floor((usableI - (n * ci + (n - 1) * gap)) / 2)
  const j = atJ ?? Math.floor((g.rows - cj) / 2)
  return Array.from({ length: n }, (_, k) => [i0 + k * step, j])
}

/**
 * One centred item — used when a catalogue set is already room-sized, and for
 * the Fly designs, each a finished piece on its own rather than a pattern to
 * repeat.
 */
function centred(params, g, { cells = baffleCells } = {}) {
  const { ci, cj } = cells(params, g.pitch)
  if (ci > g.cols || cj > g.rows) return []
  return [[Math.floor((g.cols - ci) / 2), Math.floor((g.rows - cj) / 2)]]
}

/** A band tight to each edge, leaving the middle of the ceiling free. */
function perimeter(params, g, { gapMm = 300, marginMm = 300, cells = baffleCells } = {}) {
  const margin = cellsOfMm(marginMm, g)
  const { cj } = cells(params, g.pitch)
  if (cj * 2 + margin * 2 >= g.rows) return []
  return [
    ...row(params, g, { gapMm, marginMm, atJ: margin, cells }),
    ...row(params, g, { gapMm, marginMm, atJ: g.rows - margin - cj, cells }),
  ]
}

/**
 * All four edges, centre left clear.
 *
 * `perimeter` above lays two BANDS, top and bottom, which is what a run of
 * baffles can do — a baffle is already room-length, so the sides are covered by
 * the runs themselves. A cloud is a discrete object, so an edge treatment has
 * to walk all four sides or it is just two rows.
 *
 * Falls back to a plain field when the ceiling is too small to have an inside:
 * a ring of one row is a row, and pretending otherwise puts two clouds in the
 * same cell for the overlap check to throw away.
 */
function ring(params, g, { gapMm = 300, marginMm = 300, cells = baffleCells } = {}) {
  const gap = cellsOfMm(gapMm, g)
  const margin = cellsOfMm(marginMm, g)
  const { ci, cj } = cells(params, g.pitch)
  const usableI = g.cols - 2 * margin
  const usableJ = g.rows - 2 * margin
  if (ci > usableI || cj > usableJ) return []
  const stepI = ci + gap
  const stepJ = cj + gap
  const nI = Math.max(1, Math.floor((usableI + gap) / stepI))
  const nJ = Math.max(1, Math.floor((usableJ + gap) / stepJ))
  if (nI < 3 || nJ < 3) return field(params, g, { gapMm, marginMm, cells })
  const i0 = margin + Math.floor((usableI - (nI * ci + (nI - 1) * gap)) / 2)
  const j0 = margin + Math.floor((usableJ - (nJ * cj + (nJ - 1) * gap)) / 2)
  const out = []
  for (let c = 0; c < nI; c++) {
    out.push([i0 + c * stepI, j0])
    out.push([i0 + c * stepI, j0 + (nJ - 1) * stepJ])
  }
  for (let r = 1; r < nJ - 1; r++) {
    out.push([i0, j0 + r * stepJ])
    out.push([i0 + (nI - 1) * stepI, j0 + r * stepJ])
  }
  return out
}

/**
 * A finished design's card, in the bar of the product it is (`bar`, see
 * designProductOf): ONE of it, in the middle of the ceiling. Drawn by the
 * Pebble's code whichever bar it is in, so it places `pebble` items.
 *
 * It never takes over the brush (`adopts: false`). In another product's bar
 * that is the rule already; in the Pebble's own, a design is not something
 * the sidebar can specify — its model is the design's alone — so a brush
 * carrying it would be a Pebble the fields cannot show.
 */
function designCard(id, bar) {
  const design = pebblePresetFor(id)
  return {
    key: `${bar}-${id}`,
    type: bar,
    places: 'pebble',
    adopts: false,
    label: presetLabel(design),
    hint: `One ${presetLabel(design)}, a finished design, in the middle of the ceiling`,
    // The model named up front: it is placed by its size before the
    // reconcile that would set it.
    product: () => ({ ...defaultPebbleParams(), model: design.model, preset: id, drop: 0.35 }),
    arrange: (params, g) => centred(params, g, { cells: pebbleCells }),
  }
}

/**
 * A quincunx over the middle: one in the centre and four on the diagonals.
 *
 * Five, and not a number that depends on the room. A cluster is a feature, and
 * a feature that grows with the ceiling is a field with extra steps.
 */
function cluster(params, g, { gapMm = 300, cells = baffleCells } = {}) {
  const gap = cellsOfMm(gapMm, g)
  const { ci, cj } = cells(params, g.pitch)
  const stepI = ci + gap
  const stepJ = cj + gap
  const cI = Math.floor((g.cols - ci) / 2)
  const cJ = Math.floor((g.rows - cj) / 2)
  return [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]
    .map(([di, dj]) => [cI + di * stepI, cJ + dj * stepJ])
    .filter(([i, j]) => i >= 0 && j >= 0 && i + ci <= g.cols && j + cj <= g.rows)
}

// ---------------------------------------------------------------------------
// ceiling tiles, Fly and Pebble — "can you make some presets for the products
// that don't have them yet"
// ---------------------------------------------------------------------------

/**
 * How big a tile block to lay so that blocks of it cover the ceiling: as many
 * whole modules as fit each way, inside `marginMm`, in blocks of at most
 * TILE_FILL_MAX a side and all the same size, so a field of them with no gap
 * is one unbroken tiled ceiling. The default room's 7.5 x 7 m takes one block
 * of 12 x 11.
 */
function tileFill(size, g, marginMm = 0) {
  const mod = TILE_SIZES[size].module
  const fit = (cells, modMm) => Math.max(1, Math.floor(((cells - 2 * cellsOfMm(marginMm, g)) * g.pitch * 1000) / modMm))
  const split = (n) => Math.floor(n / Math.ceil(n / TILE_FILL_MAX))
  return { cols: split(fit(g.cols, mod.x)), rows: split(fit(g.rows, mod.z)) }
}

/** A tile block's spec, reconciled here so its size is the one it is laid at. */
const tileBlock = (spec) => reconcileTile({ ...emptyTileParams(), size: '600x600', thickness: 25, ...spec })

/**
 * Which tile of the WHOLE ceiling this one is: its block's place on the grid,
 * in modules, plus its own column and row inside the block (reading order
 * along x, rows along z — see setQuarter). So a pattern that runs across
 * several blocks meets itself at their joins.
 */
function tileAt(params, cell, g, index) {
  const mx = (params.moduleMm?.x ?? 600) / 1000
  const mz = (params.moduleMm?.z ?? 600) / 1000
  return {
    col: Math.round((cell[0] * g.pitch) / mx) + (index % params.cols),
    row: Math.round((cell[1] * g.pitch) / mz) + Math.floor(index / params.cols),
  }
}

/** Per-tile edits for every tile of a block that `pick` gives a face to. */
function tileEdits(params, cell, g, pick) {
  const out = {}
  for (let k = 0; k < params.cols * params.rows; k++) {
    const face = pick(tileAt(params, cell, g, k))
    if (face) out[k] = face
  }
  return out
}

/**
 * A TILED CEILING DRAWN TILE BY TILE — "can u make some good aesthetic preset
 * for ceiling tiles". A design says which face goes on each tile of the
 * ceiling, and this lays it.
 *
 *   - `faces`: the faces it uses, by name — a range and its face
 *     ({ ttype: 'CT7', pattern: 'CT7-Oat' }, { ttype: 'wood-classic', wood: … }).
 *   - `pick(c, r, N, M)`: the face's name for the tile in column c, row r of a
 *     ceiling N whole modules across and M down — so a frame stays a frame and
 *     a rug stays in the middle on any ceiling.
 *
 * The ceiling is cut into rectangles of one RANGE each — a block is one range;
 * faces of one range differ tile by tile through tileOverrides — taken row by
 * row, as wide and then as deep as the range runs, and a rectangle over
 * TILE_FILL_MAX a side is split evenly, as tileFill splits. They are laid edge
 * to edge from the ceiling's corner, every 600 x 600 range on the same 600 mm
 * module, so the joins between ranges are the joins between tiles. Every
 * block has the design's grid, colour and board, so the grid runs unbroken.
 *
 * FROM THE CORNER, NOT CENTRED: "place tiles normally without trying anything
 * to place evenly". The design used to split what was left over between the
 * two walls, and that put every block a part of a module off the lattice a
 * dragged tile snaps to (snapCorner, counted from the corner): moved, a piece
 * of the rug was pulled sideways into its neighbours, went red and was put
 * back. Laid from the corner, as Fill and the ceiling tiled whole are, a block
 * is on that lattice and moves in whole tiles beside the others. What is left
 * over is a strip along the far walls.
 *
 * Returns, for a grid, [{ cell, params }] — the same each time it is asked
 * (memoised by the grid), because arrange and vary each ask for it.
 */
function tileDesign({ size = '600x600', grid, gridColour, thickness = 25, faces, pick }) {
  const memo = new Map()
  const spec = (name) => ({ size, grid, gridColour, thickness, ...faces[name] })
  // what makes two faces one block: the range (and a whole set, which lays its
  // own quarters)
  const rangeOf = (name) => `${faces[name].ttype}|${faces[name].patternSet ?? ''}`
  const FACE_FIELDS = ['wood', 'perforation', 'pattern', 'textile']
  return (g) => {
    const at = `${g.cols}x${g.rows}@${g.pitch}`
    if (memo.has(at)) return memo.get(at)
    // THE MODULE, as tileFill takes it — not a one-tile block's own size,
    // which is the panel (595 mm), not the 600 mm it is laid on
    const mod = TILE_SIZES[size].module
    const unit = { ci: cellsOfMm(mod.x, g), cj: cellsOfMm(mod.z, g) }
    const N = Math.floor(g.cols / unit.ci)
    const M = Math.floor(g.rows / unit.cj)
    const out = []
    if (N >= 1 && M >= 1) {
      const face = Array.from({ length: M }, (_, r) => Array.from({ length: N }, (_, c) => pick(c, r, N, M)))
      const taken = Array.from({ length: M }, () => Array(N).fill(false))
      for (let r = 0; r < M; r++) {
        for (let c = 0; c < N; c++) {
          if (taken[r][c]) continue
          const range = rangeOf(face[r][c])
          let w = 1
          while (c + w < N && !taken[r][c + w] && rangeOf(face[r][c + w]) === range) w++
          let h = 1
          while (r + h < M && face[r + h].slice(c, c + w).every((f, k) => !taken[r + h][c + k] && rangeOf(f) === range)) h++
          for (let rr = r; rr < r + h; rr++) for (let cc = c; cc < c + w; cc++) taken[rr][cc] = true
          // split evenly to at most TILE_FILL_MAX a side
          const nx = Math.ceil(w / TILE_FILL_MAX)
          const ny = Math.ceil(h / TILE_FILL_MAX)
          const cut = (n, parts) => Array.from({ length: parts }, (_, k) => Math.floor(((k + 1) * n) / parts) - Math.floor((k * n) / parts))
          let rr0 = r
          for (const bh of cut(h, ny)) {
            let cc0 = c
            for (const bw of cut(w, nx)) {
              // the block wears its commonest face; the others are its tiles' own
              const names = []
              for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) names.push(face[rr0 + y][cc0 + x])
              const counts = new Map()
              names.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1))
              const main = [...counts].sort((a, b) => b[1] - a[1])[0][0]
              const tileOverrides = {}
              names.forEach((n, k) => {
                if (n === main) return
                const own = Object.fromEntries(FACE_FIELDS.filter((f) => faces[n][f] != null).map((f) => [f, faces[n][f]]))
                if (Object.keys(own).length) tileOverrides[k] = own
              })
              out.push({
                cell: [cc0 * unit.ci, rr0 * unit.cj],
                params: { ...tileBlock({ ...spec(main), cols: bw, rows: bh }), tileOverrides },
              })
              cc0 += bw
            }
            rr0 += bh
          }
        }
      }
    }
    memo.set(at, out)
    return out
  }
}

/**
 * A preset from a tileDesign: its blocks where the design puts them, each as
 * the design faces it. Offered on the tiles' bar, which shows nothing else
 * now (PRESET_BARS_HIDDEN).
 */
function tileComposition({ key, label, hint, offered = true, ...design }) {
  const layout = tileDesign(design)
  return {
    key,
    type: 'tiles',
    label,
    hint,
    offered,
    product: (g) => layout(g)[0]?.params ?? tileBlock({ size: design.size ?? '600x600' }),
    arrange: (params, g) => layout(g).map((b) => b.cell),
    vary: (params, cell, i, g) => layout(g)[i]?.params ?? params,
  }
}

/** How far a tile is from the ceiling's edge, in tiles: 0 for the outermost ring. */
const ringOf = (c, r, N, M) => Math.min(c, r, N - 1 - c, M - 1 - r)

// No Statement Solution layouts: "Sunwashed" and "Woodland row" placed Pebbles
// mixed by hand in Statement Solution, which is presets only now — asked for:
// "put them all under statement solutions … the finishes we already have in
// statement solutions — we dont want that for now" — and the user chose to
// remove both cards rather than have them place the presets.

// ---------------------------------------------------------------------------

/**
 * The gap a cloud layout leaves between panels.
 *
 * Smaller than the 600 mm a baffle field uses, and for a physical reason: a
 * baffle is a metres-long run and its neighbours read as separate objects
 * however close they are, where a cloud is a discrete panel and a wide gap
 * reads as things scattered rather than a ceiling.
 *
 * In MILLIMETRES, like every other distance here, because a cell is 100 mm
 * today and was 300 mm not long ago.
 */
const CLOUD_GAP_MM = 350

/**
 * THE SUNBURST CLUSTER, from a picture of five round clouds, asked for as "we
 * want it to go in the presets for the cloud ... make it similar to in the
 * picture and then use the given textures on it":
 *
 *     1200  Red-CL-R-05 (Cloud Series CL-05, Red, round)
 *      900  Designer Textile Yellow 5, FB4
 *     1200  Colour Core Arabian Spice, FB-CC-01
 *      600  Colour Core Coral Haze, FB-CC-01
 *      900  Yellow-CL-R-05 (Cloud Series CL-05, Yellow, round)
 *
 * Laid out as drawn: the picture's 1200 mm circles are 235 px across, so a
 * pixel is 5.1 mm, and each centre is measured from the middle of the group.
 * Two pairs OVERLAP in plan, and are hung apart in height so they may — see
 * layers.js. The one drawn on top hangs lower, reading the picture from below,
 * as the presets are shot: the yellow fabric under the red print, the yellow
 * print under Arabian Spice.
 *
 * The heights are not taste alone. A cloud's wire legs fan from over its centre
 * out to near its rim, and pass up through whatever hangs above; the yellow
 * print overlaps Arabian Spice by about 200 mm, which only clears its legs with
 * Arabian Spice high and the print low. The suite checks every pair.
 *
 * `at` is the centre in millimetres from the group's, on the PLAN: x is the
 * picture's across, NEGATED, and z its down. Negated because the picture is
 * read from below, and a plan seen from below is mirrored — so it is mirrored
 * back here, and the cluster looks like the picture from the room and on its
 * card (shot from below, as every preset is). `drop` is in metres, to the top
 * of the panel.
 */
// COLOUR CORE FABRIC IS OFF CLOUDS — "we have to remove it" (lib/clouds.js,
// CLOUD_FAMILIES). The pieces below that wore it, as the pictures they were
// drawn from said, wear the nearest Designer Textile (FB1) by colour instead:
// Oat → FB1 Neutral 11, Straw → FB1 Neutral 10, Arabian Spice → FB1 Rust 5,
// Coral Haze → FB1 Rust 3, Smoke Blue → FB1 Blue 3, Mushroom → FB1 Grey 7.
// The notes over each picture still say what it showed.
export const SUNBURST = [
  { at: [644, -286], size: 1200, family: 'cloud-series', colour: 'CL-05_Red', drop: 0.30 },
  { at: [-40, -985], size: 900, family: 'designer-textiles', colour: 'FB4_Yellow_5', drop: 0.65 },
  { at: [-643, 189], size: 1200, family: 'designer-textiles', colour: 'FB1_Rust_5', drop: 0.30 },
  { at: [404, 786], size: 600, family: 'designer-textiles', colour: 'FB1_Rust_3', drop: 0.50 },
  { at: [-347, 985], size: 900, family: 'cloud-series', colour: 'CL-05_Yellow', drop: 0.85 },
]

/**
 * THE GREEN TRIO, from a second picture, asked for as "now make this preset":
 *
 *      600  Designer Textile Green 5, FB3
 *      900  Green-CL-R-05 (Cloud Series CL-05, Green, round)
 *     1200  Designer Textile Green 6, FB1
 *
 * Measured as the Sunburst was: circles fitted to the picture's edges, 131.8,
 * 197.8 and 263.4 px across, so a pixel is 4.56 mm; each centre is from the
 * middle of the three's outline, x negated. The 600 is drawn UNDER both others
 * (the print and the 1200's fabric cover it where they meet), so seen from
 * below it is the top layer, highest, and the two hang under it. They do not
 * touch each other, so their heights are free: stepped, the biggest lowest.
 *
 * The 1200 overlaps the 600 by about 180 mm, inside the reach of its legs at
 * the panel; it clears them because the 600 hangs well above, where the legs
 * have not yet fanned out that far. The 900 overlaps by about 45 mm, outside
 * its legs at any height.
 */
export const GREEN_TRIO = [
  { at: [256, -339], size: 600, family: 'designer-textiles', colour: 'FB3_Green_5', drop: 0.30 },
  { at: [-405, -518], size: 900, family: 'cloud-series', colour: 'CL-05_Green', drop: 0.50 },
  { at: [256, 369], size: 1200, family: 'designer-textiles', colour: 'FB1_Green_6', drop: 0.65 },
]

/**
 * THE RUST STEPS, from a third picture, asked for as "this now?" — SQUARES
 * this time:
 *
 *      600  Red-CL-S-05 (Cloud Series CL-05, Red, square)
 *      900  Designer Textile Rust 4, FB2
 *      600  Colour Core Oat, FB-CC-01
 *
 * Measured off the picture's edges: the 900 is 198 px and the Oat 132, so a
 * pixel is 4.55 mm. The print is drawn smaller (123 px) though labelled 600;
 * it is placed at 600 by its drawn centre. Centres from the middle of the
 * three's outline, x negated, as the others.
 *
 * The picture STACKS them: the Oat covers the print's lower corner and the
 * 900 covers the Oat's upper one, so from below the print is the top layer,
 * the Oat the middle and the 900 the lowest. The print and the 900 do not
 * touch. Square clouds are measured as their boxes (layers.js). The print
 * overlaps the Oat well inside the Oat's wire legs at its panel, and clears
 * them only by hanging high, where they are still close together; the Oat
 * overlaps the 900 only just inside its legs, and the 100 mm of air the rule
 * asks for is enough to clear them.
 */
export const RUST_STEPS = [
  { at: [499, -110], shape: 'square', size: 600, family: 'cloud-series', colour: 'CL-05_Red', drop: 0.25 },
  { at: [-349, -237], shape: 'square', size: 900, family: 'designer-textiles', colour: 'FB2_Rust_4', drop: 0.75 },
  { at: [151, 387], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB1_Neutral_11', drop: 0.55 },
]

/**
 * THE GREEN HIVE, from a fourth picture, asked for as "make this preset in
 * clouds" — five HEXAGONS this time:
 *
 *      600  Green-CL-H-04 (Cloud Series CL-04, Green, hexagon)
 *      900  Designer Textile Green 5, FB5
 *     1200  Green-CL-H-04
 *      600  Designer Textile Green 5, FB5
 *     1200  Designer Textile Green 5, FB5
 *
 * Drawn corners up and down, which is how the hexagon files lie on the plan
 * (corners along z), so none is turned. Measured off the picture's edges: the
 * two 1200s are 178 and 176 px corner to corner, so a pixel is 6.8 mm — the
 * file's "1200" measures 1208 across the corners. The 600 print's lower corner
 * is hidden, so its centre is its top corner plus half the other 600's height.
 * Centres from the middle of the five's outline, x negated, as the others.
 *
 * Only ONE pair overlaps: the 900 is drawn over the 600 print's lower corner,
 * so seen from below the print is on top, highest, and the 900 hangs under it
 * — low enough, at 650 mm, that its wire legs have closed in past the print
 * (at 500 mm they would cut it). Hexagons are measured as hexagons for this
 * (layers.js): as boxes, the 900 and the 1200 fabric below it, and the 1200
 * print and the 600 fabric, would have overlapped too, and the 900 would have
 * had to hang 1.85 m down. The other heights are free: the 600s high, the
 * 1200s lower.
 */
export const GREEN_HIVE = [
  { at: [823, -925], shape: 'hexagon', size: 600, family: 'cloud-series', colour: 'CL-04_Green', drop: 0.25 },
  { at: [517, -445], shape: 'hexagon', size: 900, family: 'designer-textiles', colour: 'FB5_Green_5', drop: 0.65 },
  { at: [-704, -309], shape: 'hexagon', size: 1200, family: 'cloud-series', colour: 'CL-04_Green', drop: 0.45 },
  { at: [-1183, 459], shape: 'hexagon', size: 600, family: 'designer-textiles', colour: 'FB5_Green_5', drop: 0.30 },
  { at: [915, 622], shape: 'hexagon', size: 1200, family: 'designer-textiles', colour: 'FB5_Green_5', drop: 0.55 },
]

/**
 * THE BLUE TRIANGLES, from a fifth picture, asked for as "now this" — four
 * TRIANGLES, one of them pointing down:
 *
 *     1200  Blue-CL-T-05 (Cloud Series CL-05, Blue, triangle), top right
 *      900  Designer Textile Blue 6, FB5, pointing down, left
 *     1200  Blue-CL-T-05, bottom left
 *      900  Designer Textile Blue 6, FB5, bottom right
 *
 * TURNED. The two triangle files point opposite ways — the 1200's point at +z,
 * the 900's at -z (TRIANGLE_BRIDLE in layers.js) — and the picture's up is -z
 * seen from below. So both 1200s and the 900 that points down are turned half
 * round (`rot: 180`); the other 900 is as its file is. A composition centres
 * a turned cloud by its turned footprint (composition()).
 *
 * Measured off the picture's edges at 6.7 mm a pixel (the 1200s are 174 px
 * across and 159 high, the files 1166 x 1040 mm; the 900s 133 x 117, the
 * files 901 x 804). Hidden corners are taken from the straight edges that
 * show. Centres from the middle of the four's outline, x negated.
 *
 * NOT EXACTLY AS DRAWN, because it cannot be hung as drawn. A triangle hangs
 * from four legs meeting over a point 45 mm (900) to 189 mm (1200) off its
 * centre toward its flat side, and those legs pass up through whatever hangs
 * above it:
 *   - The bottom print hangs LOWEST, at 850 mm, though the picture draws the
 *     down-pointing 900's tip and the other 900's edge over it. Where the
 *     900s hang lower, their legs start right over the print's point (11 mm
 *     off) and inside its outline; hung under them, the print's legs meet
 *     273 and 304 mm clear of them.
 *   - The top print and the down-pointing 900 are each 110 mm further apart
 *     than drawn, the print to the picture's right and the 900 to its left.
 *     As drawn, the print's legs meet 2 mm from the 900's corner and the
 *     900's inside the print, so neither could hang under the other. The
 *     print hangs under the 900 (at 800 mm, the 900 at 250), as drawn.
 */
export const BLUE_TRIANGLES = [
  { at: [-341, -626], shape: 'triangle', size: 1200, rot: 180, family: 'cloud-series', colour: 'CL-05_Blue', drop: 0.80 },
  { at: [331, -64], shape: 'triangle', size: 900, rot: 180, family: 'designer-textiles', colour: 'FB5_Blue_6', drop: 0.25 },
  { at: [224, 422], shape: 'triangle', size: 1200, rot: 180, family: 'cloud-series', colour: 'CL-05_Blue', drop: 0.85 },
  { at: [-318, 770], shape: 'triangle', size: 900, family: 'designer-textiles', colour: 'FB5_Blue_6', drop: 0.35 },
]

/**
 * THE NEXT THREE PICTURES, asked for as "the previous one and these two".
 * Measured as the others (centres from the middle of each picture's outline,
 * x negated), the heights found by trying every combination against the
 * wire rule and keeping the drawn front-to-back order wherever it can be.
 *
 * THE RUST PINWHEEL — five triangles turned about a centre, none touching:
 *
 *     1200  Red-CL-T-04 (Cloud Series CL-04, Red, triangle), top, pointing right
 *      900  Designer Textile Rust 4, FB2, top left, pointing left
 *      900  Colour Core Coral Haze, FB-CC-01, right, pointing left
 *     1200  Red-CL-T-04, bottom left, pointing down
 *      900  Designer Textile Rust 4, FB2, bottom right, pointing down-left
 *
 * 5.75 mm a pixel (the 1200s 204 x 180 px, the 900s 156 x 139). The last is
 * drawn TURNED 45 degrees — its corners sit at 105, 225 and 345 degrees, one
 * of the eight turns a cloud has — so its box centre is found from its area's
 * centroid, 20 px toward its point, as the straight 900s measure. Turns: a
 * 1200 file points to +z, a 900 to -z, the picture's right is -x on the plan
 * and its down +z (from below). Nothing overlaps, so the heights are free.
 */
export const RUST_PINWHEEL = [
  { at: [-403, -584], shape: 'triangle', size: 1200, rot: 270, family: 'cloud-series', colour: 'CL-04_Red', drop: 0.45 },
  { at: [658, -607], shape: 'triangle', size: 900, rot: 270, family: 'designer-textiles', colour: 'FB2_Rust_4', drop: 0.30 },
  { at: [-736, -12], shape: 'triangle', size: 900, rot: 270, family: 'designer-textiles', colour: 'FB1_Rust_3', drop: 0.35 },
  { at: [543, 650], shape: 'triangle', size: 1200, family: 'cloud-series', colour: 'CL-04_Red', drop: 0.50 },
  { at: [-303, 706], shape: 'triangle', size: 900, rot: 225, family: 'designer-textiles', colour: 'FB2_Rust_4', drop: 0.40 },
]

/**
 * THE AMBER TRIO — three hexagons:
 *
 *      600  Colour Core Straw, FB-CC-02 (FB-GY-28_CC-04), top right
 *      900  Yellow-CL-H-05 (Cloud Series CL-05, Yellow, hexagon), left
 *      900  Colour Core Coral Haze, FB-CC-01, bottom right
 *
 * 6.3 mm a pixel (the 900s 140 px across the flats, the files 884 mm). The
 * print is drawn over Coral Haze's upper corner, so it hangs under it, at
 * 700 mm to Coral Haze's 300 (at 550 its wire would cut Coral Haze). Straw is
 * about 100 mm clear of the print.
 */
export const AMBER_TRIO = [
  { at: [-221, -671], shape: 'hexagon', size: 600, family: 'designer-textiles', colour: 'FB1_Neutral_10', drop: 0.35 },
  { at: [284, 0], shape: 'hexagon', size: 900, family: 'cloud-series', colour: 'CL-05_Yellow', drop: 0.70 },
  { at: [-284, 504], shape: 'hexagon', size: 900, family: 'designer-textiles', colour: 'FB1_Rust_3', drop: 0.30 },
]

/**
 * THE BLUE CASCADE — seven squares down the picture:
 *
 *      600  Colour Core Mushroom, FB-CC-01, top
 *     1200  Blue-CL-S-04 (Cloud Series CL-04, Blue, square)
 *      900  Colour Core Smoke Blue, FB-CC-01 — LABELLED 600, DRAWN 900 (115
 *           px, where the 600s are 76 and the 900 print 117): built as drawn
 *      600  Colour Core Mushroom, right of middle
 *      600  Colour Core Mushroom, far left
 *      900  Blue-CL-S-04 — LABELLED "Color Core - Mushroom", DRAWN as the
 *           blue nested-frames print: built as drawn
 *      600  Colour Core Smoke Blue, bottom
 *
 * Where a label and the drawing disagree, the drawing wins — the user's call,
 * "go with the drawing".
 *
 * 7.5 mm a pixel. Drawn stacked: the 1200 print over the top Mushroom, the
 * Smoke Blue 900 over the print and over the middle Mushroom, the 900 print
 * over that Mushroom, the bottom Smoke Blue over the 900 print. As drawn, two
 * of those could not hang:
 *   - The Smoke Blue 900's centre is 75 mm from the 1200 print's edge, so
 *     its legs would rise through the print from any height. The print hangs
 *     under it instead, at 800 mm to its 350 — the one pair the other way
 *     round from the picture — and the Smoke Blue is 100 mm further left
 *     than drawn, or the print would have to hang about 900 mm down.
 *   - The bottom Smoke Blue's centre is 86 mm from the 900 print's edge. It
 *     is 100 mm lower than drawn, and hangs under the print as drawn, at
 *     850 mm to its 400.
 * The rest hang as drawn: the Mushrooms high (200-300 mm), the 900 print
 * under the middle Mushroom. Everything is 50 mm up from where measured, so
 * the moved square leaves the group centred.
 */
export const BLUE_CASCADE = [
  { at: [101, -1411], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB1_Grey_7', drop: 0.25 },
  { at: [-473, -838], shape: 'square', size: 1200, family: 'cloud-series', colour: 'CL-04_Blue', drop: 0.80 },
  { at: [280, -316], shape: 'square', size: 900, family: 'designer-textiles', colour: 'FB1_Blue_3', drop: 0.35 },
  { at: [-379, 209], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB1_Grey_7', drop: 0.20 },
  { at: [765, 501], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB1_Grey_7', drop: 0.30 },
  { at: [-45, 790], shape: 'square', size: 900, family: 'cloud-series', colour: 'CL-04_Blue', drop: 0.40 },
  { at: [-38, 1411], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB1_Blue_3', drop: 0.85 },
]

/**
 * TWO MORE PICTURES, asked for as "now these" with a third that was the
 * Sunburst cluster's own picture again (re-measured, every centre within
 * 11 mm of SUNBURST's — so not added twice).
 *
 * THE BLUE RINGS — three circles:
 *
 *     1200  Blue-CL-R-04 (Cloud Series CL-04, Blue, round), top right
 *      900  Designer Textile Blue 6, FB2, left
 *      900  Blue-CL-R-04, bottom right
 *
 * 6.1 mm a pixel (the 1200 196 px across, the 900s 147-149). The fabric is
 * drawn over the 1200 print, so it hangs under it, at 650 mm to the print's
 * 300 (from about 500 mm it clears the print's wire; at 450 it would not). The 900 print touches
 * neither.
 */
export const BLUE_RINGS = [
  { at: [-107, -592], size: 1200, family: 'cloud-series', colour: 'CL-04_Blue', drop: 0.30 },
  { at: [439, 113], size: 900, family: 'designer-textiles', colour: 'FB2_Blue_6', drop: 0.65 },
  { at: [-436, 729], size: 900, family: 'cloud-series', colour: 'CL-04_Blue', drop: 0.45 },
]

/**
 * THE ROSE HEXAGONS — four hexagons, corners up and down as the files lie:
 *
 *      600  Designer Textile Brown 4, FB4, top
 *     1200  Red-CL-01 (Cloud Series CL-01, Red, hexagon), upper right
 *      600  Designer Textile Brown 4, FB4, middle
 *     1200  Red-CL-01, lower left
 *
 * 6.25 mm a pixel, off the 1200s (169 px across the flats, 191 corner to
 * corner; the files 1046 x 1208). The 600s are drawn at half the 1200s, where
 * the files' 600 is 56% of their 1200, so they come out a little bigger than
 * drawn. The lower print is drawn over the middle Brown, so it hangs under
 * it, at 800 mm to the Brown's 250 (from about 720 mm it clears the Brown's
 * wire; at 600 it would not). The top Brown and the upper print nest about 50 mm apart, and the
 * middle Brown sits about 80 mm under the upper print's corner: neither
 * pair touches.
 */
export const ROSE_HEXAGONS = [
  { at: [50, -1022], shape: 'hexagon', size: 600, family: 'designer-textiles', colour: 'FB4_Brown_4', drop: 0.30 },
  { at: [-500, -347], shape: 'hexagon', size: 1200, family: 'cloud-series', colour: 'CL-01_Red', drop: 0.45 },
  { at: [-9, 400], shape: 'hexagon', size: 600, family: 'designer-textiles', colour: 'FB4_Brown_4', drop: 0.25 },
  { at: [497, 725], shape: 'hexagon', size: 1200, family: 'cloud-series', colour: 'CL-01_Red', drop: 0.80 },
]

/**
 * THREE MORE PICTURES, sent with no words. Measured and hung as the others;
 * where a label and the drawing disagree, the drawing (the user's rule).
 *
 * THE BLUE ARROWS — four triangles:
 *
 *      900  Colour Core Smoke Blue, FB-CC-01, top, pointing down
 *     1200  Blue-CL-01 (Cloud Series CL-01, Blue, triangle), pointing right
 *      900  Colour Core Smoke Blue, middle, pointing left
 *     1200  Blue-CL-01, bottom, pointing right
 *
 * 6.4 mm a pixel (the 900s 141 x 125 px, the files 901 x 804). Each Smoke
 * Blue is drawn over a print, so hangs under it. The top one clears its
 * print's wire hung low (650 mm to the print's 200). The middle one and the
 * bottom print could not stack at all where drawn — each one's legs meet
 * within about 60 mm of the other's edge — so they are 75 mm further apart
 * each, the Smoke Blue to the picture's left and the print to its right,
 * and the Smoke Blue hangs at 800 mm to the print's 200.
 */
export const BLUE_ARROWS = [
  { at: [83, -931], shape: 'triangle', size: 900, rot: 180, family: 'designer-textiles', colour: 'FB1_Blue_3', drop: 0.65 },
  { at: [282, -435], shape: 'triangle', size: 1200, rot: 270, family: 'cloud-series', colour: 'CL-01_Blue', drop: 0.20 },
  { at: [427, 349], shape: 'triangle', size: 900, rot: 270, family: 'designer-textiles', colour: 'FB1_Blue_3', drop: 0.80 },
  { at: [-353, 755], shape: 'triangle', size: 1200, rot: 270, family: 'cloud-series', colour: 'CL-01_Blue', drop: 0.20 },
]

/**
 * THE TEAL SUNBURST — a 1200 Blue-CL-S-05 (Cloud Series CL-05, Blue, square)
 * with three Designer Textile Blue 6, FB2: a 600 left, a 900 right, a 600
 * below. 7.1 mm a pixel (the print 164 px, the files 1166 mm). The print is
 * drawn over the left 600 and the right 900, so hangs under them (400 mm to
 * their 200 and 250); the bottom 600 is drawn over the print, so hangs under
 * it, at 800 mm. Where drawn its centre is 129 mm from the print's edge, and
 * it would have to hang about a metre down to clear the print's wire: it is
 * 75 mm lower than drawn instead. Everything is 39 mm up from where measured,
 * so the group stays centred.
 */
export const TEAL_SUNBURST = [
  { at: [121, -217], shape: 'square', size: 1200, family: 'cloud-series', colour: 'CL-05_Blue', drop: 0.40 },
  { at: [898, -284], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB2_Blue_6', drop: 0.20 },
  { at: [-760, -430], shape: 'square', size: 900, family: 'designer-textiles', colour: 'FB2_Blue_6', drop: 0.25 },
  { at: [-263, 572], shape: 'square', size: 600, family: 'designer-textiles', colour: 'FB2_Blue_6', drop: 0.80 },
]

/**
 * THE MOSS CIRCLES — four circles:
 *
 *      600  Designer Textile Green 5, FB2, top right
 *      900  Green-CL-01 (Cloud Series CL-01, Green, round), middle
 *      600  Designer Textile Green 5, FB1, left
 *      900  Designer Textile Green 5, FB2, bottom right — LABELLED 600,
 *           DRAWN 900 (123 px, as the print's 124; the 600s are 81)
 *
 * 7.3 mm a pixel. The left 600 is drawn over the print, so hangs under it,
 * at 500 mm to the print's 250. Nothing else touches.
 */
export const MOSS_CIRCLES = [
  { at: [-347, -1073], size: 600, family: 'designer-textiles', colour: 'FB2_Green_5', drop: 0.35 },
  { at: [194, -321], size: 900, family: 'cloud-series', colour: 'CL-01_Green', drop: 0.25 },
  { at: [489, 266], size: 600, family: 'designer-textiles', colour: 'FB1_Green_5', drop: 0.50 },
  { at: [-347, 923], size: 900, family: 'designer-textiles', colour: 'FB2_Green_5', drop: 0.40 },
]

/** One cloud of a composition (SUNBURST … MOSS_CIRCLES) as a cloud spec; round unless it says. */
const pieceParams = (c) => ({
  shape: c.shape ?? 'circle', size: c.size, family: c.family, colour: c.colour, drop: c.drop,
})

/**
 * A composition from a picture, as a preset's own fields: the first cloud as
 * the product, each one at its place around the middle of the ceiling, and
 * placed as ONE group — it moves, turns and deletes together, being one piece
 * of design.
 */
const composition = (clouds) => ({
  type: 'clouds',
  product: () => ({ ...defaultCloudParams(), ...pieceParams(clouds[0]) }),
  arrange: (params, g) => clouds.map((c) => {
    const { ci, cj } = cloudCells({ ...params, ...pieceParams(c) }, g.pitch)
    // Centred by its footprint AS TURNED — the box round its turned box, the
    // arithmetic of grid.js footprint — since that is what a cloud is drawn
    // in the middle of. Unturned, or turned half round, it is its own box.
    const t = (cloudTurn(c) * Math.PI) / 180
    const span = (v) => Math.max(1, Math.ceil(v - 1e-6))
    const ti = span(ci * Math.abs(Math.cos(t)) + cj * Math.abs(Math.sin(t)))
    const tj = span(ci * Math.abs(Math.sin(t)) + cj * Math.abs(Math.cos(t)))
    const cells = (mm) => Math.round(mm / 1000 / g.pitch)
    return [
      Math.round(g.cols / 2 + cells(c.at[0]) - ti / 2),
      Math.round(g.rows / 2 + cells(c.at[1]) - tj / 2),
    ]
  }),
  vary: (params, cell, i) => ({ ...params, ...pieceParams(clouds[i] ?? clouds[0]) }),
  turn: (i) => cloudTurn(clouds[i]),
})

/** A composition cloud's turn: one a cloud can be saved at (45 degree steps), or none. */
const cloudTurn = (c) => (CLOUD_ROTATIONS.includes(c?.rot) ? c.rot : 0)

/**
 * Every preset names the PRODUCT it places.
 *
 * It used to be baffles or nothing — applyPreset built defaultBaffleParams()
 * and stamped `type: 'baffles'` on the result whatever was asked for, which is
 * why clouds could not have presets at all rather than merely not having any.
 */
// ---------------------------------------------------------------------------
// THE CUSTOM SINGLE-FLY DESIGNS
// ---------------------------------------------------------------------------
//
// Asked for, with three pictures: "make 2 custom preset for now in fly, u can
// refer to these images. Keep in mind, half of them would be mirrored and half
// non mirrored, minimum number would be 6 fly models and they will be even
// models." Of the three, the user chose the zigzag and the two flowers; then
// "make one more", the third picture's ring.
//
// Each wing is a SINGLE FLY of its own (Fly-1, or Fly-1-mirrored), in the
// Statement Solution texture its picture names, turned in plan by its piece
// spin (lib/pieceTurns) — the angles the pictures have, which a Fly's quarter
// turns do not. Half of every design mirrored, an even count, six or more: as
// a batch of single flies placed by hand is (lib/fly.js).
//
// `x`/`z`: the wing's middle from the ceiling's middle, in mm. The pictures
// are read from BELOW, as the ceiling is seen, so x is the picture's, negated.
//
// NOT AS TIGHT AS THE PICTURES. Every set on the ceiling keeps to its own
// rectangle (633 x 505 mm for a single fly), and no two may overlap; the
// pictures' wings sit closer than that. So the zigzag's wings are 790 mm apart
// along it and each flower's petals 700 mm out from its middle, the least that
// keeps the rectangles apart. Said so to the user.
//
// Placed as ONE GROUP and ONE BATCH (applyPreset): they move and turn
// together, and deleting one takes the design, as one of a hand-placed batch
// takes its batch. Whole or not at all — a design with a wing missing is not
// half and half any more. A click leaves the brush as it was (`adopts:
// false`): a design is not a brush to carry on placing with.
const SINGLE_FLY_DESIGNS = [
  {
    key: 'fly-zigzag',
    label: 'Zigzag · Blue',
    hint: 'Six single flies on a diagonal, flipped by turns — navy, streaks, grey-blue and back; three plain, three mirrored',
    // The first picture: FB5 Blue 2 ("Designer Textile Blue FB5-2") at the
    // ends, SR-NC-04 (its streaked cut, B) next in, FB-BL-17 in the middle.
    // Each wing along the line and flipped from its neighbour, so the points
    // run up and down it — a sawtooth, the picture's zigzag. The lower three
    // plain, the upper three the mirrored fly.
    wings: [
      { x: 1512, z: 1270, spin: 320, mirrored: false, colour: 'FB5_Blue_2' },
      { x: 908, z: 762, spin: 140, mirrored: false, colour: 'SR-NC-04_B' },
      { x: 302, z: 254, spin: 320, mirrored: false, colour: 'FB-BL-17' },
      { x: -302, z: -254, spin: 140, mirrored: true, colour: 'FB-BL-17' },
      { x: -908, z: -762, spin: 320, mirrored: true, colour: 'SR-NC-04_B' },
      { x: -1512, z: -1270, spin: 140, mirrored: true, colour: 'FB5_Blue_2' },
    ],
  },
  {
    key: 'fly-two-flowers',
    label: 'Two flowers · Blue',
    hint: 'Two flowers of five single flies — pale TP-BL-03 plain, deeper TP-BL-01 mirrored',
    // The third picture: two five-petal flowers, the pale one (TP-BL-03) up
    // and to the left, the deeper one (TP-BL-01) down and to the right.
    // Petals point in to the flower's middle, turned a fifth of a turn each.
    // The pale flower is the plain fly, the deeper one the mirrored.
    wings: [
      { x: 1000, z: -1500, spin: 0, mirrored: false, colour: 'TP-BL-03' },
      { x: 1666, z: -1016, spin: 288, mirrored: false, colour: 'TP-BL-03' },
      { x: 1411, z: -234, spin: 216, mirrored: false, colour: 'TP-BL-03' },
      { x: 589, z: -234, spin: 144, mirrored: false, colour: 'TP-BL-03' },
      { x: 334, z: -1016, spin: 72, mirrored: false, colour: 'TP-BL-03' },
      { x: -1000, z: 100, spin: 0, mirrored: true, colour: 'TP-BL-01' },
      { x: -334, z: 584, spin: 288, mirrored: true, colour: 'TP-BL-01' },
      { x: -589, z: 1366, spin: 216, mirrored: true, colour: 'TP-BL-01' },
      { x: -1411, z: 1366, spin: 144, mirrored: true, colour: 'TP-BL-01' },
      { x: -1666, z: 584, spin: 72, mirrored: true, colour: 'TP-BL-01' },
    ],
  },
  {
    key: 'fly-green-ring',
    label: 'Ring · Green',
    hint: 'Eighteen single flies round a ring, dark FB3 Green 4 and pale TP-GR-03 by turns; nine plain, nine mirrored',
    // The second picture, then "make one more": eighteen wings round a ring,
    // FB3_Green_4 and TP-GR-03 by turns, each laid along the ring. The dark
    // ones are the plain fly, the pale ones the mirrored. 2,110 mm out from
    // the middle, a twentieth of a turn off square — the least at which no two
    // of the eighteen rectangles overlap — so about 4.9 m across.
    wings: [
      { x: -2078, z: -366, spin: 80, mirrored: false, colour: 'FB3_Green_4' },
      { x: -1827, z: -1055, spin: 60, mirrored: true, colour: 'TP-GR-03' },
      { x: -1356, z: -1616, spin: 40, mirrored: false, colour: 'FB3_Green_4' },
      { x: -722, z: -1983, spin: 20, mirrored: true, colour: 'TP-GR-03' },
      { x: 0, z: -2110, spin: 0, mirrored: false, colour: 'FB3_Green_4' },
      { x: 722, z: -1983, spin: 340, mirrored: true, colour: 'TP-GR-03' },
      { x: 1356, z: -1616, spin: 320, mirrored: false, colour: 'FB3_Green_4' },
      { x: 1827, z: -1055, spin: 300, mirrored: true, colour: 'TP-GR-03' },
      { x: 2078, z: -366, spin: 280, mirrored: false, colour: 'FB3_Green_4' },
      { x: 2078, z: 366, spin: 260, mirrored: true, colour: 'TP-GR-03' },
      { x: 1827, z: 1055, spin: 240, mirrored: false, colour: 'FB3_Green_4' },
      { x: 1356, z: 1616, spin: 220, mirrored: true, colour: 'TP-GR-03' },
      { x: 722, z: 1983, spin: 200, mirrored: false, colour: 'FB3_Green_4' },
      { x: 0, z: 2110, spin: 180, mirrored: true, colour: 'TP-GR-03' },
      { x: -722, z: 1983, spin: 160, mirrored: false, colour: 'FB3_Green_4' },
      { x: -1356, z: 1616, spin: 140, mirrored: true, colour: 'TP-GR-03' },
      { x: -1827, z: 1055, spin: 120, mirrored: false, colour: 'FB3_Green_4' },
      { x: -2078, z: 366, spin: 100, mirrored: true, colour: 'TP-GR-03' },
    ],
  },
]

/** The designs' data, for the checks. */
export const singleFlyDesigns = () => SINGLE_FLY_DESIGNS

/** A design of single flies as a preset: each wing a single fly where the design puts it. */
function singleFlyDesign(d) {
  return {
    key: d.key,
    type: 'fly',
    label: d.label,
    hint: d.hint,
    batch: true,
    adopts: false,
    // shown in the Fly's bar while its other presets are hidden (presetsShownFor)
    custom: true,
    product: () => ({ ...defaultFlyParams(), size: 1, family: 'statement-solution', colour: d.wings[0].colour, drop: 0.4, wingOverrides: {} }),
    arrange: (params, g) => {
      const { ci, cj } = flyCells(params, g.pitch)
      const cells = (mm) => mm / 1000 / g.pitch
      return d.wings.map((w) => [Math.round(g.cols / 2 + cells(w.x) - ci / 2), Math.round(g.rows / 2 + cells(w.z) - cj / 2)])
    },
    vary: (params, cell, i) => {
      const w = d.wings[i]
      return {
        ...params,
        colour: w.colour,
        ...(w.mirrored ? { mirrored: true } : {}),
        pieceTurns: w.spin ? { 0: { spin: w.spin, tilt: 0 } } : {},
      }
    },
  }
}

export const PRESETS = [
  {
    key: 'vmt-field',
    type: 'baffles',
    label: 'VMT field',
    hint: 'Wood Classic baffle sets across the ceiling',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'vmt', thickness: 20, width: 150,
        length: longestLength('vmt', g, 300),
        family: 'wood-classic', colour: 'WD-NC-13',
        spacing: 200, drop: 0.4,
      }
      return { ...base, count: clamp(Math.round(fitCount(base, g, 300) / 3), 4, 12) }
    },
    arrange: (params, g) => field(params, g, { gapMm: 600, marginMm: 300 }),
  },
  {
    key: 'blade-field',
    type: 'baffles',
    label: 'Blade field',
    hint: 'Blades in solid PET, alternating two colours',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'blade', shape: 'standard', thickness: 25, width: 150,
        length: longestLength('blade', g, 300),
        family: 'pet-solid', colour: 'StarGaze',
        spacing: 150, drop: 0.35,
      }
      return { ...base, count: clamp(Math.round(fitCount(base, g, 300) / 3), 4, 12) }
    },
    arrange: (params, g) => field(params, g, { gapMm: 600, marginMm: 300 }),
    // Banding by row, so the alternation reads across the ceiling rather than
    // as noise. Catalogue only — a model keeps the materials it shipped with.
    vary(params, cell, i, g) {
      const { cj } = baffleCells(params, g.pitch)
      const colours = ['StarGaze', 'Blue Fog']
      // Which ROW this cell is in. The step has to be the one `field` actually
      // used — it was written as `cj + 2`, two cells, which was the 600 mm gap
      // only while a cell happened to be 300 mm. At 100 mm that read every band
      // as the same colour.
      const step = cj + cellsOfMm(FIELD_GAP_MM, g)
      return { ...params, colour: colours[Math.round(cell[1] / step) % colours.length] }
    },
  },
  {
    key: 'tapered-wave',
    type: 'baffles',
    label: 'Tapered wave',
    hint: 'One mirrored tapered baffle set — a sawtooth ceiling line',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'blade', shape: 'tapered', thickness: 25, width: '125-225',
        length: longestLength('blade', g, 300),
        family: 'pet-solid', colour: 'Graphite',
        spacing: 150, mirror: 'alternate', drop: 0.35,
      }
      return { ...base, count: fitCount(base, g, 600) }
    },
    arrange: (params, g, { isModel }) =>
      (isModel ? row(params, g, { gapMm: 300, marginMm: 300 }) : centred(params, g)),
  },
  {
    // The key is the one it has always had, so a ceiling saved with it still
    // finds it. It was an ombré run — Signature Ombré on a VMT, then Colour
    // Core Ombre on a Blade — until the Blade became Coloured PET alone ("the
    // colored blade will have only colored pet panels"): a Coloured PET Flow
    // run now, mirrored by turns so its wave reverses, as the fade did.
    key: 'ombre-run',
    type: 'baffles',
    label: 'Flow baffle set',
    hint: 'Flow blades in coloured PET, alternate mirrored so the wave reverses',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        // Flow's one profile, 75 mm at the shorter end and 300 at the longer
        btype: 'blade', shape: 'flow', thickness: 25, width: '75-300',
        length: longestLength('blade', g, 300),
        family: 'pet-solid', colour: 'Blue Fog',
        spacing: 150, mirror: 'alternate', drop: 0.45,
      }
      return { ...base, count: fitCount(base, g, 600) }
    },
    arrange: (params, g, { isModel }) =>
      (isModel ? row(params, g, { gapMm: 600, marginMm: 300 }) : centred(params, g)),
  },
  // THREE TO SHOW — "add better baffle presets, make 3 aesthetic ones be
  // creative". The bar for baffles is hidden (PRESET_BARS_HIDDEN); these are
  // `offered`, so it shows them alone. The five above stay defined.
  {
    key: 'baffle-ripple',
    type: 'baffles',
    offered: true,
    label: 'Ripple canopy',
    hint: 'Blades in coloured PET rising and falling in a slow wave, each row a beat behind the last',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'blade', shape: 'standard', thickness: 25, width: 150,
        length: longestLength('blade', g, 300),
        family: 'pet-solid', colour: 'Smoke Blue',
        // open enough between fins for the wave to read from below
        spacing: 225, drop: 0.45,
      }
      return { ...base, count: clamp(Math.round(fitCount(base, g, 300) / 2), 6, 12) }
    },
    arrange: (params, g) => field(params, g, { gapMm: 300, marginMm: 300 }),
    // One full wave across each run's fins, 0.23 to 0.67 m down; each row's
    // wave a little further on, so the crests run diagonally over the room.
    vary(params, cell, i, g) {
      const { r } = fieldRowOf(params, g, cell, { gapMm: 300, marginMm: 300 })
      const n = Math.max(2, params.count | 0)
      const finOverrides = {}
      for (let f = 0; f < n; f++) {
        finOverrides[f] = { drop: Math.round((0.45 + 0.22 * Math.sin((f / (n - 1)) * Math.PI * 2 + r * 1.1)) * 100) / 100 }
      }
      return { ...params, finOverrides }
    },
  },
  {
    key: 'baffle-sunset',
    type: 'baffles',
    offered: true,
    label: 'Sunset gradient',
    hint: 'Rows of blades graded straw to plum across the room, like light going down',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'blade', shape: 'standard', thickness: 25, width: 200,
        length: longestLength('blade', g, 300),
        family: 'pet-solid', colour: SUNSET[0],
        spacing: 100, drop: 0.35,
      }
      return { ...base, count: clamp(Math.round(fitCount(base, g, 300) / 5), 3, 6) }
    },
    arrange: (params, g) => field(params, g, { gapMm: 250, marginMm: 300 }),
    // The row's place across the room picks its colour along the palette, so
    // the whole gradient fits whatever number of rows the room takes.
    vary(params, cell, i, g) {
      const { r, rows } = fieldRowOf(params, g, cell, { gapMm: 250, marginMm: 300 })
      const k = rows > 1 ? Math.round((r / (rows - 1)) * (SUNSET.length - 1)) : 0
      return { ...params, colour: SUNSET[clamp(k, 0, SUNSET.length - 1)] }
    },
  },
  {
    key: 'baffle-parquet',
    type: 'baffles',
    offered: true,
    label: 'Woven parquet',
    hint: 'Square blocks of Wood Classic, every other one turned a quarter — a basketweave overhead',
    product() {
      // 1200 long, six fins 225 apart: 1150 across, near enough square that a
      // block turned a quarter keeps to its square
      return {
        ...defaultBaffleParams(),
        btype: 'vmt', thickness: 20, width: 150, length: 1200,
        family: 'wood-classic', colour: 'WD-NC-13',
        spacing: 200, drop: 0.4, count: 6,
      }
    },
    arrange: (params, g) => squares(params, g, { gapMm: 300, marginMm: 300 }),
    // a chequer of two veneers, the turned ones the second
    vary(params, cell, i, g) {
      return { ...params, colour: squareParity(params, g, cell, { gapMm: 300, marginMm: 300 }) ? 'WD-NC-22' : 'WD-NC-13' }
    },
    turn: (i, cell, g, params) => (squareParity(params, g, cell, { gapMm: 300, marginMm: 300 }) ? 90 : 0),
  },
  {
    key: 'perimeter',
    type: 'baffles',
    label: 'Perimeter band',
    hint: 'Baffle sets around the edge, centre left clear for services',
    product(g) {
      return {
        ...defaultBaffleParams(),
        btype: 'vmt', thickness: 20, width: 150,
        length: longestLength('vmt', g, 300),
        // one of VMT's eight Wood Classic codes (the collection sheet's):
        // WD-NC-15, which it wore, isn't one
        family: 'wood-classic', colour: 'WD-NC-21',
        spacing: 100, drop: 0.35, count: 6,
      }
    },
    arrange: (params, g) => perimeter(params, g, { gapMm: 300, marginMm: 300 }),
  },

  // -------------------------------------------------------------------------
  // clouds
  //
  // Each one wears a DIFFERENT Cloud Series design, so the five buttons show
  // the range as well as the arrangement. These five use printed artwork rather
  // than Designer Textiles (the thirteen from pictures, last, mix in the fabrics,
  // because their pictures do): a series code like CL-01_Blue is one of sixteen
  // that this repo builds and can be written down with confidence, where a
  // fabric key comes off a CDN manifest and a stale one would reconcile to null
  // and quietly refuse to place.
  //
  // No layout sets `rot`. A cloud turns in 45 degree steps and a turned panel's
  // plan footprint is not the one cloudCells reports, so a rotated layout would
  // be checked for overlaps against the wrong boxes. Turning is a per-panel
  // decision, made after placing, where the result can be seen. The one
  // exception is a composition from a picture, whose clouds turn as drawn
  // (the Blue triangles' downward point): it centres each by its footprint
  // as turned, the box round its turned box (composition()).
  // -------------------------------------------------------------------------
  // THE FIRST FIVE — Hexagon field, Circle drift, Chequer, Centre cluster and
  // Perimeter ring, plain grids and rings of one printed design — are gone:
  // "remove cloud presets until perimeter ring". The clouds' bar opens on the
  // compositions from pictures, below.
  // THE SUNBURST CLUSTER — from a picture of five round clouds (see SUNBURST).
  // One composition in the middle of the ceiling, as one group, LAYERED: two
  // pairs overlap in plan, hung apart in height (layers.js).
  {
    key: 'cloud-sunburst',
    label: 'Sunburst cluster',
    hint: 'Five round clouds, layered at four heights: two CL-05 prints, Designer Textile and Colour Core',
    ...composition(SUNBURST),
  },
  // THE GREEN TRIO — from a second picture (see GREEN_TRIO): the small fabric
  // high, the green CL-05 print and the big fabric hung under it.
  {
    key: 'cloud-green-trio',
    label: 'Green trio',
    hint: 'Three round clouds, the 600 above the 900 and 1200: a green CL-05 print and two Designer Textile greens',
    ...composition(GREEN_TRIO),
  },
  // THE RUST STEPS — from a third picture (see RUST_STEPS): three squares
  // stacked down from the print to the Oat to the Rust 900.
  {
    key: 'cloud-rust-steps',
    label: 'Rust steps',
    hint: 'Three square clouds stepping down: a red CL-05 print, Colour Core Oat, then a Designer Textile Rust 900',
    ...composition(RUST_STEPS),
  },
  // THE GREEN HIVE — from a fourth picture (see GREEN_HIVE): five hexagons,
  // the 600 print high and the 900 fabric hung under its corner.
  {
    key: 'cloud-green-hive',
    label: 'Green hive',
    hint: 'Five hexagons, the 900 hung under the 600 print: green CL-04 prints and Designer Textile Green 5',
    ...composition(GREEN_HIVE),
  },
  // THE BLUE TRIANGLES — from a fifth picture (see BLUE_TRIANGLES): four
  // triangles, three turned half round, hung so their wires clear.
  {
    key: 'cloud-blue-triangles',
    label: 'Blue triangles',
    hint: 'Four triangles, one pointing down: blue CL-05 prints and Designer Textile Blue 6',
    ...composition(BLUE_TRIANGLES),
  },
  // THE RUST PINWHEEL, THE AMBER TRIO AND THE BLUE CASCADE — three more
  // pictures (see RUST_PINWHEEL, AMBER_TRIO, BLUE_CASCADE).
  {
    key: 'cloud-rust-pinwheel',
    label: 'Rust pinwheel',
    hint: 'Five triangles turned about a centre, one at 45 degrees: red CL-04 prints, Designer Textile Rust 4, Colour Core Coral Haze',
    ...composition(RUST_PINWHEEL),
  },
  {
    key: 'cloud-amber-trio',
    label: 'Amber trio',
    hint: 'Three hexagons, the yellow CL-05 print hung under Colour Core Coral Haze, with Colour Core Straw',
    ...composition(AMBER_TRIO),
  },
  {
    key: 'cloud-blue-cascade',
    label: 'Blue cascade',
    hint: 'Seven squares stepping down: blue CL-04 prints among Colour Core Mushroom and Smoke Blue',
    ...composition(BLUE_CASCADE),
  },
  // THE BLUE RINGS AND THE ROSE HEXAGONS — two more pictures (see BLUE_RINGS,
  // ROSE_HEXAGONS).
  {
    key: 'cloud-blue-rings',
    label: 'Blue rings',
    hint: 'Three circles, the Designer Textile Blue 6 hung under the 1200 blue CL-04 print, with a 900 print',
    ...composition(BLUE_RINGS),
  },
  {
    key: 'cloud-rose-hexagons',
    label: 'Rose hexagons',
    hint: 'Four hexagons: red CL-01 watercolour prints and Designer Textile Brown 4, one print hung under a Brown',
    ...composition(ROSE_HEXAGONS),
  },
  // THE BLUE ARROWS, THE TEAL SUNBURST AND THE MOSS CIRCLES — three more
  // pictures (see BLUE_ARROWS, TEAL_SUNBURST, MOSS_CIRCLES).
  {
    key: 'cloud-blue-arrows',
    label: 'Blue arrows',
    hint: 'Four triangles: blue CL-01 watercolour prints, each with a Colour Core Smoke Blue hung under it',
    ...composition(BLUE_ARROWS),
  },
  {
    key: 'cloud-teal-sunburst',
    label: 'Teal sunburst',
    hint: 'A blue CL-05 square print among three Designer Textile Blue 6 squares, one hung under it',
    ...composition(TEAL_SUNBURST),
  },
  {
    key: 'cloud-moss-circles',
    label: 'Moss circles',
    hint: 'A green CL-01 watercolour circle among three Designer Textile Green 5, one hung under it',
    ...composition(MOSS_CIRCLES),
  },

  // -------------------------------------------------------------------------
  // ceiling tiles
  //
  // A tiled ceiling is the whole ceiling, so four of the five COVER it: blocks
  // of up to TILE_FILL_MAX a side, laid edge to edge (tileFill). The fifth is
  // the one feature a printed range makes. 600 x 600 throughout — every range
  // is made in it — and every code is one the 600 folders publish.
  //
  // FIRST, SIX DESIGNED CEILINGS: "can u make some good aesthetic preset for
  // ceiling tiles". Chosen from flat mock-ups of the real faces on the default
  // 12 x 11 ceiling: frames, a rug, coffers, bands and rings, in palettes that
  // belong together — walnut, oak and ash; terracotta on oat; white on warm
  // grey; oak and sage; ash and teal; slate and pale blue. Each is drawn tile
  // by tile (tileDesign), so it keeps its shape on any ceiling, and mixes
  // ranges where it wants to (a rug of Ornate on Nest).
  // -------------------------------------------------------------------------
  tileComposition({
    key: 'tile-gallery',
    // "from ceiling tiles, remove gallery frame, teal bands and arabic rings":
    // hidden as the first five were, still defined (see PRESET_BARS_HIDDEN)
    offered: false,
    label: 'Gallery frame',
    hint: 'Pale ash framed in walnut, with an inner line of oak, on a 15 mm Shadow Line Grid',
    grid: 'silhouette', gridColour: 'white',
    faces: {
      ash: { ttype: 'wood-classic', wood: 'WD-NC-24' },
      walnut: { ttype: 'wood-classic', wood: 'WD-NC-35' },
      oak: { ttype: 'wood-classic', wood: 'WD-NC-21' },
    },
    // the walls' ring walnut, the third ring in oak, the rest ash
    pick: (c, r, N, M) => ({ 0: 'walnut', 2: 'oak' })[ringOf(c, r, N, M)] ?? 'ash',
  }),
  tileComposition({
    key: 'tile-ornate-rug',
    label: 'Ornate rug',
    hint: 'Terracotta Ornate laid like a rug in the middle, on speckled Nest Oat',
    grid: 24, gridColour: 'white',
    faces: {
      oat: { ttype: 'CT7', pattern: 'CT7-Oat' },
      ornate: { ttype: 'CT3', pattern: 'CT3-NC-02' },
    },
    pick: (c, r, N, M) => (ringOf(c, r, N, M) >= 2 ? 'ornate' : 'oat'),
  }),
  tileComposition({
    key: 'tile-sculpt-coffers',
    label: 'Sculpt coffers',
    hint: 'White Sculpt coffers framed in warm-grey Sculpt, on a 15 mm Shadow Line Grid',
    grid: 'silhouette', gridColour: 'white',
    faces: {
      white: { ttype: 'CT6', pattern: 'CT6-NC-04' },
      grey: { ttype: 'CT6', pattern: 'CT6-NC-01' },
    },
    pick: (c, r, N, M) => (ringOf(c, r, N, M) === 0 ? 'grey' : 'white'),
  }),
  tileComposition({
    key: 'tile-oak-sage',
    label: 'Oak & sage',
    hint: 'Oak veneer bordered in sage Nest Gleam, on a black 15 mm Exposed T Grid',
    grid: 15, gridColour: 'black',
    faces: {
      oak: { ttype: 'wood-classic', wood: 'WD-NC-21' },
      sage: { ttype: 'CT7', pattern: 'CT7-Gleam' },
    },
    pick: (c, r, N, M) => (ringOf(c, r, N, M) === 0 ? 'sage' : 'oak'),
  }),
  tileComposition({
    key: 'tile-teal-bands',
    offered: false,   // removed from the bar, see Gallery frame
    label: 'Teal bands',
    hint: 'Pale ash with bands of teal Nest Mirage across it, mirrored about the middle',
    grid: 15, gridColour: 'white',
    faces: {
      ash: { ttype: 'wood-classic', wood: 'WD-NC-24' },
      teal: { ttype: 'CT7', pattern: 'CT7-Mirage' },
    },
    // every fourth row from each wall in, the second first: mirrored about
    // the middle, so the bands sit evenly whatever the ceiling's depth
    pick: (c, r, N, M) => (Math.min(r, M - 1 - r) % 4 === 1 ? 'teal' : 'ash'),
  }),
  tileComposition({
    key: 'tile-arabic-rings',
    offered: false,   // removed from the bar, see Gallery frame
    label: 'Arabic rings',
    hint: 'Arabic medallions in slate and pale blue, ring within ring',
    grid: 24, gridColour: 'white',
    // Sculpt: the Arabic prints are Sculpt's (tiles.js, PATTERN_MERGED)
    faces: {
      slate: { ttype: 'CT6', pattern: 'CT2-NC-01' },
      pale: { ttype: 'CT6', pattern: 'CT2-NC-05' },
    },
    pick: (c, r, N, M) => (ringOf(c, r, N, M) % 2 ? 'pale' : 'slate'),
  }),
  {
    key: 'tile-wood',
    type: 'tiles',
    label: 'Wood ceiling',
    hint: 'Wood Classic oak, wall to wall, on a black 15 mm Exposed T Grid',
    product: (g) => tileBlock({
      grid: 15, gridColour: 'black', ttype: 'wood-classic', wood: 'WD-NC-37', ...tileFill('600x600', g),
    }),
    arrange: (params, g) => field(params, g, { gapMm: 0, marginMm: 0, cells: tileCells }),
  },
  {
    key: 'tile-chequer',
    type: 'tiles',
    label: 'Wood chequer',
    hint: 'Pale ash and walnut veneers in a chequer, wall to wall',
    product: (g) => tileBlock({
      grid: 24, gridColour: 'white', ttype: 'wood-classic', wood: 'WD-NC-24', ...tileFill('600x600', g),
    }),
    arrange: (params, g) => field(params, g, { gapMm: 0, marginMm: 0, cells: tileCells }),
    // Counted over the WHOLE ceiling, so blocks side by side carry the chequer
    // across their joins rather than each starting it again.
    vary: (params, cell, i, g) => ({
      ...params,
      tileOverrides: tileEdits(params, cell, g, ({ col, row }) => ((col + row) % 2 ? { wood: 'WD-NC-35' } : null)),
    }),
  },
  {
    key: 'tile-perforated',
    type: 'tiles',
    label: 'Perforated ceiling',
    hint: 'Perforated veneer for absorption, wall to wall, 15 mm Shadow Line Grid',
    product: (g) => tileBlock({
      grid: 'silhouette', gridColour: 'white', ttype: 'perforated', wood: 'WD-NC-21', perforation: 'PF-NC-07',
      ...tileFill('600x600', g),
    }),
    arrange: (params, g) => field(params, g, { gapMm: 0, marginMm: 0, cells: tileCells }),
  },
  {
    key: 'tile-floral',
    type: 'tiles',
    label: 'Aster feature',
    hint: 'Aster Pattern 2 in whole sets of four, a 4 x 4 island over the middle',
    product: () => tileBlock({
      grid: 15, gridColour: 'black', ttype: 'CT5', patternSet: 'CT5-NC-02', pattern: 'CT5-NC-02_1', cols: 4, rows: 4,
    }),
    arrange: (params, g) => centred(params, g, { cells: tileCells }),
  },
  {
    key: 'tile-heraboard',
    type: 'tiles',
    // CT7 is "Nest" now ("Change heraboard name to nest in ceiling tiles");
    // the key is the one it has always had, so a saved ceiling still finds it.
    label: 'Nest bands',
    hint: 'Nest Oat and Latte in alternating rows, wall to wall',
    product: (g) => tileBlock({
      grid: 24, gridColour: 'white', ttype: 'CT7', pattern: 'CT7-Oat', ...tileFill('600x600', g),
    }),
    arrange: (params, g) => field(params, g, { gapMm: 0, marginMm: 0, cells: tileCells }),
    vary: (params, cell, i, g) => ({
      ...params,
      tileOverrides: tileEdits(params, cell, g, ({ row }) => (row % 2 ? { pattern: 'CT7-Latte' } : null)),
    }),
  },

  // -------------------------------------------------------------------------
  // Fly — the ten FB3 shades it comes in, Fly 4 (1.1 x 1.17 m) and Fly 8
  // (1.1 x 2.37 m). No `rot`, as with clouds: the arrangements are measured on
  // the unturned footprint.
  // -------------------------------------------------------------------------
  {
    key: 'fly-field',
    type: 'fly',
    label: 'Fly field',
    hint: 'Fly 4s on a regular grid, one shade',
    product: () => ({ ...defaultFlyParams(), size: 4, colour: 'FB3_Blue_4', drop: 0.4 }),
    arrange: (params, g) => field(params, g, { gapMm: 600, marginMm: 400, cells: flyCells }),
  },
  {
    key: 'fly-flock',
    type: 'fly',
    label: 'Fly flock',
    hint: 'Fly 8s in staggered rows, rust and yellow by row',
    product: () => ({ ...defaultFlyParams(), size: 8, colour: 'FB3_Rust_4', drop: 0.45 }),
    arrange: (params, g) => field(params, g, { gapMm: 500, marginMm: 350, cells: flyCells, stagger: true }),
    vary(params, cell, i, g) {
      const { cj } = flyCells(params, g.pitch)
      const row = Math.round(cell[1] / (cj + cellsOfMm(500, g)))
      return { ...params, colour: ['FB3_Rust_4', 'FB3_Yellow_3'][row % 2] }
    },
  },
  {
    key: 'fly-row',
    type: 'fly',
    label: 'Fly row',
    hint: 'One line of Fly 4s down the middle',
    product: () => ({ ...defaultFlyParams(), size: 4, colour: 'FB3_Green_7', drop: 0.4 }),
    arrange: (params, g) => row(params, g, { gapMm: 300, marginMm: 400, cells: flyCells }),
  },
  {
    key: 'fly-cluster',
    type: 'fly',
    label: 'Centre cluster',
    hint: 'Five Fly 4s over the middle at stepped heights',
    product: () => ({ ...defaultFlyParams(), size: 4, colour: 'FB3_Grey_6', drop: 0.4 }),
    arrange: (params, g) => cluster(params, g, { gapMm: 300, cells: flyCells }),
    // The centre lowest and the four round it higher, as the cloud cluster is.
    vary: (params, cell, i) => ({ ...params, drop: i === 0 ? 0.4 : 0.6 }),
  },
  {
    key: 'fly-ring',
    type: 'fly',
    label: 'Perimeter ring',
    hint: 'Fly 4s round all four edges, centre left clear',
    product: () => ({ ...defaultFlyParams(), size: 4, colour: 'FB3_Neutral_11', drop: 0.4 }),
    arrange: (params, g) => ring(params, g, { gapMm: 400, marginMm: 300, cells: flyCells }),
  },
  // THE FLY DESIGNS — "no no, these need to be in the fly's layout presets
  // section at the bottom, all these four are of fly". The Flower and the 2
  // and 3 Formations are the helper FLY folder's, so their designs are cards
  // here, in the Fly's bar, not swatches in the Pebble's panel.
  //
  // ONE OF THE DESIGN, in the middle of the ceiling: "for layout presets that
  // we added recently, they should only have 1 of their models, not more than
  // that". They filled the ceiling with a field of it, as the Pebble field and
  // the Fly flock do — but a finished design is a piece on its own, not a
  // pattern to repeat. More can still be placed by hand, or by Duplicate.
  //
  // What they place is drawn by the Pebble's code — the models, their
  // textures, the turned prints and the cuts from a spot on a panel were all
  // built and checked there (lib/pebblePresets.js) — so `places` is the item's
  // type while `type` is the bar the card is in; everywhere the product is
  // named it says Fly (shownType, lib/pebblePresets.js).
  // Every design on a model of its own, in the order they were asked for —
  // the Fly's; Way Flow Full's is the Pebble's, and in its bar (designCard).
  ...PEBBLE_PRESETS.filter((d) => designProductOf(d.model) === 'fly').map(({ id }) => designCard(id, 'fly')),
  // The custom designs of SINGLE FLIES — the two the Fly's bar shows while
  // the rest are hidden. See SINGLE_FLY_DESIGNS above.
  ...SINGLE_FLY_DESIGNS.map(singleFlyDesign),

  // -------------------------------------------------------------------------
  // Pebble — one 2.2 x 1.1 m assembly of eight pebbles. In each of its three
  // series: Solid Coloured PET, the Fly's cloth, and two Statement Solution
  // collections mixed as the product shot is. No `rot`.
  // -------------------------------------------------------------------------
  {
    key: 'pebble-field',
    type: 'pebble',
    label: 'Pebble field',
    // (in the Fly's cloth: no PET on a Pebble since — "in pebble, no solid pet")
    hint: 'Pebbles on a regular grid in one Designer Textile shade',
    product: () => ({ ...defaultPebbleParams(), model: defaultPebbleModel(), family: 'designer-textiles', colour: 'FB3_Neutral_11', drop: 0.4 }),
    arrange: (params, g) => field(params, g, { gapMm: 600, marginMm: 400, cells: pebbleCells }),
  },
  {
    key: 'pebble-drift',
    type: 'pebble',
    label: 'Pebble drift',
    hint: 'Staggered rows at three heights, green and neutral by row',
    product: () => ({ ...defaultPebbleParams(), model: defaultPebbleModel(), family: 'designer-textiles', colour: 'FB3_Green_7', drop: 0.4 }),
    arrange: (params, g) => field(params, g, { gapMm: 500, marginMm: 350, cells: pebbleCells, stagger: true }),
    vary(params, cell, i, g) {
      const { cj } = pebbleCells(params, g.pitch)
      const r = Math.round(cell[1] / (cj + cellsOfMm(500, g)))
      return { ...params, colour: ['FB3_Green_7', 'FB3_Neutral_11'][r % 2], drop: [0.4, 0.55, 0.7][(r + i) % 3] }
    },
  },
  {
    key: 'pebble-cluster',
    type: 'pebble',
    label: 'Centre cluster',
    hint: 'Five Pebbles in the Fly\'s blue cloth over the middle, stepped',
    product: () => ({ ...defaultPebbleParams(), model: defaultPebbleModel(), family: 'designer-textiles', colour: 'FB3_Blue_4', drop: 0.4 }),
    arrange: (params, g) => cluster(params, g, { gapMm: 300, cells: pebbleCells }),
    vary: (params, cell, i) => ({ ...params, drop: i === 0 ? 0.4 : 0.6 }),
  },
  // THE PEBBLE'S DESIGNS: Way Flow Full · Sea Glass — "this model should be in
  // pebble". One, in the middle, as the Fly's are.
  ...PEBBLE_PRESETS.filter((d) => designProductOf(d.model) === 'pebble').map(({ id }) => designCard(id, 'pebble')),
]

export const getPreset = (key) => PRESETS.find((p) => p.key === key) ?? null

/** The type of item a preset places: its own, or `places` where its bar is another's (the Fly designs). */
export const placesOf = (p) => p?.places ?? p?.type ?? 'baffles'

/** The shipped presets that place this product — none for a product without. */
export const presetsFor = (type) => PRESETS.filter((p) => (p.type ?? 'baffles') === type)

// HIDDEN FOR NOW, NOT GONE: "remove all the presets currently in the fly",
// then "just hide them all for now, or save them somewhere in the local
// directory, statement solutions colors should not go". The Fly's bar — its
// five arrangements and its thirteen designs — shows none of them; every one
// is still here, defined as it was, so taking 'fly' out of this list brings
// them all back. A ceiling that already has one placed still opens and draws
// it (getPreset is untouched). The Statement Solution colours are not layout
// presets (lib/flyPresets.js) and stay. Saved layouts still show.
//
// Then "make 2 custom preset for now in fly": a hidden bar still shows its
// CUSTOM presets (`custom: true`) — the two single-fly designs.
//
// AND THE BAFFLES': "remove the current presets from baffles". Hidden the
// same way — VMT field, Blade field, Tapered wave, Flow run and Perimeter
// band are all still defined above, and a ceiling with one placed still
// opens. Baffles have no custom presets, so the bar shows saved layouts only.
//
// AND THE FLY'S AND THE PEBBLE'S, ALL OF THEM: "there will be no presets in
// fly and pebble". A hidden bar shows none of its shipped presets now, its
// custom ones (the Fly's three) included; every one is still defined, and a
// ceiling with one placed still opens. Saved layouts still show — they are
// the user's own. The Statement Solution presets are a finish, chosen in the
// Series field, and are not touched.
//
// AND THE TILES' FIRST FIVE: "just remove the last 5 presets", once the six
// designed ceilings were in front of them — Wood ceiling, Wood chequer,
// Perforated ceiling, Aster feature and Nest bands. Hidden the same way: still
// defined, so a ceiling with one placed still opens; the tiles' bar shows the
// six (`offered`, tileComposition) and saved layouts.
//
// AND THREE OF THE SIX: "from ceiling tiles, remove gallery frame, teal bands
// and arabic rings". Hidden the same way (`offered: false`); the bar shows
// Ornate rug, Sculpt coffers and Oak & sage.
export const PRESET_BARS_HIDDEN = Object.freeze(['fly', 'baffles', 'pebble', 'tiles'])

/**
 * The shipped presets the bar offers for this product: a hidden bar only those
 * marked `offered` (the baffles' three new ones — "add better baffle presets"),
 * else presetsFor.
 */
export const presetsShownFor = (type) => (PRESET_BARS_HIDDEN.includes(type)
  ? presetsFor(type).filter((p) => p.offered)
  : presetsFor(type))

/**
 * Build a preset's placements.
 *
 * `brushParams` is what is currently on the brush. When it carries an imported
 * model the preset arranges THAT, keeping its size, drop and materials, and
 * only the arrangement comes from the preset. Otherwise the preset's own
 * catalogue recipe is used.
 *
 * Returns [] for an unknown preset, or one that cannot fit this ceiling.
 */
export function buildPreset(key, room, g, brushParams = null) {
  const p = getPreset(key)
  if (!p) return []

  // A cloud preset never arranges the brush's model: a cloud IS its model, and
  // `model` is a baffle field that a cloud spec does not carry. Stated rather
  // than left to the truthiness of an absent key, so that a cloud spec growing
  // a `model` field one day does not silently change what these presets do.
  // A VMT carries a model only to be DRAWN — it is a catalogue product, and a
  // preset gives it the preset's own recipe like any other (borrowsModel).
  //
  // Only a BAFFLE preset arranges an imported model: a Fly, a Pebble and a tile
  // block carry a `model` too, but it is the product's own file, not a model
  // somebody chose to lay out instead.
  const isModel = p.type === 'baffles' && !!brushParams?.model && !borrowsModel(brushParams)
  const params = isModel ? { ...brushParams } : p.product(g)
  const cells = p.arrange(params, g, { isModel })

  return cells.map((cell, i) => ({
    // a model keeps its own materials, so per-placement variation is skipped
    params: !isModel && p.vary ? p.vary(params, cell, i, g) : params,
    cell,
    // a composition's own half turns (composition()), the Woven parquet's
    // quarter turns by its square; every other preset lays unturned
    rot: !isModel && p.turn ? p.turn(i, cell, g, params) : 0,
  }))
}
