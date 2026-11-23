// Which way does a blade fin's texture run, after the loader has done with it?
//
// Asked because Univic Strip, cut to scale on a blade fin, showed plain grain
// on the face and its grooves as dashes along the bottom edge — which is what a
// cut lands as when the fin's u and v do not run along length and depth. This
// runs the app's own pipeline (models.js loadWhole: parse, turn, centre, scale,
// analyse, then the UV fixes) and reports, for the fin it produces, which
// position axis each texture axis follows.
//
//   node scripts/probe-blade-uv.mjs [file under assets/models]
import fs from 'fs'
import path from 'path'
// Imported for its side effect: the Node stubs FBXLoader needs. It does not
// build anything when imported — only when run as a script.
import './build-manifest.mjs'
import { ASSET_DIR } from '../../server/paths.mjs'
import { loadWhole } from '../src/lib/models.js'

const rel = process.argv[2] ?? 'baffles/Blade/Standard.fbx'
const buf = fs.readFileSync(path.join(ASSET_DIR, 'models', rel))
const m = await loadWhole(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), 'fbx')
const fin = m.finset?.unit?.fin
if (!fin) { console.log('no fin found'); process.exit(1) }
const g = fin.geometry
const pos = g.attributes.position
const uv = g.attributes.uv
g.computeVertexNormals()
const nrm = g.attributes.normal
g.computeBoundingBox()
const bb = g.boundingBox
const size = { x: bb.max.x - bb.min.x, y: bb.max.y - bb.min.y, z: bb.max.z - bb.min.z }
console.log(rel)
console.log('  fin size (m):', Object.fromEntries(Object.entries(size).map(([k, v]) => [k, +v.toFixed(4)])),
  ' — x is the length, y the depth, z the thickness')
console.log('  uv fixes:', JSON.stringify({ generated: fin.uvGenerated ?? m.finset.unit.uvGenerated, scaled: m.finset.unit.uvScaled, faces: m.finset.unit.uvFix }))

// Pearson correlation of each uv axis against each position axis, over the
// vertices of the two BIG faces (normal along z) — the faces anyone looks at.
const corr = (a, b) => {
  const n = a.length; const ma = a.reduce((s, x) => s + x, 0) / n; const mb = b.reduce((s, x) => s + x, 0) / n
  let c = 0, va = 0, vb = 0
  for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2 }
  return va && vb ? c / Math.sqrt(va * vb) : 0
}
const face = { u: [], v: [], x: [], y: [], z: [] }
for (let i = 0; i < pos.count; i++) {
  if (Math.abs(nrm.getZ(i)) < 0.9) continue
  face.u.push(uv.getX(i)); face.v.push(uv.getY(i))
  face.x.push(pos.getX(i)); face.y.push(pos.getY(i)); face.z.push(pos.getZ(i))
}
const r = (a) => [Math.min(...a), Math.max(...a)].map((x) => +x.toFixed(4))
console.log(`  big-face vertices: ${face.u.length} of ${pos.count}`)
console.log('  u range', r(face.u), ' v range', r(face.v))
for (const t of ['u', 'v']) {
  const c = { x: corr(face[t], face.x), y: corr(face[t], face.y) }
  const along = Math.abs(c.x) > Math.abs(c.y) ? 'LENGTH (x)' : 'DEPTH (y)'
  console.log(`  ${t} follows ${along}   corr with x ${c.x.toFixed(3)}, with y ${c.y.toFixed(3)}`)
}
