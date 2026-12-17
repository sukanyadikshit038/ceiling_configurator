// Pebble: eight felt pebbles hung from two rails, placed as one unit.
//
// The fifth product, and asked for as "like fly": one fixed assembly that is
// placed, turned, raised and coloured as a whole — no sizes to choose, no
// shapes, no field to lay out. What it is, measured off the supplied model:
//
//   2,207 x 1,100 mm in plan once squared to the grid (the model is drawn
//   turned 5° — see pebbleYawOf), 370 mm deep, hung from four fixings
//   eight pebbles, four large (about 660 x 452 to 571 x 587) and four small
//   (about 461 x 495 to 503 x 450), each a domed shell above and below a
//   flat 5 mm core of two 2.5 mm boards — see "the white edge" below
//   two 2,093 mm rails, eight 120 mm threaded rods, and their fittings
//
// IT LOADS THE SIMPLIFIED BUILD — scripts/build-pebble.mjs, 3,884,326 triangles
// down to 511,188 with no surface moved more than 0.1 mm and the panels
// untouched. The supplied FBX is the fallback, as Fly's is.
//
// The finish was Solid Coloured PET, the plain colours the PET baffles come in
// — decided with the user. One colour for the whole Pebble, and since then one
// of its own for any pebble given one (see "one pebble's own colour" below).
// Then the Fly's cloth as well: "in fly series, there are some textures, can
// you apply the same textures for pebbles too" — Designer Textiles, the ten
// FB3 shades the Fly is offered in, as a second series. The panels' own UVs are
// the exporter's, not anything a picture could be laid on, so the loader lays
// new ones: the cloth flat across the Pebble at true scale (see "the cloth").
// Then Statement Solution, supplied for the Pebble: fourteen collections of a
// print and its plain fabrics, the third series (lib/pebbleStatement.js). Its
// fabrics go on as the cloth does; its prints one to a pebble (see "the
// prints").

import * as THREE from 'three'
import { cleanPieceTurns, planeNormal } from './pieceTurns.js'
import { COLOUR_FAMILIES, CLOUD_HARDWARE_FINISH, EDGE_FINISH } from './catalog.js'
import { catalogUrl, modelUrl } from './assets.js'
import { hangersOf, FLY_FABRICS } from './fly.js'
import { TEXTILE_SHEET, loadTextileSheet, panelFor } from './textiles.js'
import { loadStatementTexture, statementTexture } from './pebbleStatement.js'
import { convexHull, insideConvex } from './hull.js'
import { markFittings } from './fittings.js'
import { pebblePresetFor, presetFinish, PRESET_MODELS } from './pebblePresets.js'

/**
 * How far a Pebble hangs below the slab, in metres — to the top of the assembly.
 * Fly's range and default: the two are the same kind of thing, a rigid
 * assembly a third of a metre deep, and hung side by side they should line up.
 */
export const PEBBLE_DROP = { min: 0.05, max: 2, default: 0.35 }

/** How far under the top a fixing may stop and still be hung from. See hangersOf. */
export const PEBBLE_HANG_SLACK_M = 0.005

/**
 * HUNG ON WIRE: the Fly designs' models (the Flower and the 2 and 3
 * Formations, `hanging: 'wire'` in PRESET_MODELS) — "the suspensions are too
 * thick in all the sets we did, they are suppose to be a wire". A hanger is
 * drawn as thick as the widest fitting at its place, and theirs is a 50 mm
 * ceiling plate (they are made to fix straight to the slab), so hung lower
 * each stood on a 50 mm post. Theirs are 2 mm steel wire instead, from the
 * same places — the Pebble's own 13 mm threaded rods are unchanged.
 */
export const PEBBLE_WIRE_M = 0.002

/** Hangers as wire: the same places, each PEBBLE_WIRE_M across. */
export const wireHangers = (hangers) => hangers.map((h) => ({ ...h, w: PEBBLE_WIRE_M, d: PEBBLE_WIRE_M, wire: true }))

/** Filled by loadPebbleManifest(). A live array, like FLY_MODELS. */
export const PEBBLE_MODELS = []

export const pebbleFor = (id) => PEBBLE_MODELS.find((m) => m.id === id) ?? null

/**
 * Whether a model is worn only by presets (PRESET_MODELS in
 * lib/pebblePresets.js) — the Flower — and so never by a new Pebble or an
 * ordinary one.
 */
export const presetOnlyModel = (id) => PRESET_MODELS[id]?.presetOnly === true

/**
 * The model a new Pebble wears: the first that is not a preset's alone. The
 * Pebble is the one there is, so it is not a question — the shape IS the
 * product — but it is still recorded, so a second model added later does not
 * quietly change the ones already placed. The Flower sorts before it, and is
 * never the answer.
 */
export const defaultPebbleModel = () => PEBBLE_MODELS.find((m) => !presetOnlyModel(m.id))?.id ?? null

/** Adopt a parsed manifest. Split from the fetch so Node can drive it too. */
export function applyPebbleManifest(list) {
  PEBBLE_MODELS.length = 0
  for (const m of Array.isArray(list) ? list : []) PEBBLE_MODELS.push(m)
  return PEBBLE_MODELS.length
}

