// Fly: a pinwheel of fabric-faced wings on a central hub.
//
// The fourth product, and the first that is neither a run of fins, a field of
// tiles, nor a single panel. Two models, and the number is in the name:
//
//   Fly 4   4 wings   1099 x 1166 mm
//   Fly 8   8 wings   1099 x 2366 mm   — two pinwheels end to end
//
// Each wing is 456 x 585 mm of felt, 81 mm thick, and the whole assembly is
// 363 mm deep. Its suspension IS modelled — a fixing, a rod, a bracket, stacked
// — and reaches the top of the assembly, so at a drop of zero it touches the
// slab. Above that the renderer draws an extension rather than stretching the
// modelled parts, which are separate pieces and would come apart. See hangersOf.
//
// IT LOADS A SIMPLIFIED BUILD, and the distinction matters after the last go.
//
// An earlier version REPLACED every hardware part with its bounding box — 84 of
// 88 meshes became blocks — which was 28x lighter and wrong: measured against
// the parts they stood in for, only five were box-shaped to begin with and
// twenty-four were noticeably fatter. That was rejected, correctly.
//
// What loads now is the same frame at a coarser tessellation. Nothing is
// replaced and nothing is removed:
//
//              triangles                file          felt
//   Fly 4      1,652,970 -> 209,044     39.5 -> 8.5   untouched
//   Fly 8      3,133,284 -> 359,031     73.2 -> 14.2  untouched
//
// which is worth having because the count was never detail. Every heavy part in
// the supplied files carries EXACTLY 65,501 triangles whether it is a 13 x 20 mm
// rail or a 1 x 3 mm wire — a swept surface sampled at a fixed resolution, on
// parts that are straight extrusions. The worst any surface moves is 0.109 mm
// on Fly 4 and 0.438 on Fly 8, and the build refuses over half a millimetre.
//
// scripts/build-fly.mjs writes it; the supplied files are never touched, and
// deleting assets/models/Fly/simplified puts them back.
//
// The finish is Designer Textiles, restricted to the ten FB3 shades in
// assets/textures/fly — see FLY_FABRICS. They are ten of the same 275 panels
// the baffles and clouds already offer, so a Fly in FB3 Rust 4 is the same
// cloth at the same scale as a baffle in it.
//
// Then Statement Solution, as the Pebble has it — "ok same like pebble": the
// supplied "Statement Solution (Fly & Pebble Series)" collections as a second
// series, one texture for the whole Fly, and any wing its own (see "one wing's
// own colour"). Its fabrics go on as the FB3 cloth does, by the wings' own
// unwrap at true scale; its prints are pictures of one piece of felt, laid on
// each wing alone by plan (see "the prints").

import * as THREE from 'three'
import { cleanPieceTurns, planeNormal } from './pieceTurns.js'
import { COLOUR_FAMILIES, CLOUD_HARDWARE_FINISH } from './catalog.js'
import { TEXTILE_SHEET, loadTextileSheet, panelFor, textileReady } from './textiles.js'
import { assetUrl, catalogUrl, modelUrl } from './assets.js'
import { convexHull } from './hull.js'
import { markFittings } from './fittings.js'
import { loadStatementTexture, statementTexture } from './pebbleStatement.js'
import { flyPresetFor, flyPresetFinish } from './flyPresets.js'


/**
 * How far a Fly hangs below the slab, in metres — to the top of the assembly.
 *
 * Its own range rather than the cloud's: a Fly is 363 mm deep where a cloud
 * panel is 12-40, so the same 480 mm default would put its wings a third of a
 * metre lower than a cloud hung beside it.
 */
export const FLY_DROP = { min: 0.05, max: 2, default: 0.35 }

/**
 * One wing, in metres, and what it is worth as absorptive face.
 *
 * Measured off the supplied geometry: every wing in both files is 456 x 585 mm,
 * and the felt surface of one comes to 0.401 m² in Fly 4 and 0.392 in Fly 8 —
 * they are slightly different draws of the same part. 0.40 is the number the
 * schedule orders by.
 *
 * It matters that this is NOT the footprint. Four wings are 1.6 m² of felt
 * inside a 1.28 m² plan, because they overlap in elevation; ordering a Fly by
 * the rectangle it occupies would under-count the cloth by a fifth.
 */
export const FLY_WING = { length: 0.585, width: 0.456 }
export const FLY_WING_M2 = 0.4

/** Filled by loadFlyManifest(). A live array, like CLOUD_MODELS. */
export const FLY_MODELS = []

// The single fly's MIRRORED model (Fly-1-mirrored) is a variant of size 1, not
// a size: half of every batch of single flies wears it — see "single flies".
export const flySizes = () => [...new Set(FLY_MODELS.filter((f) => !f.mirrored).map((f) => f.size))].sort((a, b) => a - b)
export const flyFor = (size) => FLY_MODELS.find((f) => f.size === size && !f.mirrored) ?? null

