// Simplify a mesh with no surface moved more than a set distance — MEASURED,
// both ways, not estimated. Used by build-pebble.mjs, and checked by verify.
//
// Split from the build so it can be imported without the build's browser
// stubs: this needs three, meshoptimizer and three-mesh-bvh, and nothing else.

import * as THREE from 'three'
import { MeshoptSimplifier } from 'meshoptimizer'
import { MeshBVH } from 'three-mesh-bvh'

await MeshoptSimplifier.ready

/**
 * The most any surface may move, in millimetres, measured both ways. A tenth of
 * a millimetre: the thickness of a sheet of paper, and nothing the configurator
 * can show from any distance.
 */
export const MAX_MOVE_MM = 0.1

/**
 * What the simplifier is ASKED for, in millimetres. Looser than MAX_MOVE_MM on
 * purpose: it gets most parts most of the way, and the measuring and locking
 * pull back the few places where it went too far.
 */
export const TARGET_ERROR_MM = 0.05

/** Rounds of measure-and-lock at one request before it is halved. */
export const MAX_ROUNDS = 8

export function surfaceArea(geometry) {
  const pos = geometry.attributes.position
  const idx = geometry.index.array
  const A = new THREE.Vector3(); const B = new THREE.Vector3(); const C = new THREE.Vector3()
  let area = 0
  for (let t = 0; t < idx.length; t += 3) {
    A.fromBufferAttribute(pos, idx[t]); B.fromBufferAttribute(pos, idx[t + 1]); C.fromBufferAttribute(pos, idx[t + 2])
    area += B.sub(A).cross(C.sub(A)).length() / 2
  }
  return area
}

/**
 * Where a surface that has moved shows it: every vertex, every edge's midpoint
 * and every triangle's centre. Corners alone would pass a triangle that cuts
 * across a dent. Each vertex and edge ONCE — shared by six and two triangles,
 * measured per triangle they cost twice the time for nothing — with the
 * triangle each sample belongs to, so a sample that moved names what to lock.
 */
