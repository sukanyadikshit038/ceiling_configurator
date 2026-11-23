// How much lighter would the helper Fly models get at a looser limit?
//
//   node --max-old-space-size=8192 scripts/probe-helper-fly-limits.mjs <name> [0.25,0.5,1]
//
// Simplifies the hardware of one supplied file at each limit — always from the
// ORIGINAL, never from a copy already simplified, so errors do not stack — and
// prints the triangles each would leave. Writes nothing.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'

globalThis.self = globalThis
globalThis.window ??= { innerWidth: 1920, innerHeight: 1080 }
if (!globalThis.document) {
  const stub = () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => null })
  globalThis.document = { createElement: stub, createElementNS: stub, createTextNode: () => ({}) }
}

const THREE = await import('three')
const { mergeVertices } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
const { simplifyPart } = await import('./pebble-simplify.mjs')
const { isFlyWing, helperFlyFiles, presetSourceDir } = await import('./fly-parts.mjs')
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')

const file = helperFlyFiles(presetSourceDir(ASSET_DIR, 'FLY'))
  .find((f) => path.basename(f).toLowerCase().includes(process.argv[2].toLowerCase()))
const limits = (process.argv[3] ?? '0.25,0.5,1').split(',').map(Number)
const b = fs.readFileSync(file)
const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
root.updateMatrixWorld(true)
const parts = []
let felt = 0
root.traverse((o) => {
  if (!o.isMesh) return
  const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld)
  const mat = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => m?.name ?? '').join('+')
  if (isFlyWing(new THREE.Box3().setFromBufferAttribute(g.attributes.position).getSize(new THREE.Vector3()), mat)) {
    felt += (g.index ? g.index.count : g.attributes.position.count) / 3
    return
  }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k)
  parts.push({ name: o.name, w: mergeVertices(g, 1e-4) })
})
console.log(`${path.basename(file)}: ${parts.length} hardware parts, felt ${felt.toLocaleString('en-US')} triangles (kept as it is)`)
for (const lim of limits) {
  const t0 = Date.now()
  let tris = 0; let unsettled = 0; let worst = 0
  const byKind = {}
  for (const p of parts) {
    const r = simplifyPart(p.w, { maxMove: lim, targetError: lim / 2, lockBorder: process.env.FREE_BORDERS ? false : true })
    const t = (r.settled ? r.index.length : p.w.index.count) / 3
    if (!r.settled) unsettled++
    worst = Math.max(worst, r.worst)
    tris += t
    const k = p.name.replace(/[_\d]+$/, '')
    byKind[k] = (byKind[k] ?? 0) + t
  }
  const top = Object.entries(byKind).sort((a, b2) => b2[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${Math.round(v).toLocaleString('en-US')}`).join(', ')
  console.log(`  ${String(lim).padEnd(5)} mm: hardware ${Math.round(tris).toLocaleString('en-US').padStart(9)}  total ${Math.round(tris + felt).toLocaleString('en-US').padStart(9)}  worst ${worst.toFixed(3)}  unsettled ${unsettled}  ${((Date.now() - t0) / 1000).toFixed(0)} s   [${top}]`)
}