// HIDDEN FOR NOW, NOT GONE: "hide the single fly option for now". The Size
// choice does not offer the single fly, and a brush taken from a saved
// ceiling, a layout or a preset drops it (the store's brushable), so no new
// batch can be started from the panel. Everything else
// about it stays: a ceiling that already has single flies opens and draws
// them, they edit, schedule and delete as before, and the custom single-fly
// designs in the Fly's bar still place theirs. Taking 1 out of this list
// brings the option back.
export const FLY_SIZES_HIDDEN = Object.freeze([1])
/** The sizes the Size choice offers: those built, less the hidden ones. */
export const flySizesOffered = () => flySizes().filter((s) => !FLY_SIZES_HIDDEN.includes(s))
/** Is this a size the Size choice no longer offers? (A placed one is still drawn.) */
export const isHiddenFlySize = (size) => size != null && FLY_SIZES_HIDDEN.includes(size)
/** The model a spec is drawn from: the mirrored single fly where it says so. */
export const flyModelFor = (p) => (p?.size === 1 && p?.mirrored
  ? FLY_MODELS.find((f) => f.size === 1 && f.mirrored) ?? flyFor(1)
  : p?.size != null ? flyFor(p.size) : null)

/** Adopt a parsed manifest. Split from the fetch so Node can drive it too. */
export function applyFlyManifest(list) {
  FLY_MODELS.length = 0
  for (const f of Array.isArray(list) ? list : []) FLY_MODELS.push(f)
  return FLY_MODELS.length
}

export async function loadFlyManifest() {
  try {
    const res = await fetch(catalogUrl('models'), { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    return applyFlyManifest((await res.json()).fly)
  } catch (e) {
    console.warn('Fly models unavailable:', e.message)
    return 0
  }
}

// ---------------------------------------------------------------------------
// the fabric
// ---------------------------------------------------------------------------

/**
 * The ten shades Fly is offered in — all FB3, all already in the 275.
 *
 * A shortlist, not a new range: these are the files in
 * assets/textures/fly/designer-textile/FB3, named there as <Group>_FB3_<n> and
 * keyed here the way the textile map keys them, FB3_<Group>_<n>. Restricting
 * the picker to them is the whole difference between Fly's finish and a cloud's.
 */
export const FLY_FABRICS = [
  'FB3_Blue_2', 'FB3_Blue_4',
  'FB3_Green_1', 'FB3_Green_7',
  'FB3_Grey_6', 'FB3_Grey_8',
  'FB3_Neutral_11',
  'FB3_Rust_4',
  'FB3_Yellow_1', 'FB3_Yellow_3',
]

/**
 * Where a Fly shade's sheet actually comes from.
 *
 * These ten are on disk, so they are served from disk: no CDN round trip, no
 * CORS, and they work with the network off. The file is named the other way
 * round from the key — Blue_FB3_2.jpg for FB3_Blue_2 — which is why this is a
 * function and not a template.
 *
 * Returns null for anything not on the shortlist, and the caller falls back to
 * the CDN panel the rest of the app uses.
 */
export function flyFabricUrl(key) {
  if (!FLY_FABRICS.includes(key)) return null
  const m = /^(FB\d)_(.+)_(\d+)$/.exec(key)
  if (!m) return null
  return assetUrl(`textures/fly/designer-textile/${m[1]}/${m[2]}_${m[1]}_${m[3]}.jpg`)
}

// ---------------------------------------------------------------------------
// loading
// ---------------------------------------------------------------------------

/**
 * Where a Fly hangs from, in its own local frame.
 *
 * A Fly's suspension is modelled — a fixing, a rod, a bracket, stacked — and it
 * reaches the top of the assembly, which the loader puts at y = 0. So at a drop
 * of zero the model touches the slab and looks right. At any other drop the
 * whole thing moves down and NOTHING BRIDGES THE GAP: four rods stop in mid-air
 * and the ceiling is empty above them. That is what "the model is not touching
 * the ceiling" was.
 *
 * A cloud solves this by scaling its wire, but a Fly's suspension is not one
 * wire — it is a stack of separate parts with the frame threaded through it, and
 * stretching those in place would pull them apart from each other. So instead
 * the renderer draws an EXTENSION above the assembly, and this is where it goes:
 * the parts that reach the slab are the ceiling fixings, and their plan
 * positions are the points the whole thing hangs from.
 *
 * Measured, not assumed. Both models come out at four points, x = ±238 mm, and
 * the fixing is a 13 mm square section — which is what the extension is drawn
 * as, so it reads as the same rod continuing rather than a different part.
 *
 * Deduplicated on plan position: a fixing is modelled as two nested pieces (13
 * mm over 10 mm) at the same spot, and two rods in one hole would z-fight.
 *
 * Exported for lib/pebble, which hangs the same way from its own four fixings.
 * `slack` is how far under the top a fixing may stop and still count: 2 mm
 * for a Fly; the Pebble's two pairs of fixings are modelled 2.8 mm apart.
 */
export const HANGER_SAME_M = 0.005
export function hangersOf(object, box, slack = 0.002) {
  const top = box.max.y
  const found = []
  object.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const bb = new THREE.Box3().setFromObject(o)
    // Has to reach the slab. 2 mm of slack, because the nested inner piece
    // stops a hair short of the outer one.
    if (top - bb.max.y > slack) return
    const s = bb.getSize(new THREE.Vector3())
    const c = bb.getCenter(new THREE.Vector3())
    // One rod per PLACE, at the widest section found there. A place is
    // within HANGER_SAME_M of one already found — by distance, not a 5 mm
    // grid: 2 Ring Rounded's block and rod at one fixing, 0.3 mm apart, fell
    // either side of a grid line and got a wire each.
    const prev = found.find((h) => Math.abs(h.x - c.x) < HANGER_SAME_M && Math.abs(h.z - c.z) < HANGER_SAME_M)
    if (prev && prev.w >= s.x) return
    if (prev) Object.assign(prev, { x: c.x, z: c.z, w: s.x, d: s.z })
    else found.push({ x: c.x, z: c.z, w: s.x, d: s.z })
  })
  return found
}