export async function loadPebbleManifest() {
  try {
    const res = await fetch(catalogUrl('models'), { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    return applyPebbleManifest((await res.json()).pebble)
  } catch (e) {
    console.warn('Pebble models unavailable:', e.message)
    return 0
  }
}

// ---------------------------------------------------------------------------
// what is a pebble, in the file
// ---------------------------------------------------------------------------

/**
 * A pebble PANEL, not hardware, from its size in millimetres: flat, and at
 * least 300 mm across both ways. The smallest panel is 461 x 495; the widest
 * fitting is the 195 mm rail section. Only asked of the supplied FBX — the
 * simplified build carries the answer as `userData.pebblePanel`.
 */
export const isPebblePanel = (sizeMm) =>
  Math.min(sizeMm.x, sizeMm.z) >= 300 && sizeMm.y <= 40

/**
 * How far the model is turned in plan, in radians: the angle its rails run at
 * to x, read off the longest part that is not a pebble, and folded to the
 * nearest quarter turn. Turning the model by it (rotateY) squares it to x.
 *
 * Asked for as "the pebble model is kinda tilted, can we straighten it". The
 * supplied model is drawn turned 5.01° about the vertical — both 2,093 mm rails
 * at 5.01° to x, the 605 mm cross pieces at -85.03° — so on the grid it sat
 * askew, and its box was the box of a turned assembly. Read off the geometry
 * rather than written down, so a file drawn square needs no turn and gets none.
 *
 * About the vertical only: six of the eight pebbles are level to a hundredth
 * of a degree (two lean 0.39° and 1.18°, as drawn), and the rails' 0.125° fall
 * along their length levelled would tilt those six instead.
 *
 * Asked of the loader's group (each part's geometry already in place) and of
 * the manifest builder's file as loaded (parts placed by their matrices), so
 * the two measure the same Pebble.
 *
 * ONLY A RAIL squares a model: the longest part that is not a pebble has to be
 * PEBBLE_RAIL_MIN_MM long in plan (the Pebble's are 2,093). The Flower has
 * no rail — its longest fitting is 175 mm across in plan, set at its wing's
 * angle — and squared by that it would be turned by the fitting's angle, for
 * nothing. No rail, no turn.
 *
 * AND ONLY A STRAIGHT ONE: Large Round's rail is a 2.9 m circle — long enough,
 * but with no direction to square by, and squared by its surface's major axis
 * it was turned by whatever that came out as (3,489 x 3,457 became 3,479 x
 * 3,477). So the rail's surface has to lie along one line: spread at least
 * PEBBLE_RAIL_STRETCH times as far along its major axis as across it (the
 * Pebble's rail, ten times; a circle, once).
 */
export const PEBBLE_RAIL_MIN_MM = 1000
export const PEBBLE_RAIL_STRETCH = 4
export function pebbleYawOf(root) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  let rail = null
  let longest = 0
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    box.setFromObject(o, true).getSize(size)
    const panel = typeof o.userData?.pebblePanel === 'boolean' ? o.userData.pebblePanel : isPebblePanel(size)
    if (panel) return
    const along = Math.hypot(size.x, size.z)
    if (along > longest) { longest = along; rail = o }
  })
  if (!rail || longest < PEBBLE_RAIL_MIN_MM) return 0
  // The rail's long axis in plan: the major axis of how its SURFACE spreads —
  // each triangle's middle, weighted by its area. Not its vertices: the
  // simplified build packs them where the surface turns, and counted one for
  // one they read 5.014° where the supplied file's evenly meshed rail reads
  // 5.000°.
  const pos = rail.geometry.attributes.position
  const idx = rail.geometry.index
  const tri = idx ? idx.count / 3 : pos.count / 3
  const at = (k) => (idx ? idx.getX(k) : k)
  const a0 = new THREE.Vector3()
  const b0 = new THREE.Vector3()
  const c0 = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const mids = []
  let total = 0
  let mx = 0
  let mz = 0
  for (let t = 0; t < tri; t++) {
    a0.fromBufferAttribute(pos, at(3 * t)).applyMatrix4(rail.matrixWorld)
    b0.fromBufferAttribute(pos, at(3 * t + 1)).applyMatrix4(rail.matrixWorld)
    c0.fromBufferAttribute(pos, at(3 * t + 2)).applyMatrix4(rail.matrixWorld)
    const w = ab.subVectors(b0, a0).cross(ac.subVectors(c0, a0)).length() / 2
    if (!w) continue
    const x = (a0.x + b0.x + c0.x) / 3
    const z = (a0.z + b0.z + c0.z) / 3
    mids.push(x, z, w)
    total += w; mx += w * x; mz += w * z
  }
  if (!total) return 0
  mx /= total
  mz /= total
  let xx = 0
  let zz = 0
  let xz = 0
  for (let i = 0; i < mids.length; i += 3) {
    const dx = mids[i] - mx
    const dz = mids[i + 1] - mz
    const w = mids[i + 2]
    xx += w * dx * dx; zz += w * dz * dz; xz += w * dx * dz
  }
  // How far it spreads along its major axis against across it: the square
  // root of the ratio of the spread's two principal values.
  const mean = (xx + zz) / 2
  const dev = Math.sqrt(((xx - zz) / 2) ** 2 + xz ** 2)
  if (mean - dev <= 0 ? false : Math.sqrt((mean + dev) / (mean - dev)) < PEBBLE_RAIL_STRETCH) return 0
  let a = 0.5 * Math.atan2(2 * xz, xx - zz)
  // To the nearest quarter turn: rails along z are as square as rails along x.
  while (a > Math.PI / 4) a -= Math.PI / 2
  while (a < -Math.PI / 4) a += Math.PI / 2
  return a
}

// ---------------------------------------------------------------------------
// the white edge
// ---------------------------------------------------------------------------
//
// Asked for: "if only the edges can be painted white, the edges of each panel,
// edge meaning the surface of the panel we see if we look from the side" —
// and, of the two edges there are, "5mm band".
//
// A pebble, measured off the file, is six parts stacked, top to bottom: a
// domed shell, a zero-thickness sheet, two flat 2.5 mm boards, another sheet,
// and a deeper domed shell. The shells taper to nothing at the rim, so seen
// side on a pebble is a lens. The ONE surface that faces sideways is the side
// wall of the two boards: a 5 mm band round the pebble's middle, standing
// about 9 mm proud of the shells. That band is the edge.
//
// It is not a part of its own — it belongs to the boards, the same solids as
// their faces — and the file has one material for all 188 parts. But it meets
// the boards' faces at a hard 90 degree corner, its triangles point out
// sideways and share no vertex with a face: so it is told apart exactly,
// by which way each triangle faces, with nothing to tune. The shells' own
// curve never comes close (their steepest slope is far from vertical), so a
// shell keeps its colour right down to the band.

/**
 * The colour the edge band is painted: soft white, as every cloud's edges are
 * (EDGE_FINISH). It was pure white until "the edge lining and edges of all
 * the clouds and pebble are to be soft white".
 */
export const PEBBLE_EDGE_COLOUR = EDGE_FINISH.hex

/**
 * A triangle is EDGE when its normal is within this of horizontal: |n.y| below
 * it. Measured on both supplied files: every band triangle is at 0.113 or
 * less (the band is a curved wall cut into slivers, so not all of them are
 * dead square), and every other panel triangle — shells, sheets, board faces —
 * is at 0.922 or more. Nothing lies between, so any cut from about 0.15 to 0.9
 * gives the same split; 0.2 sits well clear of the band.
 */
export const PEBBLE_EDGE_MAX_NY = 0.2

