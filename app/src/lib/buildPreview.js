// The live preview of the set being built — the sums behind it, kept pure so
// they can be checked without a renderer. See ui/BuildPreview.jsx and
// three/BuildPreviewView.jsx.

import { reconcile } from './store.js'
import { baffleRequired, baffleOffsets, BAFFLE_SHARED, modelMinDropMm } from './catalog.js'
import { getModelEntry } from './models.js'
import { sizesFor } from './clouds.js'
import { flySizesOffered } from './fly.js'
import { defaultPebbleModel } from './pebble.js'
import { tileRequired, DEFAULT_GRID_COLOUR } from './tiles.js'

/**
 * Where it is first seen from: STRAIGHT BELOW, looking up — the bottom view,
 * asked for as "the default view of the live preview modal will be the bottom
 * view". It was below and to one side.
 *
 * The view cube's own Bottom (cubeGoal in lib/views): nudged off the pole
 * toward +z by the same 0.02, since dead-on vertical is where the view and
 * the camera's up are parallel and the orbit has no turn left — so the card
 * and the main view's Bottom show a set the same way round.
 */
export const PREVIEW_DIR = (() => {
  const d = [0, -1, 0.02]
  const n = Math.hypot(...d)
  return d.map((v) => v / n)
})()

/**
 * EXCEPT BAFFLES, SEEN AT AN ANGLE FROM THE FRONT. Asked: "Baffle view should
 * not be from the bottom in product view, that needs to be front, because
 * this is print focused. or better make it normal angled view". A baffle's
 * print is on its faces, and straight below shows the fins' bottom edges.
 *
 * A fin's faces look along z (a run is spaced along it), so the view cube's
 * Front (+z) faces them. Turned 30° toward its Right and 20° below level, as
 * somebody in the room looks up at a run: the face square enough to read the
 * print, with the run's depth and the fin's profile there too.
 */
export const PREVIEW_ANGLE = { turn: 30, below: 20 }
export const PREVIEW_DIR_ANGLED = (() => {
  const t = (PREVIEW_ANGLE.turn * Math.PI) / 180
  const b = (PREVIEW_ANGLE.below * Math.PI) / 180
  return [Math.sin(t) * Math.cos(b), -Math.sin(b), Math.cos(t) * Math.cos(b)]
})()

/** Where a new set of a product is first seen from. */
export const previewDirFor = (type) => (type === 'baffles' ? PREVIEW_DIR_ANGLED : PREVIEW_DIR)

/**
 * Where the camera stands to show a set whose bounding sphere is `centre` and
 * `radius`, from direction `dir`.
 *
 * Fitted by the BOUNDING SPHERE, not the sides of a box: the set can be
 * dragged round to any angle, and from every one of them the sphere is the
 * same size, so no turn takes any of it out of the card. `fill` of the tighter
 * half-view.
 */
export function previewFrame({ centre, radius, dir = PREVIEW_DIR, fov, aspect, fill = 1 }) {
  const tanV = Math.tan((fov * Math.PI) / 360)
  const tanH = tanV * aspect
  const r = Math.max(0.05, radius)
  const dist = r / Math.sin(Math.atan(Math.min(tanV, tanH) * fill))
  const n = Math.hypot(...dir) || 1
  return {
    target: [...centre],
    pos: centre.map((v, i) => v + (dir[i] / n) * dist),
    distance: dist,
    near: Math.max(0.005, dist / 800),
    far: dist * 40,
  }
}

/**
 * The bounds as a key, to the millimetre: a set is framed again when this
 * changes — a longer run, a deeper drop, a model arriving — and not on every
 * frame it stays the same.
 */
export const boundsKey = (min, max) => [...min, ...max].map((v) => Math.round(v * 1000)).join(',')

// The card's view: this tall when there is room, never shorter than MIN —
// raised from 200 and 110 with "increase the size of that thing".
export const PREVIEW_VIEW_H = 300
export const PREVIEW_VIEW_MIN = 140

/**
 * How tall the card's view can be: what is left between its top and what
 * stands at the bottom of the canvas's left edge (`reserve`, from the bottom),
 * less its header — capped at PREVIEW_VIEW_H, and at least PREVIEW_VIEW_MIN.
 */
export function previewViewH({ canvasH, top, header, reserve }) {
  const room = canvasH - top - header - reserve
  return Math.max(PREVIEW_VIEW_MIN, Math.min(PREVIEW_VIEW_H, Math.floor(room)))
}