const loaded = new Map()   // model id -> built fly
const coming = new Map()   // model id -> promise
const listeners = new Set()

export function subscribeFlyModel(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const flyModel = (id) => loaded.get(id) ?? null

const asset = modelUrl

/**
 * One material for every part of a Fly that is not felt, whatever its own file
 * shipped.
 *
 * Built once and shared. The files name one material "Blue felt" and call the
 * other 77 / 169 matNN, which is what an exporter writes when it has nothing to
 * say — so keeping them would mean a frame finished at whatever the exporter
 * guessed. The same bargain lib/clouds makes with its hardware.
 */
const HARDWARE_MAT = new THREE.MeshStandardMaterial({
  name: 'FlyHardware',
  color: new THREE.Color(CLOUD_HARDWARE_FINISH.hex),
  roughness: CLOUD_HARDWARE_FINISH.roughness,
  metalness: CLOUD_HARDWARE_FINISH.metalness,
})

/** The one material anybody named on purpose. It marks the felt wings. */
export const FELT_MATERIAL = 'Blue felt'

/**
 * Load one Fly, normalised the way every other product here is: centred in
 * X/Z, top of the assembly at y = 0 so it hangs off the ceiling plane, metres.
 *
 * The wings are found by MATERIAL. One material in each file is called
 * "Blue felt" and the rest are matNN; that is the only deliberate label in
 * there and it marks exactly the right meshes. Flagged with `flyWing` on the
 * way past so nothing downstream has to ask twice.
 *
 * This is the expensive path — 1.65 M and 3.13 M triangles, about three and
 * seven seconds — and it is the one that was asked for. The geometry is cloned
 * ONCE here and shared by every placed Fly: a placed set clones the Object3D
 * tree, which shares the BufferGeometry, so ten Flys of one size cost one
 * upload rather than ten.
 */
export function loadFlyModel(id) {
  const entry = FLY_MODELS.find((f) => f.id === id)
  if (!entry) return Promise.resolve(null)
  if (coming.has(id)) return coming.get(id)

  const promise = (async () => {
    const res = await fetch(asset(entry.file))
    if (!res.ok) throw new Error(`${res.status} loading ${entry.file}`)
    const buf = await res.arrayBuffer()
    // Whichever is on disk. The simplified build is a .glb and the supplied
    // model an .fbx, and everything after this is the same for both — the glb's
    // meshes carry an identity transform, so baking matrixWorld below is a
    // no-op for them rather than a second code path.
    let root
    if (/\.glb$/i.test(entry.file)) {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
      root = (await new Promise((ok, fail) => {
        new GLTFLoader().parse(buf, '', ok, fail)
      })).scene
    } else {
      const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
      root = new FBXLoader().parse(buf, '')
    }
    root.updateMatrixWorld(true)

    const object = new THREE.Group()
    object.name = 'Fly'
    // THE CEILING PLATE of a single fly (Fly-1), which stays on the ceiling
    // while the rest hangs at the suspension height — see build-fly's
    // buildSingle, which flags it. Kept apart from `object`, which is what
    // moves down by the drop. Empty for the Fly sets.
    const canopy = new THREE.Group()
    canopy.name = 'FlyCanopy'
    const wings = []
    const source = []
    root.traverse((o) => {
      if (o.isMesh && o.geometry?.attributes?.position) source.push(o)
    })

    for (const o of source) {
      const mat = Array.isArray(o.material) ? o.material[0] : o.material
      // The supplied file says it in the material name; the simplified build
      // carries a flag, because its materials are rebuilt.
      const isWing = o.userData?.flyWing === true || mat?.name === FELT_MATERIAL
      const g = o.geometry.clone()
      g.applyMatrix4(o.matrixWorld)
      const mesh = new THREE.Mesh(g, isWing ? new THREE.MeshStandardMaterial() : HARDWARE_MAT)
      mesh.name = o.name
      mesh.raycast = () => {}
      mesh.userData.flyWing = isWing
      if (!isWing && o.userData?.flyCanopy === true) { canopy.add(mesh); continue }
      object.add(mesh)
      if (isWing) wings.push(mesh)
    }
    if (!wings.length) throw new Error(`no mesh on "${FELT_MATERIAL}" in ${entry.file}`)

    // Centre in plan and put the TOP at y = 0, in metres. The file is drawn in
    // millimetres a long way from the origin — x around 176 m once scaled — so
    // neither of those is optional. The top is the ceiling plate's, where
    // there is one: it is what touches the slab.
    const pre = new THREE.Box3().setFromObject(object).union(new THREE.Box3().setFromObject(canopy))
    const c = pre.getCenter(new THREE.Vector3())
    for (const mesh of [...object.children, ...canopy.children]) {
      mesh.geometry.translate(-c.x, -pre.max.y, -c.z)
      mesh.geometry.scale(0.001, 0.001, 0.001)
      mesh.geometry.computeBoundingBox()
    }

    // WHICH WING each mesh is, for a wing's own colour: the meshes of one wing
    // share its place in plan — Fly 8's edge strips are meshes of their own,
    // on their wing's centre — so they are grouped by it, and numbered the
    // same way every load. Then each wing's outline, to pick it on the ceiling
    // and to draw it in the editor; and its PLAN as a second set of UVs, which
    // a Statement Solution print is laid by (see "the prints").
    const groups = groupWings(wings)
    wings.forEach((m, i) => { m.userData.wingIndex = groups.index[i]; planUv1(m.geometry) })
    const outlines = wingOutlines(wings, groups.count)
    // Each wing's fitting — its round plate and the stack up to the rail —
    // so it turns with its wing, about where it meets the rail (lib/fittings).
    markFittings(object.children.filter((m) => !m.userData.flyWing), wings, outlines, 'wingIndex')

    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    const hasCanopy = canopy.children.length > 0
    const built = {
      id, size: entry.size, object, wings,
      // Where there is a ceiling plate, the rod runs from it to the top of
      // what hangs: `hangGap` is how far below the slab that top is drawn.
      canopy: hasCanopy ? canopy : null,
      hangGap: hasCanopy ? Math.max(0, -box.max.y) : 0,
      hangers: hangersOf(object, box),
      extent: { x: size.x, y: size.y, z: size.z },
      // How the cloth goes on, measured once here, in metres, off the wings'
      // own unwrap — see wingCrop.
      wingCrop: wingCrop(wings),
      wingCount: groups.count,
      outlines,
    }
    loaded.set(id, built)
    listeners.forEach((l) => l())
    return built
  })()

  coming.set(id, promise)
  promise.catch((e) => { console.warn('[fly]', e.message); coming.delete(id) })
  return promise
}

// ---------------------------------------------------------------------------
// the product
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// which wing is which
// ---------------------------------------------------------------------------

/**
 * The wing meshes grouped by their place in plan — within 5 cm is one wing —
 * and numbered along x, then z: { index: [wing of each mesh], count }. The
 * same numbers every load, since the file is the same file.
 */
export function groupWings(meshes, near = 0.05) {
  const centres = meshes.map((m) => {
    const b = m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox)
    return [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]
  })
  const groups = []
  const of = centres.map((c) => {
    let k = groups.findIndex((g) => Math.hypot(g[0] - c[0], g[1] - c[1]) < near)
    if (k < 0) { groups.push(c); k = groups.length - 1 }
    return k
  })
  const order = groups.map((c, i) => ({ c, i })).sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1])
  const renumber = new Map(order.map(({ i }, n) => [i, n]))
  return { index: of.map((g) => renumber.get(g)), count: groups.length }
}

