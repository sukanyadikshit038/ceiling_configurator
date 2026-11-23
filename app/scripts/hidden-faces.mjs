// Which triangles of a model can never be seen — to HOLLOW it: the faces of a
// fitting pressed against a rail, a stud's shank inside its puck, an insert
// sealed between a wing's two felt faces. Used by build-helper-fly.mjs; checked
// by verify on shapes whose answer is known.
//
// A triangle is SEEN when, from a point just off either of its faces, a ray in
// at least one direction leaves the model without hitting anything: so from
// somewhere outside, along that ray, it can be looked at. Every direction
// counts, not only the ones the app's camera takes, so the answer does not
// depend on a ceiling or a room being there.
//
// It is a test by sampling, so it is built to err towards keeping:
//   - four points on each triangle (its centre and towards each corner), both
//     faces, and ~64 directions a face — turned differently for every triangle,
//     so no cone of directions is missed everywhere at once — after the 26
//     along the axes and diagonals, unturned, which see straight down a hole;
//   - a margin: a hidden triangle touching a seen one in the same part is kept
//     (`keepMargin`), so the edge of what can be seen is never cut back to it;
//   - a SECOND LOOK at everything about to go, from three fresh points and a
//     fresh set of directions. Whatever is seen then is put back, and how many
//     is reported — a big number means the first look is too coarse.
//
// Runs on worker threads: each builds its own BVH of the whole model and tests
// a share of the triangles.

import os from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import * as THREE from 'three'
import { MeshBVH, SAH } from 'three-mesh-bvh'

/** Directions over the whole sphere, the first look; about half face each side. */
export const RAYS = 128
/** The second look's directions, and its points on a triangle. */
export const SECOND_RAYS = 96
export const SECOND_POINTS = 3
/** How far off its face a ray starts, in the model's units (millimetres). */
export const LIFT = 0.02

/**
 * The 26 directions along the model's own axes and diagonals, tried FIRST by
 * every look and never turned. A CAD hole is almost always drilled along an
 * axis, and the floor of a deep narrow one is seen only straight down it — a
 * cone the turned lattice can miss on every point of every triangle there.
 */
export const AXES = []
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
  if (x || y || z) AXES.push(new THREE.Vector3(x, y, z).normalize())
}

/** `n` directions spread evenly over the sphere (a Fibonacci lattice). */
export function sphereDirections(n) {
  const out = []
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    const th = i * Math.PI * (3 - Math.sqrt(5))
    out.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r))
  }
  return out
}

/** A small seeded generator, so a build is the same every time it runs. */
export function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const turnFor = (rand) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 2 * Math.PI, rand() * 2 * Math.PI, rand() * 2 * Math.PI))

/**
 * Of the triangles listed in `test`, which are seen? `pos` and `index` are the
 * WHOLE model — everything that can hide anything. `look` is 'first' (four
 * fixed points, RAYS directions) or 'second' (SECOND_POINTS random points,
 * SECOND_RAYS directions). Returns a Uint8Array, 1 for seen, in `test`'s order.
 */
export function seenTriangles({ pos, index, test, look = 'first', seed = 1 }) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(new THREE.BufferAttribute(index.slice(), 1)) // the BVH reorders its copy, not ours
  const bvh = new MeshBVH(g, { strategy: SAH, maxLeafTris: 4 })
  const base = sphereDirections(look === 'first' ? RAYS : SECOND_RAYS)
  const A = new THREE.Vector3(); const B = new THREE.Vector3(); const C = new THREE.Vector3()
  const n = new THREE.Vector3(); const e = new THREE.Vector3(); const p = new THREE.Vector3()
  const d = new THREE.Vector3(); const ray = new THREE.Ray()
  const out = new Uint8Array(test.length)
  const fixed = [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]
  for (let k = 0; k < test.length; k++) {
    const t = test[k]
    A.fromArray(pos, 3 * index[3 * t]); B.fromArray(pos, 3 * index[3 * t + 1]); C.fromArray(pos, 3 * index[3 * t + 2])
    n.subVectors(B, A).cross(e.subVectors(C, A))
    if (n.lengthSq() === 0) continue // no area, nothing to see
    n.normalize()
    const rand = seeded((seed * 2654435761) ^ t)
    const turn = turnFor(rand)
    let pts = fixed
    if (look === 'second') {
      pts = []
      for (let i = 0; i < SECOND_POINTS; i++) {
        let a = rand(); let b = rand()
        if (a + b > 1) { a = 1 - a; b = 1 - b }
        pts.push([a, b, 1 - a - b])
      }
    }
    let seen = false
    for (const [wa, wb, wc] of pts) {
      for (const side of [1, -1]) {
        p.set(0, 0, 0).addScaledVector(A, wa).addScaledVector(B, wb).addScaledVector(C, wc).addScaledVector(n, side * LIFT)
        for (let j = 0; j < AXES.length + base.length; j++) {
          if (j < AXES.length) d.copy(AXES[j])
          else d.copy(base[j - AXES.length]).applyQuaternion(turn)
          if (side * d.dot(n) <= 0.02) continue // into its own face
          ray.origin.copy(p); ray.direction.copy(d)
          if (!bvh.raycastFirst(ray, THREE.DoubleSide)) { seen = true; break }
        }
        if (seen) break
      }
      if (seen) break
    }
    out[k] = seen ? 1 : 0
  }
  return out
}

