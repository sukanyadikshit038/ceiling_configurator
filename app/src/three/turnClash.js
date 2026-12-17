// The renderer's half of THE CLASH TEST (lib/turnClash): what a piece could
// touch, gathered from the scene as it is when a turn handle is pressed.
//
// In the set's model frame (`host`, the set's copy of its model), metres:
//
//   - the piece itself, LEVEL — its meshes under its pivot (not its fitting,
//     which turns with it and stands on the rail by design), the turn taken
//     off: its points, and its SOLID — their convex hull in 3D, as the planes
//     of its faces (three's ConvexHull). It was the hull in plan between the
//     lowest and highest points, which held air round a wing hung 6° off
//     level and round a cushion-shaped pebble — see lib/turnClash;
//   - every other mesh of every set on the ceiling within reach of it — as
//     points; the other pieces of this set also as solids, each turned as it
//     is; the small and the long-and-thin as boxes.
//
// "Within reach": no further from the pivot than the piece's own furthest
// point, plus a little. Nothing invisible counts — the sets' clear pick boxes
// are meshes too — and nothing of the turn handles.

import * as THREE from 'three'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'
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

/** A piece's solid, level, from the meshes under its pivot (its fitting left out). */
function solidOf(pivot) {
  const pts = []
  pivot.updateMatrix()
  for (const m of pivot.children) {
    if (!m.isMesh || !isPiece(m)) continue
    m.updateMatrix()
    // Level: the mesh as it hangs from its pivot, the pivot's turn left off.
    const level = new THREE.Matrix4().makeTranslation(pivot.position.x, pivot.position.y, pivot.position.z).multiply(m.matrix)
    pts.push(...pointsOf(m, level, 3000))
  }
  if (pts.length < 4) return null
  const hull = new ConvexHull().setFromPoints(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])))
  // Its faces' planes, n·p − c ≤ 0 inside — one for each flat side, however
  // many triangles share it.
  const planes = []
  const seen = new Set()
  for (const f of hull.faces) {
    const n = f.normal
    const key = `${n.x.toFixed(3)},${n.y.toFixed(3)},${n.z.toFixed(3)},${f.constant.toFixed(4)}`
    if (seen.has(key)) continue
    seen.add(key)
    planes.push(n.x, n.y, n.z, f.constant)
  }
  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (const q of pts) for (let a = 0; a < 3; a++) { bounds[a] = Math.min(bounds[a], q[a]); bounds[a + 3] = Math.max(bounds[a + 3], q[a]) }
  return { planes, bounds, pivot: pivot.position.toArray(), pts }
}

/**
 * The clash test for the piece hung on `pivot` in `host` (a set's model),
 * against everything in `scene` as it is now, starting from `start`.
 * Returns turn => touching, or null when the piece has nothing to test.
 */
export function clashTest({ scene, host, pivot, item, start }) {
  const me = solidOf(pivot)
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
        const s = solidOf(o.parent)
        if (s) slabs.push({ planes: s.planes, bounds: s.bounds, pivot: s.pivot, turn: pieceTurnAt(item.params, other) })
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
    piece: { planes: me.planes, bounds: me.bounds, pivot: me.pivot },
    own: flat, points: new Float32Array(points), slabs, boxes, start,
  })
}