/**
 * Each wing's outline in plan: { index, ring, y, centre }, the shape
 * pebbleOutlines gives a pebble, so the same ray test picks either (pebbleOnRay).
 */
export function wingOutlines(meshes, count) {
  const out = []
  for (let i = 0; i < count; i++) {
    const pts = []
    const pts3 = []
    let lo = Infinity
    let hi = -Infinity
    for (const m of meshes) {
      if (m.userData.wingIndex !== i) continue
      const pos = m.geometry.attributes.position
      const step = Math.max(1, Math.ceil(pos.count / 4000))
      for (let k = 0; k < pos.count; k += step) {
        pts.push([pos.getX(k), pos.getZ(k)])
        pts3.push([pos.getX(k), pos.getY(k), pos.getZ(k)])
      }
      lo = Math.min(lo, m.geometry.boundingBox.min.y)
      hi = Math.max(hi, m.geometry.boundingBox.max.y)
    }
    const ring = convexHull(pts)
    const xs = ring.map((q) => q[0])
    const zs = ring.map((q) => q[1])
    out.push({
      index: i, ring, y: (lo + hi) / 2,
      // its face as it hangs in the model — a Fly's wing leans 6.4° — so a
      // turn's slope from the ceiling counts it (lib/pieceTurns slopeOf)
      normal: planeNormal(pts3),
      centre: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2],
    })
  }
  return out
}

/** A wing's plan, in metres in the Fly's frame, as its second UVs (uv1). */
export function planUv1(geometry) {
  const pos = geometry.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i)
    uv[i * 2 + 1] = pos.getZ(i)
  }
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv, 2))
  return geometry
}

// ---------------------------------------------------------------------------
// the product
// ---------------------------------------------------------------------------

export function defaultFlyParams() {
  return {
    size: null,
    family: 'designer-textiles',
    colour: null,
    drop: FLY_DROP.default,
    rot: 0,
  }
}

export const emptyFlyParams = defaultFlyParams

const FLY_REQUIRED = [
  ['size', 'Size'],
  ['colour', 'Fabric'],
]
// With the Presets series chosen the fabric question is which preset — the
// same answer (a preset sets the colour), asked in its own word.
const FLY_REQUIRED_PRESET = [
  ['size', 'Size'],
  ['colour', 'Preset'],
]

/** What a Fly must answer, in panel order. See lib/gate.js. */
export const flyRequired = (p) => (p?.preset != null ? FLY_REQUIRED_PRESET : FLY_REQUIRED)

export function flyMissingFields(p) {
  return flyRequired(p).filter(([k]) => p?.[k] == null).map(([, label]) => label)
}

export const flyReadyToPlace = (p) => flyMissingFields(p).length === 0

/**
 * The series a Fly is faced in: Designer Textiles, its ten FB3 shades; and
 * Statement Solution, the collections supplied for the Fly and the Pebble.
 */
export const FLY_FAMILIES = ['designer-textiles', 'statement-solution']

/**
 * The series an ORDINARY Fly can wear — chosen in the panel, painted on, set
 * by a group's edit. Statement Solution is the PRESETS only, for now (see
 * PEBBLE_OWN_FAMILIES in lib/pebble.js): a Fly wears one of its textures only
 * as a preset (lib/flyPresets.js); one mixed by hand is reset (reconcileFly).
 */
