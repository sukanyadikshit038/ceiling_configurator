// Probe: what the supplied Box baffle file is — meshes, size, triangles, UVs,
// materials, and what the fin analysis makes of it. Reads only.
import fs from 'fs'
import path from 'path'
import * as THREE from 'three'
import { ASSET_DIR } from '../../server/paths.mjs'
import { loadWhole } from '../src/lib/models.js'

globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) }

const file = path.join(ASSET_DIR, 'models/baffles/Box/box.fbx')
const buf = fs.readFileSync(file)
console.log('file', (buf.length / 1e6).toFixed(1), 'MB')

// the raw file, before the app touches it
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
const root = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
root.updateMatrixWorld(true)
let meshes = 0, tris = 0, verts = 0
const mats = new Map(), names = []
root.traverse((o) => {
  if (!o.isMesh) return
  meshes++
  const g = o.geometry
  const t = (g.index ? g.index.count : g.attributes.position.count) / 3
  tris += t; verts += g.attributes.position.count
  const bb = new THREE.Box3().setFromObject(o)
  const sz = bb.getSize(new THREE.Vector3())
  names.push({ name: o.name, tris: t, uv: !!g.attributes.uv, groups: g.groups.length,
    size: sz.toArray().map((v) => +v.toFixed(2)), y: [+bb.min.y.toFixed(2), +bb.max.y.toFixed(2)] })
  for (const m of [o.material].flat()) if (m) mats.set(m.name || m.uuid, { type: m.type, map: !!m.map, color: m.color?.getHexString() })
})
const box = new THREE.Box3().setFromObject(root)
console.log('raw: meshes', meshes, 'tris', tris, 'verts', verts, 'size', box.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)))
console.log('materials', JSON.stringify([...mats.entries()]))
const byName = {}
for (const n of names) { const k = n.name.replace(/[\d_.]+$/, ''); (byName[k] ??= []).push(n) }
for (const [k, list] of Object.entries(byName)) {
  const t = list.reduce((s, n) => s + n.tris, 0)
  console.log(`  ${k.padEnd(28)} x${String(list.length).padStart(3)}  ${String(t).padStart(8)} tris  e.g. size ${JSON.stringify(list[0].size)} y ${JSON.stringify(list[0].y)} uv ${list[0].uv}`)
}

// as the app loads it
const parts = await loadWhole(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), 'fbx')
console.log('\napp: dims (m)', JSON.stringify(parts.dims), 'meshes', parts.meshes, 'tris', parts.tris)
const fs2 = parts.finset
if (!fs2) console.log('finset: none — the app would treat the file as ONE object')
else {
  console.log('finset: fins', fs2.fins.length, 'longAxis', fs2.longAxis, 'size', JSON.stringify(fs2.size), 'pitch', fs2.pitch)
  console.log('  unit fin tris', (fs2.unit.fin.geometry.index ? fs2.unit.fin.geometry.index.count : fs2.unit.fin.geometry.attributes.position.count) / 3,
    'uv', !!fs2.unit.fin.geometry.attributes.uv, 'hardware pieces', fs2.unit.hardware.length,
    'hangers', fs2.unit.hardware.filter((h) => h.isHanger).length, 'faceBand', JSON.stringify(fs2.unit.faceBand),
    'uvGenerated', fs2.unit.uvGenerated, 'uvFix', JSON.stringify(fs2.unit.uvFix))
}
