// Probe: which faces of each Blade fin are its TOP EDGE — the narrow face along
// the length, against the ceiling — for Blade's white top. Reads only.
import fs from 'fs'
import path from 'path'
import * as THREE from 'three'
import { ASSET_DIR } from '../../server/paths.mjs'
import { loadWhole } from '../src/lib/models.js'

// Flow names a texture file; Node has no DOM to load it into, and the probe
// only reads geometry.
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) }

for (const shape of ['Standard', 'Tapered', 'Flow']) {
  const b = fs.readFileSync(path.join(ASSET_DIR, 'models/baffles/Blade', `${shape}.fbx`))
  const parts = await loadWhole(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), 'fbx')
  const g = parts.finset.unit.fin.geometry
  const pos = g.attributes.position
  const idx = g.index
  const n = idx ? idx.count / 3 : pos.count / 3
  g.computeBoundingBox()
  const bb = g.boundingBox
  const depth = bb.max.y - bb.min.y
  const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3()
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3()
  const bins = {}
  let topArea = 0, topCount = 0, upArea = 0, total = 0
  const mat = parts.finset.unit.fin.material
  for (let t = 0; t < n; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    a.fromBufferAttribute(pos, i0); b2.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2)
    e1.subVectors(b2, a); e2.subVectors(c, a); nn.crossVectors(e1, e2)
    const area = nn.length() / 2
    if (area === 0) continue
    nn.normalize()
    total += area
    const cy = (a.y + b2.y + c.y) / 3
    const fromTop = (bb.max.y - cy) / depth
    const key = `${nn.y > 0.99 ? 'up' : nn.y > 0.9 ? 'up~' : nn.y > 0.5 ? 'upish' : nn.y < -0.9 ? 'down' : nn.y < -0.5 ? 'downish' : 'side'}|${fromTop < 0.01 ? 'top1%' : fromTop < 0.1 ? 'top10%' : fromTop > 0.99 ? 'bottom1%' : 'mid'}`
    bins[key] = (bins[key] ?? 0) + area
    if (nn.y > 0.9) upArea += area
    if (nn.y > 0.9 && fromTop < 0.02) { topArea += area; topCount++ }
  }
  console.log(`\n${shape}: ${n} tris, fin ${JSON.stringify(parts.finset.size)}, groups ${g.groups.length}, material ${Array.isArray(mat) ? 'array ' + mat.length : mat?.type}`)
  console.log('  bbox y', bb.min.y.toFixed(4), bb.max.y.toFixed(4), 'z', bb.min.z.toFixed(4), bb.max.z.toFixed(4), 'x', bb.min.x.toFixed(3), bb.max.x.toFixed(3))
  console.log('  top faces (n.y>0.9, within 2% of top):', topCount, 'tris, area', topArea.toFixed(5), 'of up-facing', upArea.toFixed(5), 'total', total.toFixed(4))
  console.log('  expected top area (length x thickness):', (parts.finset.size.length * parts.finset.size.thickness).toFixed(5))
  for (const [k, v] of Object.entries(bins).sort()) console.log('   ', k.padEnd(18), (v / total * 100).toFixed(2) + '%')
}
