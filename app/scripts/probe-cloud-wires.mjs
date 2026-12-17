// Where does each cloud hang from?
//
// Layered clouds — one hung over another, overlapping in plan — are only
// buildable if the upper one stays clear of the lower one's wire, which runs
// from the lower panel up through everything above it to the ceiling. This
// measures, for every supplied cloud file, where its wire(s) leave the panel,
// as an offset from the panel's centre in millimetres, and how far the backing
// disc reaches. Those numbers are CLOUD_WIRES in src/lib/clouds.js.
//
// Reads the supplied files and writes nothing.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'
import '../scripts/build-manifest.mjs'
import * as THREE from 'three'
import { classifyCloudMeshes } from '../src/lib/clouds.js'

const MODELS = path.join(ASSET_DIR, 'models')
const manifest = JSON.parse(fs.readFileSync(path.join(MODELS, 'manifest.json'), 'utf8'))
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')

const boxOf = (meshes) => {
  const b = new THREE.Box3()
  for (const m of meshes) b.expandByObject(m)
  return b
}

for (const entry of manifest.clouds) {
  const buf = fs.readFileSync(path.join(MODELS, entry.file))
  const root = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
  root.updateMatrixWorld(true)
  const { panel, plate, suspension } = classifyCloudMeshes(root)
  if (!panel) { console.log(entry.shape, entry.size, 'no panel'); continue }
  const pb = boxOf([panel])
  const c = pb.getCenter(new THREE.Vector3())
  const w = pb.max.x - pb.min.x
  // File units to millimetres, by the panel's MEASURED size across (the
  // catalogue's plan), not its nominal one: a "1200" circle is 1149 mm, and
  // scaling to 1200 overstated every reach here by 4 to 7%.
  const mm = ((entry.plan?.x ?? entry.size / 1000) * 1000) / w
  const wires = suspension.map((m) => {
    const b = boxOf([m])
    const wc = b.getCenter(new THREE.Vector3())
    return [Math.round((wc.x - c.x) * mm), Math.round((wc.z - c.z) * mm), Math.round((b.max.x - b.min.x) * mm)]
  })
  const plateBox = plate.length ? boxOf(plate) : null
  const plateSpan = plateBox ? Math.round((plateBox.max.x - plateBox.min.x) * mm) : 0
  const depth = Math.round(((plateBox ? Math.max(plateBox.max.y, pb.max.y) : pb.max.y) - pb.min.y) * mm)
  // How far from the centre the wire runs, at its foot and at its head: legs
  // that meet overhead pass through less of a cloud above than legs that do not.
  const pts = []
  const v = new THREE.Vector3()
  for (const m of suspension) {
    const pos = m.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      pts.push([(v.x - c.x) * mm, (v.y - pb.max.y) * mm, (v.z - c.z) * mm])
    }
  }
  const ys = pts.map((p) => p[1])
  const y0 = Math.min(...ys), y1 = Math.max(...ys)
  const reach = (lo, hi) => {
    const r = pts.filter((p) => p[1] >= lo && p[1] <= hi).map((p) => Math.hypot(p[0], p[2]))
    return r.length ? `${Math.round(Math.min(...r))}..${Math.round(Math.max(...r))}` : '-'
  }
  const foot = reach(y0, y0 + (y1 - y0) * 0.05), head = reach(y1 - (y1 - y0) * 0.05, y1)
  console.log(`${entry.shape.padEnd(9)} ${String(entry.size).padEnd(5)} wires (dx, dz, across mm): ${JSON.stringify(wires)}`
    + `  from the centre: foot ${foot} mm, head ${head} mm  plate across ${plateSpan} mm  panel+plate depth ${depth} mm`)
}
