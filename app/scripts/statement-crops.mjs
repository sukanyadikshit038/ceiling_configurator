// What part of each Statement Solution texture the Fly designs use, so the
// build can keep only that.
//
//   node scripts/statement-crops.mjs            a summary
//   node scripts/statement-crops.mjs --json '{"TP-BL-03":"fabric", …}'
//                                               the crops, as JSON, for
//                                               build-pebble-statement.py
//
// Asked for: "lets suppose there is a texture A which is off 1 mb, and only
// 50 percent of the texture is applied. so will only 500kb be used and the
// other will be scrapped off" — no: the whole image was downloaded and held,
// however little of it the wings showed (the whale panel 8 %) — then "yes do
// it". So the build saves only the part they use, and the app maps each
// wing's placement into that part (cropFit, lib/pebble.js).
//
// WHICH TEXTURES: those worn only by the Fly designs — the presets on a model
// of their own (presetOnly in PRESET_MODELS, lib/pebblePresets.js). A texture
// any other design wears (the Pebble's own presets, the Fly's) is needed
// whole there, so it is left whole: SR-NC-03_B, Olive Stripe's print, is
// Woodland's too.
//
// THE PART: each wing's outline taken through the app's own rule for where
// its texture comes from (pebbleWingFit — the same function the ceiling
// draws with, so the two cannot disagree), the rectangle round all of a
// texture's wings, and 40 mm more on every side for the filtering at its
// edge. Nothing is cropped that would keep nine tenths or more.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { ASSET_DIR } from '../../server/paths.mjs'
import * as PB from '../src/lib/pebble.js'
import { PEBBLE_PRESETS, PRESET_MODELS } from '../src/lib/pebblePresets.js'
import { FLY_PRESETS } from '../src/lib/flyPresets.js'

/** The margin round what the wings use, in metres of the texture as laid. */
export const CROP_MARGIN_M = 0.04
/** A crop that would keep this share of the image or more is not worth making. */
export const CROP_MAX_KEEP = 0.9

/** The presets the crops are for: those on a model of their own. */
export const cropDesigns = () => PEBBLE_PRESETS.filter((p) => PRESET_MODELS[p.model]?.presetOnly)

/** Every texture some OTHER design wears — left whole. */
export function sharedCodes() {
  const shared = new Set()
  for (const p of PEBBLE_PRESETS) if (!PRESET_MODELS[p.model]?.presetOnly) p.pebbles.forEach((k) => shared.add(k))
  for (const p of FLY_PRESETS) p.wings.forEach((k) => shared.add(k))
  return shared
}

/**
 * Each wing's outline in its texture's UVs (the whole image's), for one
 * design on one model: `outlines` the model's (pebbleOutlines), `kinds`
 * { code: 'print' | 'fabric' }. [{ code, index, poly: [[u, v], …], margin }]
 */
export function wingUvs(preset, outlines, kinds) {
  const parts = {
    outlines,
    printSide: PB.pebblePrintSide(outlines),
    printReach: PB.pebblePrintReach(outlines),
    clothCuts: PB.pebbleClothCuts(outlines),
  }
  return preset.pebbles.map((code, index) => {
    const fit = PB.pebbleWingFit({ kind: kinds[code] ?? 'fabric', index, ...parts }, preset)
    const m = new THREE.Matrix3().setUvTransform(fit.offset[0], fit.offset[1], fit.repeat[0], fit.repeat[1],
      fit.rotation ?? 0, fit.center?.[0] ?? 0, fit.center?.[1] ?? 0)
    const poly = outlines[index].ring.map(([x, z]) => { const q = new THREE.Vector2(x, z).applyMatrix3(m); return [q.x, q.y] })
    // CROP_MARGIN_M in this texture's UVs, the larger of its two scales.
    return { code, index, poly, margin: CROP_MARGIN_M * Math.max(fit.repeat[0], fit.repeat[1]) }
  })
}

/**
 * The crops: { code: { u0, v0, u1, v1 } }, in the whole image's UVs (v up),
 * for every texture the designs alone wear and that is worth cutting down.
 * `wings` is every design's wingUvs, flattened.
 */