/** A geometry holding only what `index` names, with every attribute. */
function subsetOf(g, index) {
  const remap = new Map()
  const idx = new Uint32Array(index.length)
  for (let i = 0; i < index.length; i++) {
    let to = remap.get(index[i])
    if (to === undefined) { to = remap.size; remap.set(index[i], to) }
    idx[i] = to
  }
  const out = new THREE.BufferGeometry()
  for (const k of Object.keys(g.attributes)) {
    const src = g.attributes[k]
    const dst = new Float32Array(remap.size * src.itemSize)
    for (const [from, to] of remap) for (let c = 0; c < src.itemSize; c++) dst[to * src.itemSize + c] = src.getComponent(from, c)
    out.setAttribute(k, new THREE.BufferAttribute(dst, src.itemSize))
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

/**
 * A pebble panel's geometry split into its FACE and its EDGE band, by which
 * way each triangle faces. In the panel's own frame, which is the file's: the
 * Pebble hangs flat, so a panel's faces point up or down. `edge` is null for
 * every part but the boards. Every triangle goes to exactly one of the two.
 */
export function splitPebbleEdge(geometry) {
  const pos = geometry.attributes.position
  const index = geometry.index ? geometry.index.array : Array.from({ length: pos.count }, (_, i) => i)
  const face = []
  const edge = []
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3()
  for (let t = 0; t < index.length; t += 3) {
    a.fromBufferAttribute(pos, index[t]); b.fromBufferAttribute(pos, index[t + 1]); c.fromBufferAttribute(pos, index[t + 2])
    const n = b.sub(a).cross(c.sub(a))
    const len = n.length()
    // A degenerate triangle has no facing; it stays with the face, where it was.
    const to = len > 0 && Math.abs(n.y / len) < PEBBLE_EDGE_MAX_NY ? edge : face
    to.push(index[t], index[t + 1], index[t + 2])
  }
  if (!edge.length) return { face: geometry, edge: null }
  return { face: subsetOf(geometry, face), edge: subsetOf(geometry, edge) }
}

/**
 * A Pebble model's id, from its file name: "Pebble 3D Model.fbx", "Pebble.fbx"
 * and "Pebble.glb" are all the Pebble. Shared by the build and the manifest.
 */
export function pebbleNameOf(file) {
  const base = String(file).replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
  const name = base.replace(/\s*3d model\s*/i, '').trim() || 'Pebble'
  return { name, id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }
}

/**
 * When two files are the same Pebble, the NEWER one. A replacement is dropped
 * in beside the file it replaces — "i have added a new 3d model cause
 * something was broken in the original one" — and both say "Pebble". Two
 * entries with one id would leave the app on whichever sorted first, which was
 * the broken one. Takes [{ file, mtimeMs }]; returns the files kept and the
 * files passed over, each with what it lost to.
 */
export function newestPebbleFiles(entries) {
  const best = new Map()
  for (const e of entries) {
    const { id } = pebbleNameOf(e.file)
    const was = best.get(id)
    if (!was || e.mtimeMs > was.mtimeMs) best.set(id, e)
  }
  const kept = [...best.values()].map((e) => e.file).sort()
  const skipped = entries.filter((e) => !kept.includes(e.file))
    .map((e) => ({ file: e.file, for: best.get(pebbleNameOf(e.file).id).file }))
  return { kept, skipped }
}

/**
 * Which pebble each panel mesh belongs to, from the centres of their plans.
 *
 * A pebble is several meshes — a skin each side, an edge band, a face — and
 * they share a centre to within a few millimetres, where two pebbles are never
 * closer than about 400. So the meshes within PEBBLE_GROUP_M of a group's first
 * centre are one pebble. Numbered across the assembly, x then z, so pebble 3 is
 * the same pebble every load. Returns an index per centre, and the count.
 */
export const PEBBLE_GROUP_M = 0.1
export function pebbleGroups(centres, near = PEBBLE_GROUP_M) {
  const groups = []
  const of = centres.map(([x, z]) => {
    let g = groups.findIndex((c) => Math.hypot(c[0] - x, c[1] - z) <= near)
    if (g < 0) { groups.push([x, z]); g = groups.length - 1 }
    return g
  })
  const order = groups.map((c, i) => ({ c, i }))
    .sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1])
  const renumber = new Map(order.map(({ i }, n) => [i, n]))
  return { index: of.map((g) => renumber.get(g)), count: groups.length }
}

/**
 * Each pebble's outline in plan: { index, ring: [[x, z], …], y, centre }, in
 * the Pebble's own frame (metres, top at y = 0). `meshes` carry their
 * `pebbleIndex` and a computed bounding box.
 */
export function pebbleOutlines(meshes, count) {
  const out = []
  for (let i = 0; i < count; i++) {
    const pts = []
    const pts3 = []
    let lo = Infinity
    let hi = -Infinity
    for (const m of meshes) {
      if (m.userData.pebbleIndex !== i) continue
      const pos = m.geometry.attributes.position
      const step = Math.max(1, Math.ceil(pos.count / 4000))
      for (let k = 0; k < pos.count; k += step) {
        pts.push([pos.getX(k), pos.getZ(k)])
        pts3.push([pos.getX(k), pos.getY(k), pos.getZ(k)])
      }
      lo = Math.min(lo, m.geometry.boundingBox.min.y)
      hi = Math.max(hi, m.geometry.boundingBox.max.y)
    }
    // NOT tidied with simplifyRing: it drops points one at a time against
    // the chord left by the last, so on a curve the error adds up — a pebble
    // came out a five-sided stone. The hull of a few thousand points is a
    // couple of hundred, which is nothing to draw or to test a point against.
    const ring = convexHull(pts)
    const xs = ring.map((q) => q[0])
    const zs = ring.map((q) => q[1])
    out.push({
      index: i,
      ring,
      y: (lo + hi) / 2,
      // its face as it hangs in the model — a Fly's wing leans 6.4° — so a
      // turn's slope from the ceiling counts it (lib/pieceTurns slopeOf)
      normal: planeNormal(pts3),
      centre: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2],
    })
  }
  return out
}

/**
 * A point of the Pebble's plan as the editor draws it: turned as the Pebble
 * is placed (`rot`, degrees, the way three.js turns PebbleSet's group), then
 * SEEN FROM BELOW AS THE ROOM SEES IT — x as it is, the front (+z) at the
 * top, since looking up at a ceiling what is overhead is high in the view.
 * Measured against the Home view on the real model; see PebblePicker.
 * Returns [x, y] for an SVG, y down.
 */
export function pebblePlanPoint([x, z], rot = 0) {
  const t = (rot * Math.PI) / 180
  const xr = x * Math.cos(t) + z * Math.sin(t)
  const zr = -x * Math.sin(t) + z * Math.cos(t)
  return [xr, -zr]
}

