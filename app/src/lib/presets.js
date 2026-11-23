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
import { defaultCloudParams, cloudCells } from './clouds.js'
import { TILE_SIZES, TILE_FIELD, emptyTileParams, reconcileTile, tileCells } from './tiles.js'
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
 * TILE_FIELD.max a side and all the same size, so a field of them with no gap
 * is one unbroken tiled ceiling. The default room's 7.5 x 7 m takes one block
 * of 12 x 11.
 */
function tileFill(size, g, marginMm = 0) {
  const mod = TILE_SIZES[size].module
  const fit = (cells, modMm) => Math.max(1, Math.floor(((cells - 2 * cellsOfMm(marginMm, g)) * g.pitch * 1000) / modMm))
  const split = (n) => Math.floor(n / Math.ceil(n / TILE_FIELD.max))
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
 * Every preset names the PRODUCT it places.
 *
 * It used to be baffles or nothing — applyPreset built defaultBaffleParams()
 * and stamped `type: 'baffles'` on the result whatever was asked for, which is
 * why clouds could not have presets at all rather than merely not having any.
 */
export const PRESETS = [
  {
    key: 'vmt-field',
    type: 'baffles',
    label: 'VMT field',
    hint: 'Wood Classic runs across the ceiling',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'vmt', thickness: 25, width: 150,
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
    hint: 'Solid PET blades, alternating two colours',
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
    hint: 'One mirrored tapered run — a sawtooth ceiling line',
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
    key: 'ombre-run',
    type: 'baffles',
    label: 'Ombre run',
    hint: 'Signature Ombre VMT, alternate mirrored so the gradient reverses',
    product(g) {
      const base = {
        ...defaultBaffleParams(),
        btype: 'vmt', thickness: 50, width: 200,
        length: longestLength('vmt', g, 300),
        family: 'signature-ombre', colour: 'BL-02',
        spacing: 150, mirror: 'alternate', drop: 0.45,
      }
      return { ...base, count: fitCount(base, g, 600) }
    },
    arrange: (params, g, { isModel }) =>
      (isModel ? row(params, g, { gapMm: 600, marginMm: 300 }) : centred(params, g)),
  },
  {
    key: 'perimeter',
    type: 'baffles',
    label: 'Perimeter band',
    hint: 'Runs around the edge, centre left clear for services',
    product(g) {
      return {
        ...defaultBaffleParams(),
        btype: 'vmt', thickness: 25, width: 150,
        length: longestLength('vmt', g, 300),
        family: 'wood-classic', colour: 'WD-NC-15',
        spacing: 100, drop: 0.35, count: 6,
      }
    },
    arrange: (params, g) => perimeter(params, g, { gapMm: 300, marginMm: 300 }),
  },

  // -------------------------------------------------------------------------
  // clouds
  //
  // Each one wears a DIFFERENT Cloud Series design, so the five buttons show
  // the range as well as the arrangement. All five use printed artwork rather
  // than Designer Textiles: a series code like CL-01_Blue is one of sixteen
  // that this repo builds and can be written down with confidence, where a
  // fabric key comes off a CDN manifest and a stale one would reconcile to null
  // and quietly refuse to place.
  //
  // No preset sets `rot`. A cloud turns in 45 degree steps and a turned panel's
  // plan footprint is not the one cloudCells reports, so a rotated layout would
  // be checked for overlaps against the wrong boxes. Turning is a per-panel
  // decision, made after placing, where the result can be seen.
  // -------------------------------------------------------------------------
  {
    key: 'cloud-hex-field',
    type: 'clouds',
    label: 'Hexagon field',
    hint: 'Hexagon 1200s on a regular grid, one printed design',
    product: () => ({
      ...defaultCloudParams(),
      shape: 'hexagon', size: 1200,
      family: 'cloud-series', colour: 'CL-01_Blue', drop: 0.5,
    }),
    arrange: (params, g) =>
      field(params, g, { gapMm: CLOUD_GAP_MM, marginMm: 400, cells: cloudCells }),
  },
  {
    key: 'cloud-circle-drift',
    type: 'clouds',
    label: 'Circle drift',
    hint: 'Circle 900s in staggered rows at three heights',
    product: () => ({
      ...defaultCloudParams(),
      shape: 'circle', size: 900,
      family: 'cloud-series', colour: 'CL-03_Green', drop: 0.4,
    }),
    arrange: (params, g) =>
      field(params, g, { gapMm: CLOUD_GAP_MM, marginMm: 350, cells: cloudCells, stagger: true }),
    // Height, not colour. The row is taken from the CELL rather than from the
    // index, so the pattern is a property of where a panel is and not of how
    // many happened to fit in the row before it -- which is what made the
    // blade field read as one colour when the count came out even.
    vary(params, cell, i, g) {
      const { cj } = cloudCells(params, g.pitch)
      const row = Math.round(cell[1] / (cj + cellsOfMm(CLOUD_GAP_MM, g)))
      const drops = [0.40, 0.55, 0.70]
      return { ...params, drop: drops[(row + i) % drops.length] }
    },
  },
  {
    key: 'cloud-chequer',
    type: 'clouds',
    label: 'Chequer',
    hint: 'Square 1200s alternating two printed colours',
    product: () => ({
      ...defaultCloudParams(),
      shape: 'square', size: 1200,
      family: 'cloud-series', colour: 'CL-04_Blue', drop: 0.5,
    }),
    arrange: (params, g) =>
      field(params, g, { gapMm: 250, marginMm: 300, cells: cloudCells }),
    // A true chequer needs BOTH axes. Alternating on the flat index alone
    // gives STRIPES whenever a row holds an even number of panels, because the
    // parity is back where it started by the time the next row begins.
    vary(params, cell, i, g) {
      const { ci, cj } = cloudCells(params, g.pitch)
      const gap = cellsOfMm(250, g)
      const col = Math.round(cell[0] / (ci + gap))
      const row = Math.round(cell[1] / (cj + gap))
      const colours = ['CL-04_Blue', 'CL-04_Yellow']
      return { ...params, colour: colours[Math.abs(col + row) % colours.length] }
    },
  },
  {
    key: 'cloud-cluster',
    type: 'clouds',
    label: 'Centre cluster',
    hint: 'Five hexagons over the middle at stepped heights',
    product: () => ({
      ...defaultCloudParams(),
      shape: 'hexagon', size: 1200,
      family: 'cloud-series', colour: 'CL-05_Red', drop: 0.45,
    }),
    arrange: (params, g) => cluster(params, g, { gapMm: 250, cells: cloudCells }),
    // The centre hangs lowest and the four around it step up, so the group
    // reads as one object with a shape rather than five panels at one height.
    vary: (params, cell, i) => ({ ...params, drop: [0.45, 0.62, 0.62, 0.62, 0.62][i] ?? 0.62 }),
  },
  {
    key: 'cloud-ring',
    type: 'clouds',
    label: 'Perimeter ring',
    hint: 'Circle 900s around all four edges, centre left clear',
    product: () => ({
      ...defaultCloudParams(),
      shape: 'circle', size: 900,
      family: 'cloud-series', colour: 'CL-01_Yellow', drop: 0.45,
    }),
    arrange: (params, g) =>
      ring(params, g, { gapMm: CLOUD_GAP_MM, marginMm: 300, cells: cloudCells }),
  },

  // -------------------------------------------------------------------------
  // ceiling tiles
  //
  // A tiled ceiling is the whole ceiling, so four of the five COVER it: blocks
  // of up to TILE_FIELD.max a side, laid edge to edge (tileFill). The fifth is
  // the one feature a printed range makes. 600 x 600 throughout — every range
  // is made in it — and every code is one the 600 folders publish.
  // -------------------------------------------------------------------------
  {
    key: 'tile-wood',
    type: 'tiles',
    label: 'Wood ceiling',
    hint: 'Wood Classic oak, wall to wall, on a black Tegular 15 grid',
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
    hint: 'Perforated veneer for absorption, wall to wall, Silhouette grid',
    product: (g) => tileBlock({
      grid: 'silhouette', gridColour: 'black', ttype: 'perforated', wood: 'WD-NC-21', perforation: 'PF-NC-07',
      ...tileFill('600x600', g),
    }),
    arrange: (params, g) => field(params, g, { gapMm: 0, marginMm: 0, cells: tileCells }),
  },
  {
    key: 'tile-floral',
    type: 'tiles',
    label: 'Floral feature',
    hint: 'Floral Pattern 2 in whole sets of four, a 4 x 4 island over the middle',
    product: () => tileBlock({
      grid: 15, gridColour: 'black', ttype: 'CT5', patternSet: 'CT5-NC-02', pattern: 'CT5-NC-02_1', cols: 4, rows: 4,
    }),
    arrange: (params, g) => centred(params, g, { cells: tileCells }),
  },
  {
    key: 'tile-heraboard',
    type: 'tiles',
    label: 'HeraBoard bands',
    hint: 'HeraBoard Oat and Latte in alternating rows, wall to wall',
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

  // -------------------------------------------------------------------------
  // Pebble — one 2.2 x 1.1 m assembly of eight pebbles. In each of its three
  // series: Solid Coloured PET, the Fly's cloth, and two Statement Solution
  // collections mixed as the product shot is. No `rot`.
  // -------------------------------------------------------------------------
  {
    key: 'pebble-field',
    type: 'pebble',
    label: 'Pebble field',
    hint: 'Pebbles on a regular grid in one PET colour',
    product: () => ({ ...defaultPebbleParams(), model: defaultPebbleModel(), family: 'pet-solid', colour: 'Dune', drop: 0.4 }),
    arrange: (params, g) => field(params, g, { gapMm: 600, marginMm: 400, cells: pebbleCells }),
  },
  {
    key: 'pebble-drift',
    type: 'pebble',
    label: 'Pebble drift',
    hint: 'Staggered rows at three heights, teal and sand by row',
    product: () => ({ ...defaultPebbleParams(), model: defaultPebbleModel(), family: 'pet-solid', colour: 'Teal', drop: 0.4 }),
    arrange: (params, g) => field(params, g, { gapMm: 500, marginMm: 350, cells: pebbleCells, stagger: true }),
    vary(params, cell, i, g) {
      const { cj } = pebbleCells(params, g.pitch)
      const r = Math.round(cell[1] / (cj + cellsOfMm(500, g)))
      return { ...params, colour: ['Teal', 'Sand'][r % 2], drop: [0.4, 0.55, 0.7][(r + i) % 3] }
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
    rot: 0,
  }))
}