export function samplesOf(pos, idx) {
  const nTri = idx.length / 3
  const vSeen = new Uint8Array(pos.count)
  const eSeen = new Set()
  const pts = []
  const tri = []
  const add = (t, x, y, z) => { pts.push(x, y, z); tri.push(t) }
  for (let t = 0; t < nTri; t++) {
    const a = idx[3 * t]; const b = idx[3 * t + 1]; const c = idx[3 * t + 2]
    const ax = pos.getX(a); const ay = pos.getY(a); const az = pos.getZ(a)
    const bx = pos.getX(b); const by = pos.getY(b); const bz = pos.getZ(b)
    const cx = pos.getX(c); const cy = pos.getY(c); const cz = pos.getZ(c)
    for (const [v, x, y, z] of [[a, ax, ay, az], [b, bx, by, bz], [c, cx, cy, cz]]) {
      if (!vSeen[v]) { vSeen[v] = 1; add(t, x, y, z) }
    }
    for (const [u, v, x, y, z] of [[a, b, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2],
      [b, c, (bx + cx) / 2, (by + cy) / 2, (bz + cz) / 2], [c, a, (cx + ax) / 2, (cy + ay) / 2, (cz + az) / 2]]) {
      const k = u < v ? u * pos.count + v : v * pos.count + u
      if (!eSeen.has(k)) { eSeen.add(k); add(t, x, y, z) }
    }
    add(t, (ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3)
  }
  return { pts: Float32Array.from(pts), tri: Uint32Array.from(tri) }
}

/** The geometry an index names, and nothing else — or the saving is on paper. */
export function compact(g, index) {
  const seen = new Map()
  const idx2 = new Uint32Array(index.length)
  for (let i = 0; i < index.length; i++) {
    let to = seen.get(index[i])
    if (to === undefined) { to = seen.size; seen.set(index[i], to) }
    idx2[i] = to
  }
  const g2 = new THREE.BufferGeometry()
  for (const k of Object.keys(g.attributes)) {
    const src = g.attributes[k]
    const dst = new Float32Array(seen.size * src.itemSize)
    for (const [from, to] of seen) for (let c = 0; c < src.itemSize; c++) dst[to * src.itemSize + c] = src.getComponent(from, c)
    g2.setAttribute(k, new THREE.BufferAttribute(dst, src.itemSize))
  }
  g2.setIndex(new THREE.BufferAttribute(idx2, 1))
  return g2
}

// A copy for measuring: a BVH reorders its geometry's triangles in place, and
// the geometry being measured is the one about to be written.
const forBVH = (g) => {
  const c = new THREE.BufferGeometry()
  c.setAttribute('position', g.attributes.position)
  c.setIndex(new THREE.BufferAttribute(g.index.array.slice(), 1))
  return new MeshBVH(c)
}

/**
 * The furthest either surface strays from the other: every sample of A to the
 * nearest point of B, and of B to A. Independent of how B was made — this is
 * the check run on the geometry that is actually written.
 */
export function surfaceMove(a, b) {
  const hit = { point: new THREE.Vector3(), distance: 0 }
  const q = new THREE.Vector3()
  let worst = 0
  for (const [from, to] of [[a, forBVH(b)], [b, forBVH(a)]]) {
    const s = samplesOf(from.attributes.position, from.index.array)
    for (let i = 0; i < s.tri.length; i++) {
      to.closestPointToPoint(q.fromArray(s.pts, 3 * i), hit)
      if (hit.distance > worst) worst = hit.distance
    }
  }
  return worst
}

/**
 * Simplify one welded part until it is as light as it can be with no surface
 * moved over `maxMove`. Returns the index, the worst move measured on it, and
 * the rounds it took — or `settled: false`, and the original index, if it never
 * got under the limit.
 *
 * Simplify, measure, LOCK every vertex of every triangle that moved too far,
 * and simplify again from the original, until a round locks nothing. The
 * simplifier's own error target is not the guarantee: asked for 0.05 mm it
 * moved a fillet 0.40 mm, because it estimates error from planes and a sharp
 * crease defeats the estimate.
 *
 * When a round is over the limit with nothing left to lock — the vertices are
 * all kept, and the simplified triangles still join them across a dent — the
 * request is halved and it goes again, the locks carried over. Gentler
 * simplification near a crease is what fixes that; more locks cannot.
 *
 * `lockBorder: false` lets an OPEN edge move too. With it on, a part whose
 * every vertex sits on an open edge — Box's slotted cross rails, an open mesh
 * from end to end — cannot lose a single triangle. The measuring above is the
 * same either way, so the 0.1 mm guarantee does not depend on the flag.
 */
export function simplifyPart(w, { maxMove = MAX_MOVE_MM, targetError = TARGET_ERROR_MM, rounds = MAX_ROUNDS, halvings = 3, lockBorder = true } = {}) {
  const pos = w.attributes.position
  const nrm = w.attributes.normal?.array ?? new Float32Array(pos.count * 3)
  // Built BEFORE idx is read: a BVH reorders its geometry's triangles in
  // place, and the face indices it reports are in that order.
  const original = new MeshBVH(w)
  const idx = w.index.array
  const mine = samplesOf(pos, idx)
  const locks = new Uint8Array(pos.count)
  const hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
  const q = new THREE.Vector3()
  const lockTri = (t) => {
    let n = 0
    for (let c = 0; c < 3; c++) { const v = idx[3 * t + c]; if (!locks[v]) { locks[v] = 1; n++ } }
    return n
  }
  let worst = 0
  let round = 0
  let error = targetError
  for (let h = 0; h <= halvings; h++, error /= 2) {
    for (let r = 1; r <= rounds; r++) {
      round++
      // Normals ride along at a token weight: the seams they make are what
      // keep a hard edge hard; the weight is not what decides how far it goes.
      const [index] = MeshoptSimplifier.simplifyWithAttributes(
        idx, pos.array, 3, nrm, 3, [0.01, 0.01, 0.01], locks, 0, error, lockBorder ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute'])
      const sg = new THREE.BufferGeometry()
      sg.setAttribute('position', pos)
      sg.setIndex(new THREE.BufferAttribute(index, 1))
      const simplified = new MeshBVH(sg) // reorders `index` in place: the same triangles
      worst = 0
      let locked = 0
      // the original against the simplified: lock any original triangle that moved
      for (let i = 0; i < mine.tri.length; i++) {
        simplified.closestPointToPoint(q.fromArray(mine.pts, 3 * i), hit)
        if (hit.distance > worst) worst = hit.distance
        if (hit.distance > maxMove) locked += lockTri(mine.tri[i])
      }
      // and the simplified against the original: lock what it strays from
      const theirs = samplesOf(pos, index)
      for (let i = 0; i < theirs.tri.length; i++) {
        original.closestPointToPoint(q.fromArray(theirs.pts, 3 * i), hit)
        if (hit.distance > worst) worst = hit.distance
        if (hit.distance > maxMove) locked += lockTri(hit.faceIndex)
      }
      if (worst <= maxMove) return { index, worst, rounds: round, error, settled: true }
      if (!locked) break // nothing left to lock at this request: ask for less
    }
  }
  return { index: idx, worst, rounds: round, error, settled: false }
}