/**
 * Which pebble a ray meets first — origin `o` and direction `d` in the
 * Pebble's own frame — or null over a gap, a rail or nothing. Each pebble is
 * met at its own middle height, so a pebble hung a little lower than its
 * neighbour is still the one under the pointer. Pure: the scene hands it the
 * pointer's ray already turned into the Pebble's frame.
 */
export function pebbleOnRay(outlines, o, d) {
  let best = null
  let bestT = Infinity
  if (Math.abs(d[1]) < 1e-9) return null
  for (const ol of outlines ?? []) {
    const t = (ol.y - o[1]) / d[1]
    if (t < 0 || t >= bestT) continue
    if (insideConvex(ol.ring, o[0] + d[0] * t, o[2] + d[2] * t)) { best = ol.index; bestT = t }
  }
  return best
}

// ---------------------------------------------------------------------------
// loading
// ---------------------------------------------------------------------------

const loaded = new Map()   // model id -> built pebble
const coming = new Map()   // model id -> promise
const listeners = new Set()

export function subscribePebbleModel(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const pebbleModel = (id) => loaded.get(id) ?? null

/**
 * One material for every part that is not a pebble, whatever the file shipped:
 * the file has ONE material for everything, "Material #25", so keeping it would
 * finish the frame in the panels' colour. Steel, as Fly's and the clouds' is.
 */
const HARDWARE_MAT = new THREE.MeshStandardMaterial({
  name: 'PebbleHardware',
  color: new THREE.Color(CLOUD_HARDWARE_FINISH.hex),
  roughness: CLOUD_HARDWARE_FINISH.roughness,
  metalness: CLOUD_HARDWARE_FINISH.metalness,
})

/**
 * Load one Pebble, normalised the way Fly is: centred in X/Z, the top of the
 * assembly at y = 0 so it hangs off the ceiling plane, in metres.
 *
 * The panels are tagged `pebblePanel`, and each with the pebble it belongs to
 * (`pebbleIndex`) — the DXF export outlines a pebble, not each of the meshes
 * it is built from. Each board's edge band is a mesh of its own, tagged
 * `pebbleEdge` as well, so it can be painted white — see splitPebbleEdge. The
 * geometry is cloned ONCE here and shared by every placed Pebble.
 */
export function loadPebbleModel(id) {
  const entry = pebbleFor(id)
  if (!entry) return Promise.resolve(null)
  if (coming.has(id)) return coming.get(id)

  const promise = (async () => {
    const res = await fetch(modelUrl(entry.file))
    if (!res.ok) throw new Error(`${res.status} loading ${entry.file}`)
    const buf = await res.arrayBuffer()
    let root
    if (/\.glb$/i.test(entry.file)) {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
      root = (await new Promise((ok, fail) => { new GLTFLoader().parse(buf, '', ok, fail) })).scene
    } else {
      const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
      root = new FBXLoader().parse(buf, '')
    }
    root.updateMatrixWorld(true)

    const object = new THREE.Group()
    object.name = 'Pebble'
    const panels = []
    const source = []
    root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) source.push(o) })

    const add = (g, name, isPanel, isEdge) => {
      const mesh = new THREE.Mesh(g, isPanel ? new THREE.MeshStandardMaterial() : HARDWARE_MAT)
      mesh.name = name
      mesh.raycast = () => {}
      mesh.userData.pebblePanel = isPanel
      mesh.userData.pebbleEdge = isEdge
      object.add(mesh)
      if (isPanel) panels.push(mesh)
    }
    for (const o of source) {
      const g = o.geometry.clone()
      g.applyMatrix4(o.matrixWorld)
      g.computeBoundingBox()
      // The simplified build says which, edge band split off already; the
      // supplied file has to be measured, and its band split here.
      if (typeof o.userData?.pebblePanel === 'boolean') {
        add(g, o.name, o.userData.pebblePanel, o.userData.pebbleEdge === true)
        continue
      }
      if (!isPebblePanel(g.boundingBox.getSize(new THREE.Vector3()))) { add(g, o.name, false, false); continue }
      const { face, edge } = splitPebbleEdge(g)
      add(face, o.name, true, false)
      if (edge) add(edge, `${o.name} edge`, true, true)
    }
    if (!panels.length) throw new Error(`no pebble panels in ${entry.file}`)

    // SQUARE TO THE GRID first — the supplied model is drawn turned 5° in
    // plan; see pebbleYawOf. Before the centring, so the box it is centred on
    // is the box of the straightened Pebble.
    const yaw = pebbleYawOf(object)
    if (yaw) for (const mesh of object.children) mesh.geometry.rotateY(yaw)

    // Centre in plan and put the TOP at y = 0, in metres. The file is drawn in
    // millimetres about 9 m, 3 m and 13 m from its origin.
    const pre = new THREE.Box3().setFromObject(object)
    const c = pre.getCenter(new THREE.Vector3())
    for (const mesh of object.children) {
      mesh.geometry.translate(-c.x, -pre.max.y, -c.z)
      mesh.geometry.scale(0.001, 0.001, 0.001)
      mesh.geometry.computeBoundingBox()
    }
    // The cloth's UVs, in the Pebble's own frame now it is square and in
    // metres — see "the cloth". Not the edge band's: that stays white.
    for (const mesh of panels) if (!mesh.userData.pebbleEdge) planUv(mesh.geometry)

    const centres = panels.map((m) => {
      const pc = m.geometry.boundingBox.getCenter(new THREE.Vector3())
      return [pc.x, pc.z]
    })
    const groups = pebbleGroups(centres)
    panels.forEach((m, i) => { m.userData.pebbleIndex = groups.index[i] })

    // EACH PEBBLE'S OUTLINE in plan, in the Pebble's own frame: to tell which
    // pebble the pointer is over (pebbleOnRay) and to draw the eight in the
    // editor. The hull of its meshes' points — thinned to a few thousand a
    // mesh, which moves the hull by well under a millimetre — at the height
    // of its middle, where the pointer's ray is met. See pebbleOutlines.
    const outlines = pebbleOutlines(panels, groups.count)
    // Each pebble's fitting — its round plate and the stack up to the rail —
    // so it turns with its pebble, about where it meets the rail (lib/fittings).
    markFittings(object.children.filter((m) => !m.userData.pebblePanel), panels, outlines, 'pebbleIndex')

    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    const built = {
      id, object, panels, outlines,
      pebbles: groups.count,
      // 5 mm of slack: the two rails' fixings are modelled 2.8 mm apart in
      // height, and at the Fly's 2 mm only one pair counted — two rods drawn
      // to the slab, and the other two fixings hanging from nothing.
      hangers: PRESET_MODELS[id]?.hanging === 'wire'
        ? wireHangers(hangersOf(object, box, PEBBLE_HANG_SLACK_M))
        : hangersOf(object, box, PEBBLE_HANG_SLACK_M),
      extent: { x: size.x, y: size.y, z: size.z },
    }
    loaded.set(id, built)
    listeners.forEach((l) => l())
    return built
  })()

  coming.set(id, promise)
  promise.catch((e) => { console.warn('[pebble]', e.message); coming.delete(id) })
  return promise
}

