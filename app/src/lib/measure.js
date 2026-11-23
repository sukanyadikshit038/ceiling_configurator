// Clear distances between placed sets, for the dimensions the scene draws.
//
// EDGE TO EDGE, never centre to centre. A centre-to-centre figure is not a
// distance anyone sets out from: it changes when a set grows a fin, and it is
// not what you measure on site with a tape. What is wanted is the clear gap —
// the air between one set and the next.
//
// Measured off each set's TRUE extent, not its grid footprint. The footprint
// rounds up to whole cells, so two sets that touch on the grid can still have
// a few millimetres of reserved space between them, and a dimension that read
// off the grid would report that gap rather than the real one.
//
// Pure geometry: no three.js, no React, so the numbers can be asserted without
// a renderer.

import { baffleExtent } from './catalog.js'
import { tileBlockExtent } from './tiles.js'
import { cloudExtent } from './clouds.js'
import { flyExtent } from './fly.js'
import { pebbleExtent } from './pebble.js'
import { footprint, footprintCentre } from './grid.js'

/** How far a neighbour may be before it stops being worth dimensioning. */
export const MEASURE_RANGE_M = 3

/**
 * The products Measure is offered for: EVERY ONE.
 *
 * It was baffles only — "remove measure button everywhere other than when on
 * baffles" — and then: "we have to put distance thing between models for
 * every product type not just baffles". So the button is in the top bar
 * whatever the Product, and the dimensions are drawn for whichever set is
 * selected.
 *
 * Baffles only was also the honest limit of planRect, which knew a baffle's
 * and a tile block's true size and nothing else's. It knows every product's
 * now (MEASURED_KINDS below). Still a list rather than "always": a product
 * added later is measured when it is taught its size, not before.
 */
export const MEASURE_PRODUCTS = ['baffles', 'tiles', 'clouds', 'fly', 'pebble']

/** Is Measure offered while this product is in the sidebar? */
export const measuresOn = (type) => MEASURE_PRODUCTS.includes(type)

/**
 * A set's footprint in the plan, in metres: centre, and the size it really is.
 *
 * Rotation swaps the axes — a run turned 90 degrees is as wide as it was long —
 * so this is where "length" and "width" become "x" and "z" and stop being
 * product terms.
 */
export function planRect(item, g) {
  const [cx, , cz] = footprintCentre(footprint(item, g), g)
  const e = trueExtent(item)
  // Turned, the box round the turned extent — the same arithmetic footprint()
  // does, at every angle, so a cloud on the diagonal is measured from the box
  // it occupies. At 0 and 90 it is the plain swap it always was.
  const t = ((item.rot ?? 0) * Math.PI) / 180
  const c = Math.abs(Math.cos(t)) < 1e-9 ? 0 : Math.abs(Math.cos(t))
  const n = Math.abs(Math.sin(t)) < 1e-9 ? 0 : Math.abs(Math.sin(t))
  return {
    id: item.id,
    cx,
    cz,
    w: e.length * c + e.width * n,
    d: e.length * n + e.width * c,
  }
}

/**
 * A set's real size SQUARE ON, as its product's own code measures it, in
 * metres: { length (x), width (z) }. Turning is planRect's.
 *
 * The Fly's and the Pebble's extents turn themselves by params.rot; asked
 * unturned here, because planRect turns by the item's rot and doing both
 * turned them twice (see pebbleCells, the same mistake).
 */
function trueExtent(item) {
  const p = item.params ?? {}
  switch (item.type) {
    case 'tiles': return tileBlockExtent(p)
    case 'clouds': return cloudExtent(p)
    case 'fly': return flyExtent({ ...p, rot: 0 })
    case 'pebble': return pebbleExtent({ ...p, rot: 0 })
    default: return baffleExtent(p)
  }
}