// ---------------------------------------------------------------------------
// drawn as soon as there is something to draw
// ---------------------------------------------------------------------------
//
// Asked for: "the preview should happen live, for example, as soon as you
// select a model, it appears without color if not selected any color, so it
// should appear live wherever possible". Decided with the user: an
// unanswered SIZE is drawn at a typical one until chosen, and changes with
// each answer; no colour yet is a plain light grey, and the card says so.
//
// So the card draws from previewSpec, not from a finished brush. It is null
// only where there is nothing to draw at all: a cloud with no shape yet, or a
// product whose models have not loaded.

/** What a set with no colour chosen yet is drawn in: a plain, light grey. */
export const PREVIEW_GREY = '#cdd0d4'

/**
 * The meshes that wear a set's finish, by product — the tags the builders put
 * on them, and the DXF export reads (PART_TAG in lib/dxf). Only these turn
 * grey: rods, rails, grids and fixings keep their own look, and a Pebble's
 * edge band and a cloud's edges stay soft white (`pebbleEdge`, `cloudEdge`).
 */
export const FACE_TAGS = { tiles: 'tileFace', baffles: 'finBlade', clouds: 'cloudPanel', fly: 'flyWing', pebble: 'pebblePanel' }

/** A size field each product is asked, drawn at a typical size until answered. */
const SIZE_KEYS = {
  baffles: ['shape', 'thickness', 'length', 'width', 'spacing'],
  clouds: ['size'],
  fly: ['size'],
  pebble: [],
  tiles: ['size', 'grid', 'thickness'],
}
/** A tile's face: its range, and whatever that range is faced in. */
const TILE_FACE = ['ttype', 'textile', 'pattern', 'wood', 'perforation']

/** A cloud's typical size: 1200 where its shape comes in it, else its middle one. */
export function typicalCloudSize(shape) {
  const sizes = sizesFor(shape)
  if (!sizes.length) return null
  return sizes.includes(1200) ? 1200 : sizes[Math.floor(sizes.length / 2)]
}

/**
 * What the preview draws for the brush as it stands: `{ params, grey, typical }`
 * — params to build from, every unanswered size filled with a typical one;
 * `grey` when no colour (or face) is chosen yet; `typical` when a size is
 * still a typical one. Null when there is nothing to draw yet.
 */