export const FLY_OWN_FAMILIES = ['designer-textiles']

/**
 * What a Fly mixed by hand in Statement Solution is given instead — "reset
 * them to default fabric": Designer Textiles FB3_Neutral_11, as the Fly's
 * layouts are placed in.
 */
export const FLY_RESET_FINISH = Object.freeze({ family: 'designer-textiles', colour: 'FB3_Neutral_11' })

/**
 * What it comes in, in a series: the ten shades — each a swatch of its own
 * colour once the fabric map has loaded — or Statement Solution's textures.
 */
export const flyColours = (family = 'designer-textiles') => (family === 'statement-solution'
  ? COLOUR_FAMILIES['statement-solution']?.swatches ?? []
  : FLY_FABRICS.map((code) => ({ code, label: code, hex: panelFor(code)?.hex ?? '#c9c9c9' })))

/**
 * A finish by its code, with its series — in `family` only, or the first that
 * has it. Ask with the family where there is one: FB3_Blue_2 is one of the ten
 * AND in Circular Rhythm.
 */
export function flyColourOf(code, family = null) {
  if (code == null) return null
  for (const f of family ? [family] : FLY_FAMILIES) {
    const sw = flyColours(f).find((s) => s.code === code)
    if (sw) return { ...sw, family: f }
  }
  return null
}

/** Is a code one of a series', as far as is known yet? The list may not have loaded. */
function offered(code, family) {
  if (code == null) return false
  if (family === 'statement-solution') {
    return !flyColours(family).length || !!flyColourOf(code, family)
  }
  // Not ready and not a real key are different states, and only the second is a
  // reason to drop one: the textile map is fetched, so a spec loaded before it
  // lands must not have its fabric taken away.
  return textileReady() ? FLY_FABRICS.includes(code) && !!panelFor(code) : true
}

// ---------------------------------------------------------------------------
// one wing's own colour
// ---------------------------------------------------------------------------
//
// "Same like pebble": a wing can wear a colour of its own, as a pebble can —
// in the editor, off a plan of the wings, or with the paint tool, a left
// click for the wing under it and a right click for the whole Fly. Colour
// only. `wingOverrides` is keyed by the wing's number (wingIndex, the same
// wing every load) and holds only a colour that DIFFERS from the Fly's, in
// the Fly's own series; a new colour for the whole Fly clears them (store
// update), and so does a new series.

/** How many wings a Fly has: the number in its name — one for a single fly. */
export const flyWingCountOf = (p) => (p?.size === 8 ? 8 : p?.size === 1 ? 1 : 4)

// ---------------------------------------------------------------------------
// single flies, in batches
// ---------------------------------------------------------------------------
//
// Asked for: "the user will choose the single fly in the multiples of 6 and
// then he will place the fly one by one. if they doesnt place them in the
// number they have decided, nothing would be applied". Decided with the user:
//
//   - A SINGLE FLY is the Fly of size 1 (Fly-1.glb, built from "1 single
//     fly.fbx"): one wing on its own fitting.
//   - The brush says HOW MANY (`batch`): at least 6, then in twos — "the fly
//     model quantity should be minimum 6 and then it can increase by 2. so 6
//     8 10 12 ... are allowed" (it was sixes). Always even, so it halves:
//     half plain, half mirrored. Each click places one, all in the brush's
//     finish; the batch only counts once the last is down, and leaving
//     before then asks, then removes the ones placed (the store's flyBatch).
//   - Placed, they are SEPARATE flies — each moved, turned, hung and finished
//     on its own — but they stay a batch for deleting: one deleted takes its
//     batch with it, so a batch on a ceiling is always whole.

//   - THE CEILING'S TOTAL, NOT EVERY BATCH, IS AT LEAST 6: "lets say i have
//     put 6 and want to put 2 more, i dont want to remove the previous ones
//     ... so can we make it like the total on the ceiling should be minimum
//     6 (fly single) and if they are six or more, u can put them in multiples
//     of 2 starting from 2". So the FIRST batch is 6, 8, 10 ...; with 6 or
//     more on the ceiling, a batch is 2, 4, 6 ... (singleFlyBatchMin). Every
//     batch even, so the total stays even, and half of each is mirrored. A
//     delete that would leave 1 to 5 is refused — the store's removeMany.

export const SINGLE_FLY_MIN = 6
export const SINGLE_FLY_INC = 2
export const SINGLE_FLY_MAX = 48
/** The counts a FIRST batch may be: 6, 8 ... 48. */
export const SINGLE_FLY_COUNTS = Array.from({ length: (SINGLE_FLY_MAX - SINGLE_FLY_MIN) / SINGLE_FLY_INC + 1 }, (_, k) => SINGLE_FLY_MIN + k * SINGLE_FLY_INC)

/** The least a batch may be with `onCeiling` single flies placed already: 6 for the first, 2 once there are 6. */
export const singleFlyBatchMin = (onCeiling = 0) => (onCeiling >= SINGLE_FLY_MIN ? SINGLE_FLY_INC : SINGLE_FLY_MIN)

/**
 * A count as a batch may be: from `min` (6 for a first batch, 2 for one added
 * to 6 or more — singleFlyBatchMin) to 48, even — the nearest one; 6 for
 * nothing.
 */
