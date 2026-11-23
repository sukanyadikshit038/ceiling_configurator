// The measured simplifier on MANY CORES, for a part too big for one.
//
// Asked for: "can u use more cores" — Large Round's spiral rail, one part of
// 2,563,816 triangles, kept build-helper-fly on one core for half an hour,
// nearly all of it measuring (simplifyPart measures every vertex, edge and
// triangle of the part both ways, every round).
//
// So a part over CHUNK_MIN_TRIS is CUT INTO SLICES — equal counts of its
// triangles along its longest side, by their middles — and each slice is
// simplified by simplifyPart on a worker thread of its own, all at once.
// Each slice is simplified with its edges LOCKED (lockBorder, as the build
// always asks): the edge a slice was cut along is an open edge of that slice,
// so it is kept exactly, and the slices meet again where they were cut — the
// part comes back whole, no seam opened.
//
// The 0.5 mm still holds for the whole: every point of a slice is within the
// limit of its simplified slice and so of the part, both ways — and the build
// measures the joined part again on what it writes (surfaceMove), as for any
// part. A slice that cannot get under the limit is kept as it came, as a part
// would be.

import os from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'

/** A part with more triangles than this is simplified in slices, in parallel. */
export const CHUNK_MIN_TRIS = 300_000
/** About this many triangles a slice. */
export const CHUNK_TRIS = 250_000

/**
 * The part's triangles in `k` slices along its longest side, by each
 * triangle's middle: [Uint32Array of triangle numbers], equal counts. Pure.
 */
export function slicesOf(pos, idx, k) {
  const n = idx.length / 3
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < pos.length / 3; v++) {
    for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[3 * v + c]); hi[c] = Math.max(hi[c], pos[3 * v + c]) }
  }
  const axis = [0, 1, 2].reduce((a, c) => (hi[c] - lo[c] > hi[a] - lo[a] ? c : a), 0)
  const mid = new Float64Array(n)
  for (let t = 0; t < n; t++) {
    mid[t] = (pos[3 * idx[3 * t] + axis] + pos[3 * idx[3 * t + 1] + axis] + pos[3 * idx[3 * t + 2] + axis]) / 3
  }
  const order = Uint32Array.from({ length: n }, (_, t) => t).sort((a, b) => mid[a] - mid[b])
  const out = []
  for (let s = 0; s < k; s++) out.push(order.slice(Math.floor((s * n) / k), Math.floor(((s + 1) * n) / k)))
  return out
}

/**
 * One slice as a geometry of its own: its triangles' vertices numbered from
 * 0, with `back` to the part's numbers.
 */
export function sliceGeometry(pos, nrm, idx, tris) {
  const map = new Map()
  const back = []
  const index = new Uint32Array(tris.length * 3)
  for (let i = 0; i < tris.length; i++) {
    for (let c = 0; c < 3; c++) {
      const v = idx[3 * tris[i] + c]
      let to = map.get(v)
      if (to === undefined) { to = back.length; map.set(v, to); back.push(v) }
      index[3 * i + c] = to
    }
  }
  const p = new Float32Array(back.length * 3)
  const q = new Float32Array(back.length * 3)
  back.forEach((v, j) => { for (let c = 0; c < 3; c++) { p[3 * j + c] = pos[3 * v + c]; q[3 * j + c] = nrm ? nrm[3 * v + c] : 0 } })
  return { pos: p, nrm: q, index, back: Uint32Array.from(back) }
}

/**
 * simplifyPart for a big welded part, its slices on worker threads: the same
 * answer shape — { index (into the part's vertices), worst, rounds, settled,
 * slices, keptSlices }. `opts` as simplifyPart's.
 */
export async function simplifyParallel(w, opts = {}, workers = Math.max(1, Math.min(8, os.cpus().length - 2))) {
  const pos = w.attributes.position.array
  const nrm = w.attributes.normal?.array ?? null
  const idx = w.index.array
  const k = Math.max(2, Math.ceil(idx.length / 3 / CHUNK_TRIS))
  const slices = slicesOf(pos, idx, k).map((tris) => sliceGeometry(pos, nrm, idx, tris))
  const answers = new Array(slices.length)
  let next = 0
  const self = fileURLToPath(import.meta.url)
  const run = () => new Promise((resolve, reject) => {
    const go = () => {
      const s = next++
      if (s >= slices.length) { resolve(); return }
      const { pos: p, nrm: q, index } = slices[s]
      const wk = new Worker(self, { workerData: { simplifySlice: true, pos: p, nrm: q, index, opts } })
      wk.once('message', (m) => { answers[s] = m; wk.terminate(); go() })
      wk.once('error', reject)
    }
    go()
  })
  await Promise.all(Array.from({ length: Math.min(workers, slices.length) }, run))
  const parts = []
  let worst = 0
  let rounds = 0
  let kept = 0
  slices.forEach((sl, s) => {
    const a = answers[s]
    // A slice that never got under the limit keeps every triangle it had.
    const local = a.settled ? a.index : sl.index
    if (!a.settled) kept++
    else worst = Math.max(worst, a.worst)
    rounds = Math.max(rounds, a.rounds)
    const g = new Uint32Array(local.length)
    for (let i = 0; i < local.length; i++) g[i] = sl.back[local[i]]
    parts.push(g)
  })
  const index = new Uint32Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { index.set(p, at); at += p.length }
  return { index, worst, rounds, settled: true, slices: slices.length, keptSlices: kept }
}

// A worker: one slice through the measured simplifier.
if (!isMainThread && workerData?.simplifySlice) {
  const THREE = await import('three')
  const { simplifyPart } = await import('./pebble-simplify.mjs')
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(workerData.pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(workerData.nrm, 3))
  g.setIndex(new THREE.BufferAttribute(workerData.index, 1))
  const r = simplifyPart(g, workerData.opts)
  parentPort.postMessage({ index: r.index, worst: r.worst, rounds: r.rounds, settled: r.settled })
}