// ---------------------------------------------------------------------------
// the product
// ---------------------------------------------------------------------------

/**
 * The series a Pebble is finished in: Designer Textiles, the Fly's cloth; and
 * Statement Solution, the collections supplied for it. NO SOLID PET: "in
 * pebble, no solid pet". It was first, the range the PET baffles come in; a
 * Pebble saved in it opens in Designer Textiles (PEBBLE_RESET_FINISH).
 */
export const PEBBLE_FAMILIES = ['designer-textiles', 'statement-solution']

/**
 * The series an ORDINARY Pebble can wear — chosen in the panel, painted on,
 * set by a group's edit. Statement Solution is not among them: it is the
 * PRESETS only, for now — asked for: "put them all under statement solutions
 * … the finishes we already have in statement solutions — we dont want that
 * for now". A Pebble wears a Statement Solution texture only as a preset
 * (lib/pebblePresets.js); one mixed by hand is reset (reconcilePebble).
 */
export const PEBBLE_OWN_FAMILIES = ['designer-textiles']

/**
 * What a Pebble mixed by hand in Statement Solution — saved before the
 * hand-picked textures were withdrawn — is given instead, as the user chose:
 * "reset them to default fabric". It was Solid PET Dune; with no PET on a
 * Pebble now, the first of the Fly's ten Designer Textile shades — and a
 * Pebble saved in PET is given it too.
 */
export const PEBBLE_RESET_FINISH = Object.freeze({ family: 'designer-textiles', colour: FLY_FABRICS[0] })

/**
 * Its Designer Textiles are the FLY'S — the ten FB3 shades, not all 275: asked
 * for as the Fly's textures, and these ten are on disk, so a Pebble in one
 * reads it from there as a Fly does.
 */
export const PEBBLE_FABRICS = FLY_FABRICS

/**
 * What it comes in, in a series: the PET colours; the ten shades — each a
 * swatch of its fabric's own colour, as the Fly's picker shows them, until the
 * fabric map has loaded and it is known; or Statement Solution's textures,
 * once its manifest has.
 */
export const pebbleColours = (family = 'designer-textiles') => (family === 'designer-textiles'
  ? PEBBLE_FABRICS.map((code) => ({ code, label: code, hex: panelFor(code)?.hex ?? '#8a8a8a' }))
  : family === 'statement-solution'
    ? COLOUR_FAMILIES['statement-solution']?.swatches ?? []
    : COLOUR_FAMILIES['pet-solid']?.swatches ?? [])

/**
 * A finish by its code, with the series it is in — in `family` only, or the
 * first series that has it. ASK WITH THE FAMILY where there is one: the codes
 * do meet now — FB3_Blue_2 is one of the Fly's ten and in Circular Rhythm too
 * — and a Pebble's pebbles are always in its own series, so its family is the
 * answer.
 */
export function pebbleColourOf(code, family = null) {
  if (code == null) return null
  for (const f of family ? [family] : PEBBLE_FAMILIES) {
    const sw = pebbleColours(f).find((s) => s.code === code)
    if (sw) return { ...sw, family: f }
  }
  return null
}

// ---------------------------------------------------------------------------
// the cloth
// ---------------------------------------------------------------------------
//
// A Pebble in Designer Textiles is cut from the same 1200 x 2800 mm sheet a
// baffle fin is a strip of and a Fly's wing a crop of, at TRUE SCALE, so a
// Pebble in FB3 Rust 4 matches a Fly in it.
//
// LAID FLAT, from above: a pebble is a shallow dome over a flat core, and
// seen from below it is its plan that shows, so the cloth goes on by plan — u
// along the Pebble's length, v across it, a metre of Pebble to a metre of
// cloth. The Pebble's long side runs along the sheet's long side and fits it
// whole (2,207 of 2,800 mm, 1,100 of 1,200), centred, so all eight pebbles are
// cut from one sheet with no seam through any of them — and a pebble given a
// shade of its own is cut from that shade's sheet at the same place.

/** The cloth's UVs on a pebble's panel: its plan, in metres, in the Pebble's frame. */
export function planUv(geometry) {
  const pos = geometry.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i)
    uv[i * 2 + 1] = pos.getZ(i)
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geometry
}

/**
 * How the sheet goes on those UVs: a metre to a metre — a repeat of one over
 * the sheet's side — and its middle on the Pebble's. The sheet arrives turned
 * a quarter (see loadTextileSheet), so its canvas X is the 2.8 m side.
 */
export const PEBBLE_CLOTH = { repeat: [1 / TEXTILE_SHEET.h, 1 / TEXTILE_SHEET.w], offset: [0.5, 0.5] }

/**
 * WHEN THE WHOLE DOES NOT FIT THE SHEET, each pebble is cut from a place of
 * its own: one cut per pebble, `{ repeat, offset }` for PEBBLE_CLOTH's UVs, or
 * null when the assembly fits one sheet whole and is laid flat across it, as
 * the Pebble is.
 *
 * The Flower is 1,359 x 1,340 mm, and the sheet 1,200 across: laid flat, the
 * outer 70 mm of its wings would fall off the sheet and wrap round to the
 * other side of it, a seam across their tips. Its wings are separate pieces of
 * felt, cut separately — so each is, here: side by side along the sheet's 2.8
 * m, in pebble order, with the space left over shared out between them, each
 * centred across the sheet. At the same true scale and the same way up as the
 * Pebble's cloth, and no two wings the same piece of it.
 *
 * A SET TOO LONG FOR THE SHEET END TO END — the 2 Formation's eight wings
 * are 4.4 m of it — is spread along it instead, each pebble's middle as far
 * along as its place in the order and each still wholly on the sheet. They
 * overlap there, the same cloth twice; never a seam.
 *
 * `outlines` are the pebbles' plans (pebbleOutlines), in metres.
 */