export function singleFlyCount(n, min = SINGLE_FLY_MIN) {
  const v = Number(n)
  if (n == null || n === '' || !Number.isFinite(v)) return Math.max(min, SINGLE_FLY_MIN)
  const k = Math.round((Math.min(SINGLE_FLY_MAX, Math.max(min, v)) - min) / SINGLE_FLY_INC)
  return min + k * SINGLE_FLY_INC
}

/** The single flies on a ceiling: whole batches, not the one being placed (`placingId`). */
export const singleFliesOn = (items = [], placingId = null) =>
  items.filter((i) => i.type === 'fly' && isSingleFly(i.params) && (placingId == null || i.batchId !== placingId)).length

/** Is this the single fly? */
export const isSingleFly = (p) => p?.size === 1

/** A Fly's name: "Single fly", "Single fly · mirrored", "Fly 4", "Fly 8". */
export const flyName = (size, mirrored = false) => (size === 1 ? `Single fly${mirrored ? ' · mirrored' : ''}`
  : size != null ? `Fly ${size}` : 'Fly')

// HALF AND HALF: "if someone has chose 6 fly quantity, 3 of them would be
// mirrored, and 3 of them would be non mirrored". A placed single fly carries
// `mirrored: true` when it is the mirrored model; a batch places exactly half
// of each (store: placeAt and flyNext).

/**
 * The wire a single fly hangs on, across, in metres: "the suspension will be a
 * thin wire" — a 2 mm cable from its ceiling plate down to its fitting, where
 * a Fly set hangs on the 13 mm rods its own model draws.
 */
export const SINGLE_FLY_WIRE_M = 0.002

/** How many of each a batch of `total` places: half mirrored, half not. */
export const singleFlyHalf = (total) => Math.floor((total ?? SINGLE_FLY_MIN) / 2)

/** The colour one wing wears: its own, or the Fly's. */
export const flyColourAt = (p, index) => p?.wingOverrides?.[index]?.colour ?? p?.colour ?? null