export function cropsFrom(wings, shared = sharedCodes()) {
  const box = new Map()
  for (const w of wings) {
    if (shared.has(w.code)) continue
    const b = box.get(w.code) ?? { u0: Infinity, v0: Infinity, u1: -Infinity, v1: -Infinity }
    for (const [u, v] of w.poly) {
      b.u0 = Math.min(b.u0, u - w.margin); b.u1 = Math.max(b.u1, u + w.margin)
      b.v0 = Math.min(b.v0, v - w.margin); b.v1 = Math.max(b.v1, v + w.margin)
    }
    box.set(w.code, b)
  }
  const out = {}
  for (const [code, b] of box) {
    const c = { u0: Math.max(0, b.u0), v0: Math.max(0, b.v0), u1: Math.min(1, b.u1), v1: Math.min(1, b.v1) }
    if ((c.u1 - c.u0) * (c.v1 - c.v0) < CROP_MAX_KEEP) out[code] = c
  }
  return out
}

/** A model's pebble outlines, as the loader makes them, from its .glb. */
export async function outlinesFromGlb(file) {
  globalThis.self ??= globalThis
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const b = fs.readFileSync(file)
  const root = (await new Promise((res, rej) => {
    new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)
  })).scene
  root.updateMatrixWorld(true)
  const object = new THREE.Group()
  const panels = []
  root.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld)
    const m = new THREE.Mesh(g); m.userData.pebblePanel = o.userData.pebblePanel
    object.add(m); if (o.userData.pebblePanel) panels.push(m)
  })
  // As loadPebbleModel: squared, centred, top at 0, in metres; grouped.
  const yaw = PB.pebbleYawOf(object)
  if (yaw) for (const m of object.children) m.geometry.rotateY(yaw)
  const pre = new THREE.Box3().setFromObject(object)
  const c = pre.getCenter(new THREE.Vector3())
  for (const m of object.children) {
    m.geometry.translate(-c.x, -pre.max.y, -c.z); m.geometry.scale(0.001, 0.001, 0.001); m.geometry.computeBoundingBox()
  }
  const groups = PB.pebbleGroups(panels.map((m) => { const pc = m.geometry.boundingBox.getCenter(new THREE.Vector3()); return [pc.x, pc.z] }))
  panels.forEach((m, i) => { m.userData.pebbleIndex = groups.index[i] })
  return PB.pebbleOutlines(panels, groups.count)
}

/** Every design's wings in their textures' UVs, the models read from disk. */
export async function allWingUvs(kinds) {
  const listed = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'models', 'manifest.json'), 'utf8')).pebble ?? []
  const outlines = new Map()
  const wings = []
  for (const preset of cropDesigns()) {
    const entry = listed.find((m) => m.id === preset.model)
    if (!entry) throw new Error(`${preset.model} is not in the catalogue — build it first (build-pebble-helper.mjs)`)
    if (!outlines.has(preset.model)) outlines.set(preset.model, await outlinesFromGlb(path.join(ASSET_DIR, 'models', entry.file)))
    wings.push(...wingUvs(preset, outlines.get(preset.model), kinds).map((w) => ({ ...w, design: preset.id })))
  }
  return wings
}

async function main() {
  const at = process.argv.indexOf('--json')
  let kinds = at >= 0 ? JSON.parse(process.argv[at + 1] ?? '{}') : null
  if (!kinds) {
    const st = JSON.parse(fs.readFileSync(path.join(ASSET_DIR, 'textures', 'pebble', 'statement', 'manifest.json'), 'utf8'))
    kinds = Object.fromEntries(st.textures.map((t) => [t.key, t.kind]))
  }
  const crops = cropsFrom(await allWingUvs(kinds))
  if (at >= 0) { process.stdout.write(JSON.stringify(crops)); return }
  for (const [code, c] of Object.entries(crops)) {
    console.log(`${code.padEnd(16)} keeps ${(100 * (c.u1 - c.u0) * (c.v1 - c.v0)).toFixed(0)}% — u ${c.u0.toFixed(3)}–${c.u1.toFixed(3)}, v ${c.v0.toFixed(3)}–${c.v1.toFixed(3)}`)
  }
  for (const code of sharedCodes()) if (cropDesigns().some((p) => p.pebbles.includes(code))) console.log(`${code.padEnd(16)} left whole: another design wears it`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
