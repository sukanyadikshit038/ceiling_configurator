// Helper Fly models made Pebble models, for presets: the Flower, the 2 and 3
// Formations and Random.
//
//   node scripts/build-pebble-helper.mjs [name]
//
// Asked for, each as a picture of its pieces labelled with their textures:
//   - "in pebble presets on the bottom. add these two presets the model is
//     flower" — five angular pieces round a centre: the Flower in
//     assets/fixed_presets/models/FLY/Ceiling Applications/Direct Surface Mounting,
//     not the Pebble Flowers in fixed_presets/models/Pebble, which are eight to
//     twenty-one round pebbles;
//   - "we will add another preset" — eight pieces in four pairs round a
//     centre: the 2 Formation beside it, outline for outline.
// So the Pebble gains models worn by those presets only (PRESET_MODELS in
// lib/pebblePresets.js). Was build-pebble-flower.mjs, while there was one.
//
// Each READS the lighter, hollowed build build-helper-fly.mjs made of it
// (simplified/<name>.glb beside the supplied file: the felt exactly as
// supplied, the metal within 0.5 mm, what nobody can see removed) and WRITES
// assets/models/pebble/simplified/<name>.glb, which the catalogue lists as a
// Pebble model ("a build with no supplied file", build-manifest.mjs). Nothing
// is simplified again. Two things change, both about how it stands:
//
//   UPRIGHT. The Fly files are drawn Z-up — the fittings at the top of z, the
//     felt under them — where the Pebble's file and the loader are Y-up. A
//     quarter turn about x, +z to +y: nothing mirrored, and the plan seen
//     from above as it was, which is how the user's pictures show it.
//   TAGGED as the Pebble's build is: every felt part `pebblePanel` (the
//     helper build's `flyWing`) and never `pebbleEdge` — a wing is felt all
//     through, no white board between its faces to band — and every fitting
//     `pebblePanel: false`.
//
// The loader centres each and puts its top at y = 0, as it does the Pebble,
// and does not square it: neither has a rail (pebbleYawOf). A model is
// REFUSED — not written, the others still are — if any felt triangle or part
// is lost, if the turn did anything but swap y and z, or if the fittings do
// not end up on top.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { ASSET_DIR } from '../../server/paths.mjs'
import { presetSourceDir } from './fly-parts.mjs'

/**
 * GLTFLoader and GLTFExporter reach for browser globals; the same stubs
 * build-helper-fly uses. Set only when the build runs, so a check that
 * imports standUpright (verify.mjs) is not handed a fake document.
 */
function stubBrowser() {
  globalThis.self = globalThis
  if (!globalThis.FileReader) {
    globalThis.FileReader = class {
      readAsArrayBuffer(blob) {
        blob.arrayBuffer().then((ab) => { this.result = ab; this.onloadend && this.onloadend() })
      }
    }
  }
  if (!globalThis.document) {
    const stub = () => ({
      style: {},
      addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false },
      setAttribute() {}, removeAttribute() {}, getAttribute() { return null },
      appendChild(c) { return c }, removeChild(c) { return c }, getContext: () => null,
    })
    globalThis.document = { createElement: stub, createElementNS: stub, createTextNode: () => ({}) }
  }
  if (typeof globalThis.URL.createObjectURL !== 'function') {
    globalThis.URL.createObjectURL = () => 'blob:stub'
  }
}

// The fixed presets' FLY folder (fly-parts.mjs says where). The Pebble
// folder's entries reach it as '../Pebble'.
const HELPER = presetSourceDir(ASSET_DIR, 'FLY')
const APPS = 'Ceiling Applications'
const TO = path.join(ASSET_DIR, 'models', 'pebble', 'simplified')

/**
 * The helper models made Pebble models: each the helper build it is made
 * from, and where it goes. Random is the "Direct Mount with Extensions"
 * folder's (Sage Mosaic: "the model for this is random 1"); the rest are
 * "Direct Surface Mounting"'s.
 */