/** seenTriangles, split over worker threads. Same answer, in `test`'s order. */
export async function seenTrianglesParallel(args, workers = Math.max(1, Math.min(8, os.cpus().length - 2))) {
  const { test } = args
  if (test.length < 2000 || workers <= 1) return seenTriangles(args)
  const shares = Array.from({ length: workers }, (_, w) => test.filter((_, i) => i % workers === w))
  const answers = await Promise.all(shares.map((share) => new Promise((resolve, reject) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: { hiddenFaces: true, ...args, test: share } })
    wk.once('message', resolve)
    wk.once('error', reject)
    wk.once('exit', (code) => { if (code) reject(new Error(`a visibility worker stopped with ${code}`)) })
  })))
  const out = new Uint8Array(test.length)
  for (let i = 0; i < test.length; i++) out[i] = answers[i % workers][Math.floor(i / workers)]
  return out
}

/**
 * The margin: of the triangles about to go, keep any that shares a corner
 * POSITION with a triangle SEEN in the same part (`partOf`). Positions, not
 * vertex numbers: a hard edge is welded as two vertices, one each side.
 *
 * `keep` per triangle: 0 going, SEEN or PUT_BACK seen, MARGIN kept as margin,
 * PROTECTED kept because it may not go at all (the felt). The margin grows from
 * what is seen only — not from what is merely kept, or a hidden part's own
 * protected faces would hold its other faces in place. Returns how many it kept.
 */
export const SEEN = 1
export const MARGIN = 2
export const PUT_BACK = 3
export const PROTECTED = 4

export function keepMargin({ pos, index, partOf, keep }) {
  const key = (v) => `${pos[3 * v]},${pos[3 * v + 1]},${pos[3 * v + 2]}`
  const near = new Map()
  const nTri = index.length / 3
  for (let t = 0; t < nTri; t++) {
    if (keep[t] !== SEEN && keep[t] !== PUT_BACK) continue
    for (let c = 0; c < 3; c++) near.set(`${partOf[t]}|${key(index[3 * t + c])}`, true)
  }
  let kept = 0
  for (let t = 0; t < nTri; t++) {
    if (keep[t]) continue
    for (let c = 0; c < 3; c++) {
      if (near.has(`${partOf[t]}|${key(index[3 * t + c])}`)) { keep[t] = MARGIN; kept++; break }
    }
  }
  return kept
}

/**
 * The whole of it. `pos`/`index` the whole model, `partOf` each triangle's
 * part, `canGo` which triangles may be removed at all (the felt may not).
 * Returns `keep` (non-zero to keep, per triangle) and what it found.
 */
export async function hiddenFaces({ pos, index, partOf, canGo, seed = 1 }) {
  const nTri = index.length / 3
  const keep = new Uint8Array(nTri).fill(PROTECTED)
  const test = []
  for (let t = 0; t < nTri; t++) if (canGo[t]) test.push(t)
  const first = await seenTrianglesParallel({ pos, index, test: Uint32Array.from(test), look: 'first', seed })
  let hidden = 0
  for (let i = 0; i < test.length; i++) {
    keep[test[i]] = first[i] ? SEEN : 0
    if (!first[i]) hidden++
  }
  // the margin BEFORE the second look, so it looks again only at what would go
  const margin = keepMargin({ pos, index, partOf, keep })
  const going = []
  for (const t of test) if (!keep[t]) going.push(t)
  const second = await seenTrianglesParallel({ pos, index, test: Uint32Array.from(going), look: 'second', seed: seed + 7919 })
  let putBack = 0
  for (let i = 0; i < going.length; i++) if (second[i]) { keep[going[i]] = PUT_BACK; putBack++ }
  // and the margin again, round what the second look put back
  const margin2 = keepMargin({ pos, index, partOf, keep })
  let removed = 0
  for (const t of test) if (!keep[t]) removed++
  return { keep, tested: test.length, hidden, margin: margin + margin2, secondLook: going.length, putBack, removed }
}

if (!isMainThread && workerData?.hiddenFaces) {
  parentPort.postMessage(seenTriangles(workerData))
}