/** A Fly's wings counted by colour, most first, the Fly's own first on a tie: [{ colour, n }]. */
export function flyMix(p) {
  const counts = new Map()
  for (let i = 0; i < flyWingCountOf(p); i++) {
    const c = flyColourAt(p, i)
    counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  return [...counts].map(([colour, n]) => ({ colour, n }))
    .sort((a, b) => b.n - a.n || (b.colour === p?.colour) - (a.colour === p?.colour) || String(a.colour).localeCompare(String(b.colour)))
}

/** Only real entries: a wing that exists, a colour of the Fly's series, not the Fly's own. */
function cleanWingOverrides(p, colour, family) {
  const out = {}
  const n = flyWingCountOf(p)
  for (const [k, ov] of Object.entries(p?.wingOverrides ?? {})) {
    const i = Number(k)
    if (!Number.isInteger(i) || i < 0 || i >= n) continue
    const c = ov?.colour
    if (c == null || c === colour || !offered(c, family)) continue
    out[i] = { colour: c }
  }
  return out
}

// ---------------------------------------------------------------------------
// presets
// ---------------------------------------------------------------------------
//
// A finished design, every wing's texture set — see lib/flyPresets.js. As the
// Pebble's (lib/pebble.js), `preset` is one of three things:
//   null      an ordinary Fly;
//   ''        the Presets series chosen, no preset yet (the brush only): no
//             colour, so the panel asks which preset, as it asks a fabric;
//   an id     THAT design, and LOCKED: whatever a change says about the
//             size, the series, the colour or any wing, it is given the
//             preset's again here. Every change to a Fly — the editor, a
//             group's edit, the paint tool, a document read back — comes
//             through this function, so the lock is one rule in one place.
// An ORDINARY Fly in Statement Solution — mixed by hand before the
// hand-picked textures were withdrawn, or wearing a preset since withdrawn —
// is reset to FLY_RESET_FINISH, its wings' own colours with it: the series is
// presets only, for now (FLY_OWN_FAMILIES).

/** Normalise a Fly spec — the Fly counterpart of reconcile(). */
export function reconcileFly(p = {}) {
  const preset = flyPresetFor(p.preset)
  if (preset) return { ...reconcileFlyOwn({ ...p, ...flyPresetFinish(preset) }), preset: preset.id }
  if (p.preset === '') {
    return { ...reconcileFlyOwn({ ...p, family: 'statement-solution', colour: null, wingOverrides: {} }), preset: '' }
  }
  // An ordinary Fly carries no `preset` at all, so a Fly saved before there
  // were presets reads back exactly as it was written — unless it was in
  // Statement Solution, which is presets only now: reset, as asked.
  const { preset: _none, ...own } = p
  // EXCEPT A SINGLE FLY IN ONE TEXTURE: the Fly's layout-preset designs are
  // single flies, each in the Statement Solution texture its picture names
  // ("make 2 custom preset for now in fly" — see the designs in
  // lib/presets.js). A single fly has one wing, so its texture is the whole
  // of its finish and nothing is mixed by hand.
  if (own.family === 'statement-solution' && !(own.size === 1 && own.colour != null)) {
    return reconcileFlyOwn({ ...own, ...FLY_RESET_FINISH, wingOverrides: {} })
  }
  return reconcileFlyOwn(own)
}

function reconcileFlyOwn(p = {}) {
  const size = flySizes().includes(p.size) ? p.size : null
  // The series asked for, or Designer Textiles, which every Fly was before
  // there was a choice; and a colour only of that series.
  const family = FLY_FAMILIES.includes(p.family) ? p.family : 'designer-textiles'
  const colour = offered(p.colour, family) ? p.colour : null
  // How many single flies the brush places — a single fly's only. See above.
  const { batch: _b, mirrored: _m, ...rest } = p
  // as low as a top-up may go (2): whether it may be that low here is the
  // ceiling's to say, and the store and the field ask it (singleFlyBatchMin)
  const batch = size === 1 ? singleFlyCount(p.batch, SINGLE_FLY_INC) : undefined
  return {
    ...rest,
    // One per click, whatever X × Y a Fly 4 or 8 left on the brush: the count
    // of single flies is `batch`, not a block.
    ...(batch != null ? { batch, cols: 1, rows: 1 } : {}),
    // The mirrored model — a single fly's only.
    ...(size === 1 && p.mirrored === true ? { mirrored: true } : {}),
    size,
    family,
    colour,
    wingOverrides: cleanWingOverrides({ ...p, size }, colour, family),
    // Each wing turned of its own (lib/pieceTurns), tidied to the size's wings.
    pieceTurns: cleanPieceTurns(p.pieceTurns, size == null ? null : flyWingCountOf({ size })),
    drop: Math.min(FLY_DROP.max, Math.max(FLY_DROP.min,
      Number.isFinite(p.drop) ? p.drop : FLY_DROP.default)),
    rot: FLY_ROTATIONS.includes(p.rot) ? p.rot : 0,
  }
}

/** Every angle a Fly can be saved at. Quarter turns: it is a rectangle. */
export const FLY_ROTATIONS = [0, 90, 180, 270]

/**
 * What a Fly occupies on the ceiling, in metres.
 *
 * From the model's measured plan when one is loaded, and from the manifest when
 * it is not — the manifest is read at boot and the model only when something
 * wears it, so a brush knows its own size before any geometry arrives.
 */
export function flyExtent(p) {
  const entry = p?.size != null ? flyFor(p.size) : null
  const x = entry?.plan?.x ?? 1.1
  const z = entry?.plan?.z ?? 1.1
  const turned = (p?.rot ?? 0) % 180 !== 0
  return { length: turned ? z : x, width: turned ? x : z }
}

/** The cells it takes up, at a given grid pitch. */
//
// UNTURNED, whatever p.rot says: footprint() turns a set's cells by its own
// rot, so cells turned here as well were turned twice. See pebbleCells.
export function flyCells(p, pitch) {
  const e = flyExtent({ ...p, rot: 0 })
  return {
    ci: Math.max(1, Math.round(e.length / pitch)),
    cj: Math.max(1, Math.round(e.width / pitch)),
  }
}

// How finely wingCrop looks for the place to put a seam: 1/512 of a repeat.
const SEAM_STEPS = 512
const SEAM_BINS = 2048

/**
 * The offset, along one axis of the map, whose seams cut the least wing.
 *
 * `spans` is each triangle's [min, max] along this axis with its area, `r` the
 * repeat. With the sheet repeating, its seams fall where `uv * r + offset` is a
 * whole number. A triangle is cut by a seam that falls strictly inside its
 * span, so each candidate offset costs the area of every triangle its seams
 * cut. Measured once along the axis (a sweep over SEAM_BINS bins), then summed
 * for each offset. Ties go to the offset that centres the wing on the sheet.
 */
function seamOffset(spans, r) {
  let lo = Infinity
  let hi = -Infinity
  for (const [a, b] of spans) { if (a < lo) lo = a; if (b > hi) hi = b }
  if (!(hi > lo)) return 0.5 - r * lo
  const bin = (x) => Math.min(SEAM_BINS - 1, Math.max(0, Math.floor(((x - lo) / (hi - lo)) * SEAM_BINS)))
  const cut = new Float64Array(SEAM_BINS + 1)
  for (const [a, b, area] of spans) {
    const b0 = bin(a)
    const b1 = bin(b)
    if (b1 > b0) { cut[b0 + 1] += area; cut[b1 + 1] -= area }
  }
  for (let j = 1; j <= SEAM_BINS; j++) cut[j] += cut[j - 1]
  const cost = (o) => {
    let sum = 0
    for (let k = Math.ceil(lo * r + o); k <= Math.floor(hi * r + o); k++) {
      const s = (k - o) / r
      if (s > lo && s < hi) sum += cut[bin(s)]
    }
    return sum
  }
  const centred = 0.5 - (r * (lo + hi)) / 2
  const away = (o) => Math.abs((((o - centred) % 1) + 1.5) % 1 - 0.5)
  let best = centred
  let bestCost = cost(centred)
  for (let i = 0; i < SEAM_STEPS; i++) {
    const o = i / SEAM_STEPS
    const c = cost(o)
    if (c < bestCost - 1e-12 || (Math.abs(c - bestCost) <= 1e-12 && away(o) < away(best))) { best = o; bestCost = c }
  }
  return best
}

/**
 * How a Fly's cloth goes on its wings, at TRUE SCALE: the repeat and offset,
 * measured off the wings themselves.
 *
 * Reported: "in fly, designer textile, the textures are appearing bigger than
 * what we want them to be". The crop assumed one unit of the wing's UVs was one
 * wing, 456 x 585 mm, and laid that much cloth over it. But the unwrap the
 * model came with draws a wing at about 1.77 m to one unit — its two faces,
 * 595 x 545 mm each, in corners of the square and its edges in strips round the
 * rest — so the cloth was stretched 3.4 times. The unwrap itself is good: even
 * across the whole wing, and it follows the wing's bend.
 *
 * SCALE: metres of wing per unit of UV, sqrt(surface / UV area) over every wing
 * triangle; the unwrap is even, so one number serves the whole wing. One unit
 * of u then takes that much of the sheet's 2.8 m side (the sheet arrives turned
 * a quarter, so its canvas X is the 2800 mm side) and one of v that much of the
 * 1.2 m side.
 *
 * THE SEAM: 1.77 m is more than the sheet's 1.2 m, so across it the sheet
 * repeats once. Where is chosen, by seamOffset. For these files that puts it in
 * the gap between the two faces, so neither face is cut, and only the 5-10 mm
 * edge strips cross it. Along the 2.8 m side the wing fits whole, centred.
 *
 * Every wing takes the SAME crop. They are separate objects on separate arms,
 * so there is no seam between them for a varied crop to hide, and a varied one
 * would only make four wings of one product look like four pieces of cloth.
 *
 * Null for wings with no UVs, and the wings then keep their flat colour.
 */
export function wingCrop(wings, sheet = TEXTILE_SHEET) {
  const spans = [[], []]
  let area = 0
  let uvArea = 0
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (const m of wings ?? []) {
    const g = m.geometry
    const pos = g?.attributes?.position
    const uv = g?.attributes?.uv
    if (!pos || !uv) continue
    const at = (k) => (g.index ? g.index.getX(k) : k)
    const n = g.index ? g.index.count : pos.count
    for (let t = 0; t + 2 < n; t += 3) {
      const i0 = at(t)
      const i1 = at(t + 1)
      const i2 = at(t + 2)
      a.fromBufferAttribute(pos, i0)
      b.fromBufferAttribute(pos, i1).sub(a)
      c.fromBufferAttribute(pos, i2).sub(a)
      const A = b.cross(c).length() / 2
      const u0 = uv.getX(i0); const u1 = uv.getX(i1); const u2 = uv.getX(i2)
      const v0 = uv.getY(i0); const v1 = uv.getY(i1); const v2 = uv.getY(i2)
      area += A
      uvArea += Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) / 2
      spans[0].push([Math.min(u0, u1, u2), Math.max(u0, u1, u2), A])
      spans[1].push([Math.min(v0, v1, v2), Math.max(v0, v1, v2), A])
    }
  }
  if (!(uvArea > 0) || !(area > 0)) return null
  const scale = Math.sqrt(area / uvArea)
  const repeat = [scale / sheet.h, scale / sheet.w]
  return { scale, repeat, offset: [seamOffset(spans[0], repeat[0]), seamOffset(spans[1], repeat[1])] }
}