export const HELPER_PEBBLES = Object.freeze([
  ['Flower', `${APPS}/Direct Surface Mounting`], ['2 Formation', `${APPS}/Direct Surface Mounting`], ['3 Formation', `${APPS}/Direct Surface Mounting`],
  // Random is drawn the other way up: its 50 mm ceiling plates at the foot
  // of z (-5,237 mm), its wings hung from them on extensions up to 200 mm
  // above — so its up is -z.
  ['Random', `${APPS}/Direct Mount with Extensions`, '-z'],
  // The Spiral folder's Large Round (Evergreen) and Small Round, beside
  // Ceiling Applications.
  ['Large Round', 'Spiral'],
  ['Small Round', 'Spiral'],
  // The chandelier folder's Flow Waves: six wings on a wave-shaped rail, whole
  // (Full) or in two pieces of three (Half).
  ['Flow Wave - Full', 'chandelier'],
  ['Flow Wave - Half', 'chandelier'],
  ['2 Module Chandelier', 'chandelier'],
  // The bended folder's 2 Rings: fourteen (Rounded) or twelve (Small Rounded)
  // wings round two ring rails (their builds --quick ones).
  ['2 Ring Rounded', 'bended'],
  ['2 Ring - Small Rounded', 'bended'],
  ['Sunflower', 'bended'],
  // And from the helper PEBBLE folder (beside FLY): Way Flow - Full, eight
  // pebbles along a wave-shaped channel (its build a --pebble --quick one),
  // drawn Y-up already, as the Pebble's own file is: no turn.
  ['Way Flow - Full', '../Pebble', '+y'],
].map(([name, folder, up = '+z']) => Object.freeze({
  name,
  up,
  from: path.join(HELPER, ...folder.split('/'), 'simplified', `${name}.glb`),
  to: path.join(TO, `${name}.glb`),
})))

const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3

/**
 * A helper model stood up and tagged: a Group of meshes, each its geometry in
 * place, plus what the gates measured. Pure on the loaded scene.
 */
export function standUpright(scene, name = 'Model', up = '+z') {
  scene.updateMatrixWorld(true)
  const before = new THREE.Box3().setFromObject(scene, true)
  const out = new THREE.Group()
  out.name = name
  const felt = new THREE.MeshStandardMaterial({ name: `${name} wing` })
  const metal = new THREE.MeshStandardMaterial({ name: `${name} hardware` })
  const s = { parts: 0, feltParts: 0, feltTris: 0, tris: 0 }
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const g = o.geometry.clone()
    g.applyMatrix4(o.matrixWorld)
    // +z up to +y up: y' = z, z' = -y. Or -z up (Random): y' = -z, z' = y.
    // Or +y up already (the helper Pebble folder's files): left as it is.
    if (up !== '+y') g.rotateX(up === '-z' ? Math.PI / 2 : -Math.PI / 2)
    const wing = o.userData?.flyWing === true
    const mesh = new THREE.Mesh(g, wing ? felt : metal)
    mesh.name = o.name
    mesh.userData.pebblePanel = wing
    mesh.userData.pebbleEdge = false
    out.add(mesh)
    s.parts++
    s.tris += tris(g)
    if (wing) { s.feltParts++; s.feltTris += tris(g) }
  })
  out.updateMatrixWorld(true)
  const after = new THREE.Box3().setFromObject(out, true)
  // Where the fittings and the felt reach, up the new y.
  const top = { felt: -Infinity, metal: -Infinity }
  for (const m of out.children) {
    const bb = new THREE.Box3().setFromObject(m, true)
    const k = m.userData.pebblePanel ? 'felt' : 'metal'
    top[k] = Math.max(top[k], bb.max.y)
  }
  return { out, before, after, top, stats: s }
}

