// What pebbleYawOf reads off each Pebble file, and the size of the Pebble once
// squared by it. Read-only.
//   node scripts/probe-pebble-yaw.mjs
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { ASSET_DIR } from '../../server/paths.mjs'
import { pebbleYawOf } from '../src/lib/pebble.js'

const DIR = path.join(ASSET_DIR, 'models', 'pebble')
const files = [path.join(DIR, 'simplified', 'Pebble.glb'), path.join(DIR, 'Pebble.fbx')]
for (const full of files) {
  if (!fs.existsSync(full)) { console.log(`${path.basename(full)}: not there`); continue }
  const b = fs.readFileSync(full)
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  let root
  if (/\.glb$/i.test(full)) {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
    root = (await new Promise((res, rej) => { new GLTFLoader().parse(buf, '', res, rej) })).scene
  } else {
    const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
    root = new FBXLoader().parse(buf, '')
  }
  root.updateMatrixWorld(true)
  const before = new THREE.Box3().setFromObject(root, true).getSize(new THREE.Vector3())
  const yaw = pebbleYawOf(root)
  const square = new THREE.Group()
  square.add(root)
  square.rotation.y = yaw
  square.updateMatrixWorld(true)
  const after = new THREE.Box3().setFromObject(square, true).getSize(new THREE.Vector3())
  // and squared again: nothing left to turn
  const again = pebbleYawOf(square)
  console.log(`${path.basename(full)}: turned ${(yaw * 180 / Math.PI).toFixed(3)}°`
    + `  ${before.x.toFixed(1)} x ${before.z.toFixed(1)} -> ${after.x.toFixed(1)} x ${after.z.toFixed(1)} mm, ${after.y.toFixed(1)} deep`
    + `  | left to turn after: ${(again * 180 / Math.PI).toFixed(4)}°`)
}
