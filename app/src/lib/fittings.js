// EACH PIECE'S FITTING — the round plate a pebble or wing is fixed by, and the
// little stack above it (stud, nuts, collar) up to the rail.
//
// Asked for: "have the hardware move with it? the round thing" — a piece
// turned with the handles (three/TurnHandles) tipped away from its own plate,
// which stayed flat in the air. So the fitting is found here, once per model,
// and turns with its piece; and the piece now turns about the TOP of the
// fitting, where it meets the rail — the joint — so the stack stays on the
// rail and the piece swings under it, as a real one would. A piece with no
// fitting found turns about its own top, as before.
//
// Every model has the same shape of fitting: a 125 mm plate on the piece, a
// 50 mm one, then parts 25 mm across or less up to the rail, all about one
// vertical line. So:
//
//   - only SMALL parts can be a fitting — at most FITTING_MAX_M across in
//     plan and in height. The rails, a ring rail and the cross pieces are far
//     bigger, so a stack can never be followed along a rail to the next one;
//   - it STARTS at the small parts on the piece: in its outline in plan, and
//     level with it;
//   - it GROWS through small parts touching it, no further than
//     FITTING_REACH_M from the plate's middle in plan — the rods and rail
//     clamps between pieces are further off than that (110 mm and more).
//
// Parts are marked `userData.fittingOf = index`; each outline gets `hang`,
// the joint, [x, y, z] in the model's frame. Measured on the loaders' meshes,
// whose geometry is already in the model's frame (identity transforms).

import * as THREE from 'three'
import { insideConvex } from './hull.js'

/** The largest a fitting part is, in plan or in height: the 125 mm plate, with room. */
export const FITTING_MAX_M = 0.15
/** How far from the plate's middle a part of its stack can be, in plan. */
export const FITTING_REACH_M = 0.06
/** How close two parts have to be to count as touching. */
const TOUCH_M = 0.002

/**
 * Find each piece's fitting among `hardware` (the meshes that are not
 * pieces). `pieces` are the piece meshes, each with `userData[indexKey]`;
 * `outlines` the pieces' outlines (index, ring, y). Marks the fitting parts
 * and sets each outline's `hang`. Returns the outlines.
 */
export function markFittings(hardware, pieces, outlines, indexKey) {
  const boxOf = (m) => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); return m.geometry.boundingBox }
  const small = hardware.filter((m) => {
    const s = boxOf(m).getSize(new THREE.Vector3())
    return Math.max(s.x, s.z) <= FITTING_MAX_M && s.y <= FITTING_MAX_M
  })
  const mid = (b) => [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]
  const taken = new Set()
  for (const o of outlines ?? []) {
    const own = pieces.filter((m) => m.userData?.[indexKey] === o.index)
    if (!own.length || !o.ring?.length) continue
    const level = new THREE.Box3()
    for (const m of own) level.union(boxOf(m))
    // On the piece: in its outline, level with it.
    const seeds = small.filter((m) => {
      if (taken.has(m)) return false
      const b = boxOf(m)
      const [x, z] = mid(b)
      return insideConvex(o.ring, x, z) && b.max.y >= level.min.y - TOUCH_M && b.min.y <= level.max.y + TOUCH_M
    })
    if (!seeds.length) continue
    // The plate: the widest of them. The stack stands on its middle.
    const plate = seeds.reduce((a, b) => {
      const sa = boxOf(a).getSize(new THREE.Vector3())
      const sb = boxOf(b).getSize(new THREE.Vector3())
      return sb.x * sb.z > sa.x * sa.z ? b : a
    })
    const [ax, az] = mid(boxOf(plate))
    const near = (m) => { const [x, z] = mid(boxOf(m)); return Math.hypot(x - ax, z - az) <= FITTING_REACH_M }
    const stack = new Set(seeds.filter(near))
    // Up through what touches it.
    for (let grew = true; grew;) {
      grew = false
      for (const m of small) {
        if (stack.has(m) || taken.has(m) || !near(m)) continue
        const b = boxOf(m).clone().expandByScalar(TOUCH_M)
        for (const s of stack) {
          if (b.intersectsBox(boxOf(s))) { stack.add(m); grew = true; break }
        }
      }
    }
    let top = -Infinity
    for (const m of stack) { taken.add(m); m.userData.fittingOf = o.index; top = Math.max(top, boxOf(m).max.y) }
    o.hang = [ax, top, az]
  }
  return outlines
}
