// The renderer's half of THE CLASH TEST (lib/turnClash): what a piece could
// touch, gathered from the scene as it is when a turn handle is pressed.
//
// In the set's model frame (`host`, the set's copy of its model), metres:
//
//   - the piece itself, LEVEL — its meshes under its pivot (not its fitting,
//     which turns with it and stands on the rail by design), the turn taken
//     off: its points, its outline (their hull in plan) and its heights;
//   - every other mesh of every set on the ceiling within reach of it — as
//     points; the other pieces of this set also as slabs, each turned as it
//     is; the small and the long-and-thin as boxes.
//
// "Within reach": no further from the pivot than the piece's own furthest
// point, plus a little. Nothing invisible counts — the sets' clear pick boxes
// are meshes too — and nothing of the turn handles.

import * as THREE from 'three'
import { convexHull } from '../lib/hull.js'
import { makeClash } from '../lib/turnClash.js'
import { pieceTurnAt } from '../lib/pieceTurns.js'

/** At most this many points are taken from any one mesh. */
const PER_MESH = 4000
/** The piece's own points, at most. */
const OWN = 1500
const REACH_PAD = 0.03

const isPiece = (m) => Number.isInteger(m.userData?.pebbleIndex) || Number.isInteger(m.userData?.wingIndex)
const shown = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true }
const solid = (m) => {
  const mats = Array.isArray(m.material) ? m.material : [m.material]
  return mats.some((x) => x && x.visible !== false && !(x.transparent && x.opacity === 0))
}

/** A mesh's points, `toHost` applied, every `step`th. */
function pointsOf(mesh, toHost, cap = PER_MESH) {
  const pos = mesh.geometry?.attributes?.position
  if (!pos) return []
  const step = Math.max(1, Math.ceil(pos.count / cap))
  const v = new THREE.Vector3()
  const out = []
  for (let k = 0; k < pos.count; k += step) out.push(v.fromBufferAttribute(pos, k).applyMatrix4(toHost).toArray())
  return out
}

/** A piece's slab, level, from the meshes under its pivot (its fitting left out). */
function slabOf(pivot) {
  const pts = []
  pivot.updateMatrix()
  for (const m of pivot.children) {
    if (!m.isMesh || !isPiece(m)) continue
    m.updateMatrix()
    // Level: the mesh as it hangs from its pivot, the pivot's turn left off.
    const level = new THREE.Matrix4().makeTranslation(pivot.position.x, pivot.position.y, pivot.position.z).multiply(m.matrix)
    pts.push(...pointsOf(m, level, 3000))
  }
  if (!pts.length) return null
  let lo = Infinity
  let hi = -Infinity
  for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]) }
  return { ring: convexHull(pts.map((p) => [p[0], p[2]])), lo, hi, pivot: pivot.position.toArray(), pts }
}

/**
 * The clash test for the piece hung on `pivot` in `host` (a set's model),
 * against everything in `scene` as it is now, starting from `start`.
 * Returns turn => touching, or null when the piece has nothing to test.
 */
export function clashTest({ scene, host, pivot, item, start }) {
  const me = slabOf(pivot)
  if (!me) return null
  const own = me.pts.filter((_, k) => k % Math.max(1, Math.ceil(me.pts.length / OWN)) === 0)
  let reach = 0
  for (const p of me.pts) reach = Math.max(reach, Math.hypot(p[0] - me.pivot[0], p[1] - me.pivot[1], p[2] - me.pivot[2]))
  reach += REACH_PAD
  const centre = new THREE.Vector3(...me.pivot)

  scene.updateMatrixWorld(true)
  const toHost = new THREE.Matrix4().copy(host.matrixWorld).invert()
  const points = []
  const boxes = []
  const slabs = []
  const seenPivots = new Set()
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    // Only what is part of a set, and only what can be seen and touched.
    let set = null
    for (let p = o; p; p = p.parent) {
      if (p === pivot || p.userData?.turnHandles || p.userData?.turnHandle) return
      if (p.userData?.setId) { set = p; break }
    }
    if (!set || !shown(o) || !solid(o) || o.userData?.turnHandle) return
    const m = new THREE.Matrix4().multiplyMatrices(toHost, o.matrixWorld)
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    box.copy(o.geometry.boundingBox).applyMatrix4(m)
    if (box.distanceToPoint(centre) > reach) return
    // Another piece of THIS set: its slab, as it is turned.
    const other = o.parent?.userData?.pieceIndex
    if (o.parent?.parent === host && Number.isInteger(other) && isPiece(o)) {
      if (!seenPivots.has(other)) {
        seenPivots.add(other)
        const s = slabOf(o.parent)
        if (s) slabs.push({ ring: s.ring, lo: s.lo, hi: s.hi, pivot: s.pivot, turn: pieceTurnAt(item.params, other) })
      }
    } else {
      // The small, and the long and thin (rails, rods), as boxes too.
      box.getSize(size)
      const d = [size.x, size.y, size.z].sort((a, b) => a - b)
      if (d[2] <= 0.15 || d[1] <= 0.05) boxes.push({ min: box.min.toArray(), max: box.max.toArray() })
    }
    for (const p of pointsOf(o, m)) {
      if (Math.hypot(p[0] - centre.x, p[1] - centre.y, p[2] - centre.z) <= reach) points.push(p[0], p[1], p[2])
    }
  })

  const flat = new Float32Array(own.length * 3)
  own.forEach((p, k) => { flat[k * 3] = p[0]; flat[k * 3 + 1] = p[1]; flat[k * 3 + 2] = p[2] })
  return makeClash({
    piece: { ring: me.ring, lo: me.lo, hi: me.hi, pivot: me.pivot },
    own: flat, points: new Float32Array(points), slabs, boxes, start,
  })
}
