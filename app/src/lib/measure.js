// What Measure measures: the box round what is selected.
//
// "we are gonna remove the current measure functionality and the new one will
// be like, we will select single or multiple models and then click on measure
// and it will construct a kind of box around it with dotted line and that box
// will have length and breadth". It was the clear gaps from the selected set
// to its neighbours within 3 m; that went, whole.
//
// Measured off each set's TRUE extent, not its grid footprint (planRect): the
// footprint rounds up to whole cells and would add reserved space to the size.
// The box is square to the ceiling — x and z — whatever the sets inside it are
// turned to.
//
// Pure geometry: no three.js, no React, so the numbers can be asserted without
// a renderer.

import { baffleExtent } from './catalog.js'
import { tileBlockExtent } from './tiles.js'
import { cloudExtent } from './clouds.js'
import { flyExtent } from './fly.js'
import { pebbleExtent } from './pebble.js'
import { footprint, footprintCentre } from './grid.js'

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
 * The box round the sets `ids` names, in the plan, in metres: its edges, and
 * its two sides in millimetres — `length` the longer, `breadth` the shorter
 * ("that box will have length and breadth"), each with the axis it lies along.
 * Null when none of them is on the ceiling.
 */
export function selectionBox(items, ids, g) {
  const want = new Set(ids ?? [])
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (const it of items ?? []) {
    if (!want.has(it.id)) continue
    const r = planRect(it, g)
    minX = Math.min(minX, r.cx - r.w / 2); maxX = Math.max(maxX, r.cx + r.w / 2)
    minZ = Math.min(minZ, r.cz - r.d / 2); maxZ = Math.max(maxZ, r.cz + r.d / 2)
  }
  if (!Number.isFinite(minX)) return null
  const x = Math.round((maxX - minX) * 1000)
  const z = Math.round((maxZ - minZ) * 1000)
  // the longer side is the length; square, the length lies along x
  const length = z > x ? { mm: z, axis: 'z' } : { mm: x, axis: 'x' }
  const breadth = z > x ? { mm: x, axis: 'x' } : { mm: z, axis: 'z' }
  return { minX, maxX, minZ, maxZ, x, z, length, breadth }
}