/** What is wrong with a stood model, against the scene it came from; [] when nothing. */
export function uprightProblems({ before, after, top, stats }, source, up = '+z') {
  const problems = []
  if (stats.parts !== source.parts) problems.push(`${source.parts} parts in, ${stats.parts} out`)
  if (stats.feltParts !== source.feltParts || stats.feltTris !== source.feltTris) {
    problems.push(`the felt changed: ${source.feltParts} parts / ${source.feltTris} triangles in, ${stats.feltParts} / ${stats.feltTris} out`)
  }
  if (!stats.feltParts) problems.push('no felt in it (no part tagged flyWing) — is it the helper build?')
  // The turn swaps y and z, one of them negated as `up` says: anything else
  // moved it wrongly.
  const want = up === '+y'
    ? { minX: before.min.x, maxX: before.max.x, minY: before.min.y, maxY: before.max.y, minZ: before.min.z, maxZ: before.max.z }
    : up === '-z'
      ? { minX: before.min.x, maxX: before.max.x, minY: -before.max.z, maxY: -before.min.z, minZ: before.min.y, maxZ: before.max.y }
      : { minX: before.min.x, maxX: before.max.x, minY: before.min.z, maxY: before.max.z, minZ: -before.max.y, maxZ: -before.min.y }
  const got = { minX: after.min.x, maxX: after.max.x, minY: after.min.y, maxY: after.max.y, minZ: after.min.z, maxZ: after.max.z }
  for (const k of Object.keys(want)) {
    if (!Number.isFinite(got[k]) || Math.abs(got[k] - want[k]) > 0.01) problems.push(`${k} is ${got[k]}, not ${want[k].toFixed(3)} — the turn is wrong`)
  }
  // Fixed to the slab by its fittings: they are the top of it.
  if (!(top.metal >= top.felt)) problems.push(`the felt (to ${top.felt.toFixed(1)}) stands above the fittings (to ${top.metal.toFixed(1)}) — upside down`)
  return problems
}

async function main() {
  stubBrowser()
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
  const only = process.argv.slice(2).find((a) => !a.startsWith('--'))?.toLowerCase()
  const models = HELPER_PEBBLES.filter((m) => !only || m.name.toLowerCase().includes(only))
  let refused = 0
  for (const m of models) {
    if (!fs.existsSync(m.from)) {
      console.error(`${m.name}: not found: ${path.relative(ASSET_DIR, m.from)}\n  build it first: node --max-old-space-size=8192 scripts/build-helper-fly.mjs "${m.name}"`)
      refused++
      continue
    }
    const b = fs.readFileSync(m.from)
    const gltf = await new Promise((res, rej) => {
      new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)
    })
    const scene = gltf.scene
    const source = { parts: 0, feltParts: 0, feltTris: 0 }
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return
      source.parts++
      if (o.userData?.flyWing === true) { source.feltParts++; source.feltTris += tris(o.geometry) }
    })
    const stood = standUpright(scene, m.name, m.up)
    const problems = uprightProblems(stood, source, m.up)
    if (problems.length) {
      console.error(`${m.name}: refused — not written:\n  ${problems.join('\n  ')}`)
      refused++
      continue
    }
    stood.out.userData.pebbleBuild = { from: `helper FLY ${m.name} (build-helper-fly.mjs)`, upright: `${m.up} turned to +y` }
    const glb = await new Promise((res, rej) => { new GLTFExporter().parse(stood.out, res, rej, { binary: true }) })
    fs.mkdirSync(path.dirname(m.to), { recursive: true })
    fs.writeFileSync(m.to, Buffer.from(glb))
    const size = stood.after.getSize(new THREE.Vector3())
    const s = stood.stats
    console.log(`${path.relative(ASSET_DIR, m.from)}\n  -> ${path.relative(ASSET_DIR, m.to)}  (${(glb.byteLength / 1048576).toFixed(1)} MB)`)
    console.log(`  ${s.parts} parts, ${s.tris.toLocaleString()} triangles; felt ${s.feltParts} parts, ${s.feltTris.toLocaleString()} triangles, as it came`)
    console.log(`  ${size.x.toFixed(0)} x ${size.z.toFixed(0)} mm in plan, ${size.y.toFixed(0)} mm deep; fittings on top`)
  }
  if (refused) process.exit(1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
