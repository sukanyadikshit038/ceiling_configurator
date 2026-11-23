// What is in the Fly models in assets/fixed_presets/models/FLY?
//
//   node scripts/probe-helper-fly.mjs [substring]
//
// Reads the supplied files and writes nothing. Per file: size, parts,
// triangles, materials, and where the triangles are — felt or hardware — so a
// lighter build can be planned the way build-fly.mjs planned Fly-4 and Fly-8.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'
import '../scripts/build-manifest.mjs'
import * as THREE from 'three'

// These files carry cameras, and FBXLoader sizes a camera from the window.
globalThis.window ??= { innerWidth: 1920, innerHeight: 1080 }

const { presetSourceDir } = await import('./fly-parts.mjs')
const ROOT = presetSourceDir(ASSET_DIR, 'FLY')
const only = process.argv[2]?.toLowerCase()

function walk(dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(p))
    else if (/\.fbx$/i.test(e.name)) out.push(p)
  }
  return out
}

const files = [...walk(ROOT), ...['Fly-4.fbx', 'Fly-8.fbx'].map((f) => path.join(ASSET_DIR, 'models', 'Fly', f))]
  .filter((f) => !only || f.toLowerCase().includes(only))
const num = (n) => Math.round(n).toLocaleString()
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')

for (const file of files) {
  const buf = fs.readFileSync(file)
  const root = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
  root.updateMatrixWorld(true)
  const meshes = []
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o) })
  const whole = new THREE.Box3().setFromObject(root)
  const size = whole.getSize(new THREE.Vector3())
  const byMat = new Map()
  let tris = 0
  for (const m of meshes) {
    const g = m.geometry
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3
    tris += t
    const names = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => x?.name ?? '?').join('+')
    const e = byMat.get(names) ?? { parts: 0, tris: 0, uv: 0 }
    e.parts++; e.tris += t; if (g.attributes.uv) e.uv++
    byMat.set(names, e)
  }
  console.log(`\n=== ${path.relative(ASSET_DIR, file)}  (${(buf.length / 1e6).toFixed(1)} MB) ===`)
  console.log(`  parts ${meshes.length}   triangles ${num(tris)}`)
  console.log(`  overall ${num(size.x)} x ${num(size.y)} x ${num(size.z)}   y ${num(whole.min.y)}..${num(whole.max.y)}`)
  for (const [k, e] of [...byMat].sort((a, b) => b[1].tris - a[1].tris)) {
    console.log(`  ${k.padEnd(28)} ${String(e.parts).padStart(4)} parts ${num(e.tris).padStart(11)} tris  uv on ${e.uv}`)
  }
  // The heaviest parts.
  const rows = meshes.map((m) => {
    const g = m.geometry
    const t = (g.index ? g.index.count : g.attributes.position.count) / 3
    const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())
    const mat = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => x?.name ?? '?').join('+')
    return { name: m.name, mat, t, s }
  }).sort((a, b) => b.t - a.t)
  for (const r of rows.slice(0, 8)) {
    console.log(`    ${r.name.slice(0, 34).padEnd(34)} ${r.mat.slice(0, 16).padEnd(16)} ${num(r.t).padStart(9)}  ${num(r.s.x)}x${num(r.s.y)}x${num(r.s.z)}`)
  }
}
