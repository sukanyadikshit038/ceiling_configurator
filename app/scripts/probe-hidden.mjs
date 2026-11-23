// How much of a lighter helper Fly model can never be seen? hidden-faces.mjs on
// the .glb already built, felt excluded as the build excludes it. Writes nothing.
//
//   node --max-old-space-size=8192 scripts/probe-hidden.mjs <name>

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'
import { helperFlyFiles, outFileOf, presetSourceDir } from './fly-parts.mjs'
import { hiddenFaces } from './hidden-faces.mjs'

const name = process.argv[2].toLowerCase()
const src = helperFlyFiles(presetSourceDir(ASSET_DIR, 'FLY')).find((f) => path.basename(f).toLowerCase().includes(name))
const b = fs.readFileSync(outFileOf(src))
const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'))
const binAt = 20 + b.readUInt32LE(12) + 8
const view = (acc) => {
  const a = json.accessors[acc]; const v = json.bufferViews[a.bufferView]
  const off = binAt + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const n = a.count * ({ SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type])
  const bytes = a.componentType === 5126 || a.componentType === 5125 ? 4 : 2
  const ab = b.buffer.slice(b.byteOffset + off, b.byteOffset + off + n * bytes)
  return a.componentType === 5126 ? new Float32Array(ab) : a.componentType === 5125 ? new Uint32Array(ab) : new Uint16Array(ab)
}
const pos = []; const idx = []; const partOf = []; const canGo = []; const parts = []
for (const nd of json.nodes) {
  if (nd.mesh == null) continue
  for (const p of json.meshes[nd.mesh].primitives) {
    const P = view(p.attributes.POSITION); const I = view(p.indices)
    const base = pos.length / 3
    for (const x of P) pos.push(x)
    for (let i = 0; i < I.length; i++) idx.push(base + I[i])
    for (let t = 0; t < I.length / 3; t++) { partOf.push(parts.length); canGo.push(nd.extras?.flyWing === true ? 0 : 1) }
  }
  parts.push(nd.name)
}
const t0 = Date.now()
const r = await hiddenFaces({ pos: Float32Array.from(pos), index: Uint32Array.from(idx), partOf: Uint32Array.from(partOf), canGo: Uint8Array.from(canGo) })
const nTri = idx.length / 3
const gone = new Map()
for (let t = 0; t < nTri; t++) if (!r.keep[t]) gone.set(parts[partOf[t]], (gone.get(parts[partOf[t]]) ?? 0) + 1)
console.log(`${path.basename(src)}: ${nTri.toLocaleString('en-US')} triangles; hardware tested ${r.tested.toLocaleString('en-US')}`)
console.log(`  first look hidden ${r.hidden.toLocaleString('en-US')}, kept as margin ${r.margin.toLocaleString('en-US')}, put back on a second look ${r.putBack.toLocaleString('en-US')}`)
console.log(`  removed ${r.removed.toLocaleString('en-US')} (${(100 * r.removed / nTri).toFixed(1)}% of the model) in ${((Date.now() - t0) / 1000).toFixed(0)} s`)