export function previewSpec(brush) {
  const type = brush?.type
  const p = brush?.params ?? {}
  // Asked of THIS spec: a tile range asks for its own face, a baffle type with
  // no shapes for none.
  const asked = (keys, required) => keys.filter((k) => required.includes(k))
  const open = (keys) => keys.some((k) => p[k] == null)

  if (type === 'baffles') {
    // Nothing until a type: the brush opens without one ("we want the user to
    // be able to select it himself"), as a cloud waits for its shape.
    if (!p.btype) return null
    // The type's first answer to each — what reconcile fills an empty brush
    // with — is its typical one.
    const required = baffleRequired(p).map(([k]) => k)
    return {
      params: { ...reconcile(p), rot: p.rot ?? 0 },
      grey: p.family == null || p.colour == null,
      typical: open(asked(SIZE_KEYS.baffles, required)),
    }
  }
  if (type === 'clouds') {
    if (!p.shape) return null
    const size = p.size ?? typicalCloudSize(p.shape)
    if (size == null) return null
    return { params: { ...p, size }, grey: p.colour == null, typical: p.size == null }
  }
  if (type === 'fly') {
    // the smallest size OFFERED: the single fly is hidden for now
    const size = p.size ?? flySizesOffered()[0] ?? null
    if (size == null) return null
    return { params: { ...p, size }, grey: p.colour == null, typical: p.size == null }
  }
  if (type === 'pebble') {
    const model = p.model ?? defaultPebbleModel()
    if (model == null) return null
    return { params: { ...p, model }, grey: p.colour == null, typical: false }
  }
  if (type === 'tiles') {
    // The block resolves its own model from a size and a grid not yet chosen
    // (tileModelFor); the grid is drawn in its usual colour until one is.
    const required = tileRequired(p).map(([k]) => k)
    return {
      params: { ...p, cols: p.cols ?? 1, rows: p.rows ?? 1, gridColour: p.gridColour ?? DEFAULT_GRID_COLOUR },
      grey: p.ttype == null || open(asked(TILE_FACE, required)),
      typical: open(asked(SIZE_KEYS.tiles, required)),
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// THE SUSPENSION, AS A RULER
// ---------------------------------------------------------------------------
//
// Asked for: "the suspension will be represented visually, like a visual
// ruler will be there in the product view in both of the extreme fins (one
// only if there is only 1 fin ofcourse)". Then "keep the ruler on just one
// fin? and improve its ui a lil".
//
// So: ONE ruler, beside the FRONT fin — the last of the run, the one nearest
// the view a baffle is first seen from (front and to the right,
// PREVIEW_DIR_ANGLED). Then "rotate this arrow 90 degrees on the horizontal
// plane, like it would be on the other side of the baffle": it stood off the
// fin's right-hand END, its lines running along the fin; turned a quarter, it
// stands in front of the fin's FACE, its lines running out from the face
// toward the eye — nothing in front of it. And "keep the ruler slightly
// outside of the baffle": just past that end, clear of the fin, not over
// it. It runs from the ceiling
// (y 0) down to the top of the fin, which is what Suspension height measures
// ("Measured to the top of the fin"): a dimension line, an arrowhead at each
// end against a line out to the fin, a light tick every 100 mm and a longer
// one every 500, and the figure beside it.

export const RULER_TICK_MM = 100
export const RULER_MAJOR_MM = 500

/** The least a run may hang, in mm — as the Suspension height field floors it (dropRangeMm). */
export function baffleMinDropMm(p) {
  const entry = p?.model ? getModelEntry(p.model) : null
  return Math.max(Math.round(BAFFLE_SHARED.drop.min * 1000), modelMinDropMm(entry, p?.sizeMm))
}

/**
 * The ruler for a run, in the product view's metres: `{ fin, x, z, mm, bottom,
 * ticks, reach, tick, major, arrow }`.
 *
 * `xMax`: the run's right-hand end, and `zMax` its front face (the front fin's),
 * as drawn — measured off the set. `fin`: the front fin, the run's last; `x`,
 * `z`: where the ruler stands, just past that end and out in front of that
 * face; `out`: the way its lines run, out from the face ([x, z]);
 * `mm`: the suspension height it
 * shows — that fin's own if it has one, floored as the field floors it;
 * `bottom`: the fin's top, in metres below the ceiling; `ticks`: the marks
 * between, `{ mm, major }`. `reach`, `tick`, `major` and `arrow`: how far the
 * end lines, the ticks and the arrowheads go — sized to the set, so the ruler
 * reads the same on a short run and a long one.
 */
export function suspensionRuler(params, { xMin = -0.5, xMax = 0.5, zMax, minMm = baffleMinDropMm(params) } = {}) {
  const offsets = baffleOffsets(params)
  const fin = offsets.length - 1
  const face = zMax ?? offsets[fin]
  const mm = Math.max(Math.round((params.finOverrides?.[fin]?.drop ?? params.drop ?? 0) * 1000), minMm)
  // one size for the marks, from the set's own size, within sensible bounds
  const ref = Math.max(xMax - xMin, offsets[fin] - offsets[0], mm / 1000)
  const unit = Math.min(0.06, Math.max(0.015, ref * 0.025))
  const ticks = []
  for (let t = RULER_TICK_MM; t < mm; t += RULER_TICK_MM) ticks.push({ mm: t, major: t % RULER_MAJOR_MM === 0 })
  return {
    fin, mm, ticks,
    x: xMax + unit * 1.5,
    z: face + unit * 3,
    out: [0, 1],
    bottom: -mm / 1000,
    reach: unit * 3,
    tick: unit * 0.8,
    major: unit * 1.6,
    arrow: unit * 0.9,
  }
}

/**
 * The ruler as line segments, flat [x, y, z, ...] pairs, in two weights:
 * `lines` — the dimension line, an arrowhead at each end, and a line from the
 * fin's face out past the ruler at the ceiling and at the fin's top; `ticks` —
 * the marks, standing out away from the fin. All of it in the upright plane
 * the ruler's `out` lies in. An arrowhead never takes more than a third of a
 * short ruler.
 */
export function rulerSegments(r) {
  const { x, z, bottom, reach, tick, major } = r
  const [ox, oz] = r.out ?? [1, 0]
  // a point `d` along `out` from the ruler, at height y
  const at = (d, y) => [x + ox * d, y, z + oz * d]
  const a = Math.min(r.arrow, Math.abs(bottom) / 3)
  const w = a * 0.55
  const lines = [
    // out from the fin's face, at the ceiling and at the fin's top
    ...at(-reach, 0), ...at(reach * 0.45, 0),
    ...at(-reach, bottom), ...at(reach * 0.45, bottom),
    // the dimension line
    ...at(0, 0), ...at(0, bottom),
    // its arrowheads, against those two lines
    ...at(-w, -a), ...at(0, 0), ...at(w, -a), ...at(0, 0),
    ...at(-w, bottom + a), ...at(0, bottom), ...at(w, bottom + a), ...at(0, bottom),
  ]
  const ticks = []
  for (const t of r.ticks) {
    const y = -t.mm / 1000
    ticks.push(...at(0, y), ...at(t.major ? major : tick, y))
  }
  return { lines, ticks }
}