export function pebbleClothCuts(outlines, sheet = TEXTILE_SHEET) {
  if (!outlines?.length) return null
  const spans = outlines.map((o) => {
    const xs = o.ring.map((q) => q[0])
    const zs = o.ring.map((q) => q[1])
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
  })
  const wide = Math.max(...spans.map((s) => s.x1)) - Math.min(...spans.map((s) => s.x0))
  const deep = Math.max(...spans.map((s) => s.z1)) - Math.min(...spans.map((s) => s.z0))
  if (wide <= sheet.h && deep <= sheet.w) return null
  const total = spans.reduce((sum, s) => sum + (s.x1 - s.x0), 0)
  // What is left of the sheet's length, a share either side of each cut.
  const gap = Math.max(0, (sheet.h - total) / spans.length)
  let at = gap / 2
  return spans.map((s, i) => {
    const w = s.x1 - s.x0
    // Where on the sheet's length the pebble's own middle lands, in metres:
    // end to end, or spread, each kept a half-width in from either end.
    const mid = total <= sheet.h
      ? at + w / 2
      : w / 2 + (Math.max(0, sheet.h - w) * (i + 0.5)) / spans.length
    at += w + gap
    const cx = (s.x0 + s.x1) / 2
    const cz = (s.z0 + s.z1) / 2
    return {
      repeat: [...PEBBLE_CLOTH.repeat],
      offset: [mid / sheet.h - cx / sheet.h, 0.5 - cz / sheet.w],
    }
  })
}

/**
 * A fabric face for a Pebble's pebbles — or for one pebble, cut where `cut`
 * says (pebbleClothCuts). A clone of the sheet, so each Pebble holds its own;
 * a clone shares its Source, so every Pebble wearing one fabric is still a
 * single upload. Null when the fabric has no sheet.
 */
export async function pebbleClothTexture(key, cut = null) {
  const sheet = await loadTextileSheet(key)
  if (!sheet) return null
  const tex = sheet.tex.clone()
  const at = cut ?? PEBBLE_CLOTH
  if (at.rotation != null) {
    tex.rotation = at.rotation
    tex.center.set(...at.center)
  }
  tex.repeat.set(...at.repeat)
  tex.offset.set(...at.offset)
  tex.needsUpdate = true
  return tex
}

// ---------------------------------------------------------------------------
// the prints
// ---------------------------------------------------------------------------
//
// A Statement Solution PRINT is a square picture of one pebble's face, not a
// sheet: each cut (A, B, C) is the print as one pebble wears it. It goes on
// that pebble alone, centred on it, through the same plan UVs the cloth uses.
//
// ONE SCALE FOR EVERY PEBBLE: the square is as wide as the Pebble's biggest
// pebble is across either way, so that one fills it and a smaller one shows the
// middle of it — the print the same size on all eight, as it would be printed,
// rather than each stretched to its own pebble.
//
// A Statement FABRIC goes on as the cloth does (PEBBLE_CLOTH): it is the same
// kind of 1200 x 2800 mm sheet, built turned a quarter as loadTextileSheet
// turns one.