/**
 * What measures against what. Everything that HANGS — baffles, clouds, Flies,
 * Pebbles — against every other thing that hangs, whatever its product: the
 * gap between a cloud and the baffle run beside it is the gap that matters.
 * A tile block against tile blocks only: it is part of the ceiling's own
 * plane, and a run of figures from a hanging set to it answers a question
 * nobody asked.
 *
 * A whitelist, as it has always been: a product not in it is not measured,
 * rather than measured as a baffle it is not.
 */
export const MEASURED_KINDS = { baffles: 'hanging', clouds: 'hanging', fly: 'hanging', pebble: 'hanging', tiles: 'tiles' }

const sign = (v) => (v < 0 ? -1 : 1)

/**
 * The clear gap between two plan rectangles, and where to draw it.
 *
 * Three cases, and they are genuinely different measurements rather than three
 * ways of writing one:
 *
 *   'x'  they overlap along z, so they face each other across a gap in x. The
 *        dimension runs square between the facing edges — a tape measurement.
 *   'z'  the same the other way round.
 *   'diagonal'  they overlap on neither axis, so the nearest points are two
 *        CORNERS. It is a real distance and the shortest one between them, but
 *        it is not square to anything and nobody sets out from it, so it is
 *        labelled as what it is.
 *
 * Returns null when the two overlap in plan, which the placement rules already
 * prevent — a gap of zero between overlapping sets would be a lie either way.
 */
export function gapBetween(a, b) {
  const dx = Math.abs(a.cx - b.cx) - (a.w + b.w) / 2
  const dz = Math.abs(a.cz - b.cz) - (a.d + b.d) / 2
  if (dx < 0 && dz < 0) return null

  const sx = sign(b.cx - a.cx)
  const sz = sign(b.cz - a.cz)

  if (dz < 0) {
    // facing across x; the line sits in the middle of the z they share
    const lo = Math.max(a.cz - a.d / 2, b.cz - b.d / 2)
    const hi = Math.min(a.cz + a.d / 2, b.cz + b.d / 2)
    const z = (lo + hi) / 2
    return {
      m: dx,
      kind: 'x',
      from: [a.cx + sx * (a.w / 2), z],
      to: [b.cx - sx * (b.w / 2), z],
    }
  }
  if (dx < 0) {
    const lo = Math.max(a.cx - a.w / 2, b.cx - b.w / 2)
    const hi = Math.min(a.cx + a.w / 2, b.cx + b.w / 2)
    const x = (lo + hi) / 2
    return {
      m: dz,
      kind: 'z',
      from: [x, a.cz + sz * (a.d / 2)],
      to: [x, b.cz - sz * (b.d / 2)],
    }
  }
  return {
    m: Math.hypot(dx, dz),
    kind: 'diagonal',
    from: [a.cx + sx * (a.w / 2), a.cz + sz * (a.d / 2)],
    to: [b.cx - sx * (b.w / 2), b.cz - sz * (b.d / 2)],
  }
}

/**
 * Every set within range of the selected one, with the gap to each.
 *
 * Within its kind (MEASURED_KINDS): a hanging set to every hanging set,
 * whatever the product; a tile block to tile blocks. Nearest first, so a
 * crowded ceiling reads in the order the eye wants.
 *
 * It was baffle to baffle, stated as "is a baffle" rather than "is not a tile":
 * written the other way it was right until clouds existed, and then it
 * silently sent them to `baffleExtent`, which reads baffle fields a cloud's
 * params do not have. Still a whitelist, for the same reason.
 */
export function neighbourGaps(item, items, g, range = MEASURE_RANGE_M) {
  const kind = MEASURED_KINDS[item?.type]
  if (!kind) return []
  const me = planRect(item, g)
  const out = []
  for (const other of items) {
    if (other.id === item.id || MEASURED_KINDS[other.type] !== kind) continue
    const gap = gapBetween(me, planRect(other, g))
    if (!gap || gap.m > range) continue
    out.push({ ...gap, id: other.id, mm: Math.round(gap.m * 1000) })
  }
  return out.sort((p, q) => p.m - q.m)
}