/**
 * A fabric face for a Fly's wings, at TRUE SCALE, from the crop wingCrop
 * measured: the same 1200 x 2800 mm sheet a baffle fin is a strip of and a
 * cloud is a patch of, so a Fly in FB3 Rust 4 matches a baffle in it.
 *
 * The sheet's own texture repeats (RepeatWrapping, see loadTextileSheet), which
 * is what lets the crop run past its 1.2 m side.
 */
export async function flyWingTexture(key, crop) {
  if (!crop) return null
  const sheet = await loadTextileSheet(key)
  if (!sheet) return null
  // Cloned so this Fly holds its own crop; a clone shares its Source, so every
  // Fly wearing one fabric is still a single upload.
  const tex = sheet.tex.clone()
  tex.repeat.set(crop.repeat[0], crop.repeat[1])
  tex.offset.set(crop.offset[0], crop.offset[1])
  tex.needsUpdate = true
  return tex
}

/** Is this spec faced in photographed cloth? Always, for now — but asked. */
export const flyIsFabric = (p) => COLOUR_FAMILIES[p?.family]?.sheet === true

// ---------------------------------------------------------------------------
// the prints
// ---------------------------------------------------------------------------
//
// A Statement Solution PRINT is a picture of one piece of felt, so on a Fly it
// goes on each wing alone, as on a Pebble each pebble: by the wing's plan (its
// second UVs, planUv1), centred on the wing, all wings at one scale — the
// square as wide as the widest wing is across, so a wing shows the picture
// whole. A Statement FABRIC goes on as the FB3 cloth does, by wingCrop: it is
// the same kind of 1200 x 2800 mm sheet, built turned a quarter as the textile
// sheets are turned.

/** The side of a print's square, in metres: the widest wing's widest span. */
export function wingPrintSide(outlines) {
  let side = 0
  for (const o of outlines ?? []) {
    const xs = o.ring.map((q) => q[0])
    const zs = o.ring.map((q) => q[1])
    side = Math.max(side, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
  }
  return side || 0.6
}

/**
 * A Statement Solution face for ONE wing: a fabric cut by the wings' crop, or
 * a print laid on this wing's plan. A clone of the shared texture. Null when
 * there is nothing to lay.
 */
export async function flyStatementTexture(key, crop, outline, side) {
  const t = statementTexture(key)
  const base = await loadStatementTexture(key)
  if (!t || !base) return null
  const tex = base.clone()
  if (t.kind === 'print' && outline) {
    tex.channel = 1
    tex.repeat.set(1 / side, 1 / side)
    tex.offset.set(0.5 - outline.centre[0] / side, 0.5 - outline.centre[1] / side)
  } else {
    if (!crop) return null
    tex.repeat.set(crop.repeat[0], crop.repeat[1])
    tex.offset.set(crop.offset[0], crop.offset[1])
  }
  tex.needsUpdate = true
  return tex
}