/** The side of a print's square, in metres: the widest pebble's widest span. */
export function pebblePrintSide(outlines) {
  let side = 0
  for (const o of outlines ?? []) {
    const xs = o.ring.map((q) => q[0])
    const zs = o.ring.map((q) => q[1])
    side = Math.max(side, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
  }
  return side || 0.7
}

/**
 * The side of a TURNED print's square: twice the farthest any pebble reaches
 * from its own middle, so the square covers its pebble at any angle. The
 * widest span is not enough once turned — a corner of the 2 Formation's
 * 627 x 520 mm wing comes out past a 627 mm square turned to it, and a
 * clamped print smears there. One for every turned print of the model, as
 * pebblePrintSide is one for every other.
 */
export function pebblePrintReach(outlines) {
  let reach = 0
  for (const o of outlines ?? []) {
    for (const [x, z] of o.ring) reach = Math.max(reach, Math.hypot(x - o.centre[0], z - o.centre[1]))
  }
  return reach ? 2 * reach : 0.7
}

/**
 * How a print sits on one pebble: its square, of `side`, centred on it. A
 * preset can place it otherwise (lib/pebblePresets.js), as the 2 Formation's
 * picture has it:
 *   `turn`  degrees the print is turned about the pebble's middle (`turns`,
 *           one a pebble) — the texture's own turn, three.js turning the UVs
 *           about `center` by `rotation`. Which way a turn goes, and which
 *           edge of the print is up at 0, are as measured on the render: see
 *           the preset;
 *   `row`   the row of the print, from its top edge (0) to its bottom (1),
 *           laid on the pebble's middle (`printRow`) — 0.5, its own middle,
 *           unless a picture shows more of one end.
 * With neither it is the plain fit, exactly.
 */
export function pebblePrintFit(outline, side, { turn = 0, row = 0.5 } = {}) {
  const [cx, cz] = outline.centre
  // The print's top edge is at v = 1 (the decode flips it there), so a row
  // counted down from the top is 1 - row up the UVs.
  const v = 1 - row
  if (!turn) {
    return {
      repeat: [1 / side, 1 / side],
      offset: [0.5 - cx / side, v - cz / side],
    }
  }
  // Turned about the pebble's middle, in the UVs' own metres: there it maps
  // to the print's (0.5, v), whatever the turn.
  return {
    repeat: [1 / side, 1 / side],
    offset: [0.5 - cx, v - cz],
    rotation: (turn * Math.PI) / 180,
    center: [cx, cz],
  }
}

/**
 * WHERE ONE PEBBLE'S TEXTURE COMES FROM — the one rule, for the ceiling and
 * for the build that crops what the Fly designs use (statement-crops.mjs), so
 * the two cannot disagree. `kind` is the texture's: a print is laid on the
 * pebble (pebblePrintFit), turned and at a row as its preset says; a fabric
 * a preset turns is cut at the preset's spot (pebbleSheetFit); any other
 * fabric from its own cut of the sheet when the whole does not fit one
 * (pebbleClothCuts), or laid flat across it (PEBBLE_CLOTH, the same object,
 * so a caller can tell it shares one texture with every pebble wearing it).
 */
export function pebbleWingFit({ kind, index, outlines, printSide, printReach, clothCuts }, preset = null) {
  const outline = outlines?.[index] ?? null
  const turn = preset?.turns?.[index] ?? 0
  if (kind === 'print' && outline) {
    return pebblePrintFit(outline, turn ? printReach : printSide, { turn, row: preset?.printRow ?? 0.5 })
  }
  if (kind !== 'print' && turn && outline) return pebbleSheetFit(outline, { turn, ...preset.sheetAt })
  return clothCuts?.[index] ?? PEBBLE_CLOTH
}

/**
 * A placement (`{ repeat, offset, rotation?, center? }`, UVs into the whole
 * image) carried into a CROP of the image — `crop` is its part, `{ u0, v0,
 * u1, v1 }` in the whole image's UVs — so it lands on the same pixels.
 * three.js maps a UV p to S R (p - C) + C + T; the crop's own UV is that
 * less (u0, v0), over its size: so S over the size, and T such that C + T
 * moves the same way. No crop, the placement as it is.
 */
export function cropFit(fit, crop) {
  if (!crop) return fit
  const sw = crop.u1 - crop.u0
  const sh = crop.v1 - crop.v0
  const [cx, cz] = fit.center ?? [0, 0]
  const out = {
    repeat: [fit.repeat[0] / sw, fit.repeat[1] / sh],
    offset: [(cx + fit.offset[0] - crop.u0) / sw - cx, (cz + fit.offset[1] - crop.v0) / sh - cz],
  }
  if (fit.rotation != null) { out.rotation = fit.rotation; out.center = [cx, cz] }
  return out
}

/**
 * A FABRIC cut for one pebble from a spot a preset chooses (`sheetAt`), turned
 * `turn` degrees about the pebble's middle: `{ repeat, offset, rotation,
 * center }` for the sheet's UVs, at true scale as every cut is.
 *
 * For a sheet that is a picture rather than a cloth — WP-NC-03 Panel B, sky,
 * a sea wash and a whale on one 1200 x 2800 mm panel — where the pebble is
 * cut from is the design: the 3 Formation's picture has its wings in the wash
 * alone, each darkening its own way. `row` and `col` are the spot, as the
 * supplied file is drawn (upright, 1.2 m wide): 0 to 1 down from its top and
 * across from its left. The build turns a sheet a quarter clockwise (its top
 * to the right, so u = 1 - row; its left to the top, v = 1 - col), and the
 * pebble's middle lands on the spot whatever the turn. At turn 0 the file's
 * up runs along the Pebble's +x.
 */
export function pebbleSheetFit(outline, { turn = 0, row = 0.5, col = 0.5 } = {}) {
  const [cx, cz] = outline.centre
  return {
    repeat: [...PEBBLE_CLOTH.repeat],
    offset: [1 - row - cx, 1 - col - cz],
    rotation: (turn * Math.PI) / 180,
    center: [cx, cz],
  }
}

/**
 * A Statement Solution face for ONE pebble: a fabric cut as the cloth is (from
 * its own place on the sheet when `cut` gives one — pebbleClothCuts), or a
 * print fitted to that pebble — placed as `place` says, a preset's turn and
 * row (pebblePrintFit). A clone of the shared texture, as the cloth's is.
 * Null when the texture is not there.
 */
export async function pebbleStatementTexture(key, fit = PEBBLE_CLOTH) {
  const t = statementTexture(key)
  const base = await loadStatementTexture(key)
  if (!t || !base) return null
  const tex = base.clone()
  // A texture built CROPPED to what its wings use holds only that part of
  // the sheet: the same placement, carried into the crop.
  const at = cropFit(fit, t.crop)
  if (at.rotation != null) {
    tex.rotation = at.rotation
    tex.center.set(...at.center)
  }
  tex.repeat.set(...at.repeat)
  tex.offset.set(...at.offset)
  tex.needsUpdate = true
  return tex
}

export function defaultPebbleParams() {
  return {
    model: defaultPebbleModel(),
    // Designer Textiles, the one series of colours a Pebble has now
    family: 'designer-textiles',
    colour: null,
    drop: PEBBLE_DROP.default,
    rot: 0,
  }
}

export const emptyPebbleParams = defaultPebbleParams

// The model first, though nobody is asked it: with no model on disk the colour
// waits, and the panel says why.
const PEBBLE_REQUIRED = [
  ['model', 'Model'],
  ['colour', 'Colour'],
]

// With the Presets series chosen the colour question is which preset — the
// same answer (a preset sets the colour), asked in its own word.
const PEBBLE_REQUIRED_PRESET = [
  ['model', 'Model'],
  ['colour', 'Preset'],
]

/** What a Pebble must answer, in panel order. See lib/gate.js. */
export const pebbleRequired = (p) => (p?.preset != null ? PEBBLE_REQUIRED_PRESET : PEBBLE_REQUIRED)

export function pebbleMissingFields(p) {
  return pebbleRequired(p).filter(([k]) => p?.[k] == null).map(([, label]) => label)
}

export const pebbleReadyToPlace = (p) => pebbleMissingFields(p).length === 0

/** Every angle a Pebble can be saved at. Quarter turns: it is set out on a grid. */
export const PEBBLE_ROTATIONS = [0, 90, 180, 270]

// ---------------------------------------------------------------------------
// one pebble's own colour
// ---------------------------------------------------------------------------
//
// Asked for: "in pebble, we want to be able to 1. edit individual pebble 2.
// paint individual pebbles using the paint option". Decided with the user:
// COLOUR ONLY — height, turning and fixings stay the whole Pebble's; a left
// click with the paint tool paints one pebble and a right click the whole
// Pebble; one pebble is edited in the editor, off a plan of the eight; the
// schedule keeps ONE Pebble with its pebbles counted by colour; and a new
// colour for the whole Pebble clears the pebbles' own.
//
// `pebbleOverrides` is keyed by the pebble's number (pebbleIndex, 0–7, the
// same pebble every load) and holds only a colour that DIFFERS from the
// Pebble's, the bargain a baffle's finOverrides and a tile block's
// tileOverrides make: a pebble set back to the Pebble's colour has no entry.
//
// IN THE PEBBLE'S SERIES: a pebble's own is another PET colour on a PET
// Pebble, another of the ten shades on a textile one — the way one tile of a
// block cannot change range. A new series for the whole Pebble clears them.

/** How many pebbles a Pebble has — its model's count; eight, for the one there is. */
export const pebbleCountOf = (p) => pebbleFor(p?.model)?.pebbles ?? PEBBLE_MODELS[0]?.pebbles ?? 8

/** The colour one pebble wears: its own, or the Pebble's. */
export const pebbleColourAt = (p, index) => p?.pebbleOverrides?.[index]?.colour ?? p?.colour ?? null

/**
 * A Pebble's pebbles counted by colour, most first (the Pebble's own colour
 * first on a tie): [{ colour, n }]. One entry for a Pebble in one colour.
 */
export function pebbleMix(p) {
  const counts = new Map()
  for (let i = 0; i < pebbleCountOf(p); i++) {
    const c = pebbleColourAt(p, i)
    counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  return [...counts].map(([colour, n]) => ({ colour, n }))
    .sort((a, b) => b.n - a.n || (b.colour === p?.colour) - (a.colour === p?.colour) || String(a.colour).localeCompare(String(b.colour)))
}

/**
 * Only real entries survive: a pebble that exists, a colour of the Pebble's
 * series (kept as written while the range has not loaded), and different from
 * the Pebble's.
 */
function cleanPebbleOverrides(p, colour) {
  const out = {}
  const n = pebbleCountOf(p)
  const known = pebbleColours(p.family).length > 0
  for (const [k, ov] of Object.entries(p?.pebbleOverrides ?? {})) {
    const i = Number(k)
    if (!Number.isInteger(i) || i < 0 || i >= n) continue
    const c = ov?.colour
    if (c == null || c === colour) continue
    if (known && !pebbleColourOf(c, p.family)) continue
    out[i] = { colour: c }
  }
  return out
}

// ---------------------------------------------------------------------------
// presets
// ---------------------------------------------------------------------------
//
// A finished design, every pebble's texture set — see lib/pebblePresets.js.
// `preset` is one of three things:
//   null      an ordinary Pebble;
//   ''        the Presets series chosen, no preset yet (the brush only): no
//             colour, so the panel asks which preset, as it asks a colour;
//   an id     THAT design, and LOCKED: whatever a change says about the
//             series, the colour or any pebble, it is given the preset's
//             textures again here. Every change to a Pebble — the editor, a
//             group's edit, the paint tool, a document read back — comes
//             through this function, so the lock is one rule in one place.
// An ORDINARY Pebble in Statement Solution — mixed by hand, before the
// hand-picked textures were withdrawn, or wearing a preset since withdrawn —
// is reset to PEBBLE_RESET_FINISH, its pebbles' own colours with it: the
// series is presets only, for now (PEBBLE_OWN_FAMILIES).

/** Normalise a Pebble spec — the Pebble counterpart of reconcileFly(). */
export function reconcilePebble(p = {}) {
  const preset = pebblePresetFor(p.preset)
  if (preset) {
    const model = PEBBLE_MODELS.length && !pebbleFor(preset.model) ? defaultPebbleModel() : preset.model
    return { ...reconcileOwn({ ...p, model, ...presetFinish(preset) }), preset: preset.id }
  }
  if (p.preset === '') {
    // No preset yet, so no Flower yet either (below).
    const model = presetOnlyModel(p.model) ? defaultPebbleModel() : p.model
    return { ...reconcileOwn({ ...p, model, family: 'statement-solution', colour: null, pebbleOverrides: {} }), preset: '' }
  }
  // An ordinary Pebble carries no `preset` at all, so a Pebble saved before
  // there were presets reads back exactly as it was written — unless it was
  // in Statement Solution, which is presets only now: reset, as asked.
  //
  // And never on a preset's own model: the Flower is its presets' alone, so
  // leaving them for a series of colours (or a spec that says otherwise) puts
  // the Pebble back on the Pebble rather than making a Flower in PET.
  const { preset: _none, ...own } = p
  if (presetOnlyModel(own.model)) own.model = defaultPebbleModel()
  if (own.family === 'statement-solution') {
    return reconcileOwn({ ...own, ...PEBBLE_RESET_FINISH, pebbleOverrides: {} })
  }
  // and one saved in Solid PET, which a Pebble no longer comes in, the same
  if (own.family === 'pet-solid') {
    return reconcileOwn({ ...own, ...PEBBLE_RESET_FINISH, pebbleOverrides: {} })
  }
  return reconcileOwn(own)
}

function reconcileOwn(p = {}) {
  // Not loaded and not a real model are different states: a spec read before
  // the manifest lands keeps its model.
  const model = !PEBBLE_MODELS.length
    ? p.model ?? null
    : pebbleFor(p.model) ? p.model : defaultPebbleModel()
  // The series asked for, or PET, which every Pebble was before there was a
  // choice; and a colour only of that series.
  const family = PEBBLE_FAMILIES.includes(p.family) ? p.family : 'designer-textiles'
  // A series whose list has not loaded keeps its colour as written — a
  // Statement Solution Pebble read before the manifest lands is not wiped.
  const known = pebbleColours(family).length > 0
  const colour = !known ? p.colour ?? null : pebbleColourOf(p.colour, family) ? p.colour : null
  return {
    ...p,
    model,
    family,
    colour,
    pebbleOverrides: cleanPebbleOverrides({ ...p, model, family }, colour),
    // Each pebble turned of its own (lib/pieceTurns), tidied to the model's pebbles.
    pieceTurns: cleanPieceTurns(p.pieceTurns, pebbleFor(model)?.pebbles ?? null),
    drop: Math.min(PEBBLE_DROP.max, Math.max(PEBBLE_DROP.min,
      Number.isFinite(p.drop) ? p.drop : PEBBLE_DROP.default)),
    rot: PEBBLE_ROTATIONS.includes(p.rot) ? p.rot : 0,
  }
}

/**
 * What a Pebble occupies on the ceiling, in metres — from the manifest, so a
 * brush knows its size before any geometry arrives.
 */
export function pebbleExtent(p) {
  const entry = pebbleFor(p?.model) ?? PEBBLE_MODELS[0] ?? null
  const x = entry?.plan?.x ?? 2.207
  const z = entry?.plan?.z ?? 1.1
  const turned = (p?.rot ?? 0) % 180 !== 0
  return { length: turned ? z : x, width: turned ? x : z }
}

/** The cells it takes up, at a given grid pitch. */
//
// UNTURNED, whatever p.rot says. A set's cells are its size square on, and
// footprint() turns them by the set's own rot — so cells already turned by
// p.rot were turned TWICE. Found with the presets ("turn it, then change its
// height"): a turned Pebble given any new parameter got its unturned footprint
// back, and a group edit beside a neighbour was refused as an overlap.
export function pebbleCells(p, pitch) {
  const e = pebbleExtent({ ...p, rot: 0 })
  return {
    ci: Math.max(1, Math.round(e.length / pitch)),
    cj: Math.max(1, Math.round(e.width / pitch)),
  }
}
