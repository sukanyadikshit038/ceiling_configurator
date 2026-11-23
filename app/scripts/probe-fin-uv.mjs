// Probe: how each face of a Blade fin is mapped — the u and v each face spans,
// and which way u runs along the fin — after the app's own UV fixes. Reads only.
import fs from 'fs'
import path from 'path'
import * as THREE from 'three'
import { ASSET_DIR } from '../../server/paths.mjs'
import { loadWhole } from '../src/lib/models.js'

globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) }

for (const shape of ['Standard', 'Tapered', 'Flow']) {
  const b = fs.readFileSync(path.join(ASSET_DIR, 'models/baffles/Blade', `${shape}.fbx`))
  const parts = await loadWhole(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), 'fbx')
  const unit = parts.finset.unit
  const g = unit.fin.geometry
  const pos = g.attributes.position, uv = g.attributes.uv
  const idx = g.index
  const n = (idx ? idx.count : pos.count) / 3
  const at = (k) => (idx ? idx.getX(k) : k)
  const faces = {}
  const a = new THREE.Vector3(), bb = new THREE.Vector3(), c = new THREE.Vector3()
  for (let t = 0; t < n; t++) {
    const ids = [at(3 * t), at(3 * t + 1), at(3 * t + 2)]
    a.fromBufferAttribute(pos, ids[0]); bb.fromBufferAttribute(pos, ids[1]); c.fromBufferAttribute(pos, ids[2])
    const nn = bb.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const key = Math.abs(nn.z) > 0.7 ? (nn.z > 0 ? '+z face' : '-z face') : Math.abs(nn.y) > 0.7 ? (nn.y > 0 ? 'top' : 'bottom') : (nn.x > 0 ? '+x end' : '-x end')
    const f = faces[key] ??= { tris: 0, u: [Infinity, -Infinity], v: [Infinity, -Infinity], dudx: [] }
    f.tris++
    for (const i of ids) {
      const u = uv.getX(i), v = uv.getY(i)
      f.u = [Math.min(f.u[0], u), Math.max(f.u[1], u)]
      f.v = [Math.min(f.v[0], v), Math.max(f.v[1], v)]
    }
    // which way u runs along x: compare the corners' u against their x
    const xs = ids.map((i) => pos.getX(i)), us = ids.map((i) => uv.getX(i))
    const lo = xs.indexOf(Math.min(...xs)), hi = xs.indexOf(Math.max(...xs))
    if (xs[hi] - xs[lo] > 1e-6) f.dudx.push(Math.sign(us[hi] - us[lo]))
  }
  console.log(`\n${shape}: faceBand ${JSON.stringify(unit.faceBand)}, uvFix ${JSON.stringify(unit.uvFix)}`)
  for (const [k, f] of Object.entries(faces)) {
    console.log(`  ${k.padEnd(8)} ${String(f.tris).padStart(3)} tris  u ${f.u.map((x) => x.toFixed(3)).join('..')}  v ${f.v.map((x) => x.toFixed(3)).join('..')}  u along +x: ${[...new Set(f.dudx)].join(',')}`)
  }
}
