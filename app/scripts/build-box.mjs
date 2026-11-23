// Make the Box baffle file something the app can use.
//
//   node scripts/build-box.mjs
//
// Asked for as "i have added a box baffle in models folder, please check it and
// apply it with any random texture for now". THE ORIGINAL IS NOT TOUCHED.
// Output is baffles/Box/simplified/box.glb, the bargain build-pebble and
// build-fly make: delete that folder and the manifest reads the original again.
//
// ---------------------------------------------------------------------------
// what is in the file (scripts/probe-box.mjs)
// ---------------------------------------------------------------------------
//
// 18.9 MB, 66 parts, 973,321 triangles, in CENTIMETRES. A whole installation:
//
//   8 felt panels      25 x 200 x 2780 mm, 225 mm apart     12 triangles each
//   8 top channels     black metal along each panel's top   1,620 each
//   16 clips, 16       on each channel, two per panel       ~10,100 / 184 each
//   washers, 2 plates
//   3 cross rails      1.8 m across all eight panels         30,942 each
//   12 rods            hanging the rails, 257-286 mm tall    76,356 each — 94%
//   a bolt, 2 specks   a loose bolt at the origin, two 0.2 mm specks
//
// The app builds a run fin by fin — a panel and the hardware ON it, repeated at
// the user's count and spacing. So each panel is kept with its channel and its
// clips, and the CROSS RAILS too — "we want the cross rails" — which the app
// stretches across however many fins a run has (modelFins: unit.spans).
//
// AND THE SUPPLIED ROD — "can we not use model's original suspension rods".
// Each is a kit: a 36 mm gripper round the rail, a 3.9 mm threaded rod, and a
// 55 mm ceiling fixing — 257 mm in all, the file's one drop. The app hangs
// rails at any drop from 50 to 1200 mm, so ONE rod is kept, cut into its two
// fittings (RailHangerFoot, RailHangerHead), and the app puts the gripper on
// the rail and the fixing at the slab with the rod drawn between them, at
// every rod position. Its rod thickness is measured and written as a third,
// plain part (RailHangerShaft). The other eleven rods, the bolt and the specks
// are left out.
//
// THE PANELS ARE RE-MAPPED. Reported with a screenshot: "in box baffle, the
// fabric series, the texture is being distorted on the edges". The file's
// panel UVs are a texel-even atlas made for a felt map that was never
// supplied, and they are turned a quarter: v runs along the 2.78 m length and
// u across the depth, in a sixth of the map. Every finish the app lays on — u
// along the fin, v down it, the convention Blade's files and the cutters use —
// went on sideways and squeezed, and the ends and the top and bottom read
// slivers outside the faces' band: streaks. So each panel gets a clean box
// mapping (boxUV): faces 0..1 along and down, the ends, top and bottom a slice
// at the same scale. Positions and normals are the file's; only the UVs change.
//
// ALL THE METAL IS SIMPLIFIED — "can we lower the density like other models" —
// the rails, channels, clips, washers and the rod's two fittings, by the
// Pebble's method: simplify, MEASURE every surface both ways, lock what moved
// too far, again (pebble-simplify.mjs). The limit is BOX_MAX_MOVE_MM, 0.25 mm,
// decided with the user over the Pebble's 0.1: at 0.1 the rails' slots barely
// simplify and the file is only 16% lighter; at 0.25 it is 43%. The felt
// panels are kept as they came — they carry the UVs a finish is laid on.
//
// The felt's own texture is not in the file ("Polyester fiber grey" names a map
// that was not supplied), so the panel is written in a plain grey felt — the
// "any random texture for now" — until a finish is picked in the app.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'

// FBXLoader and GLTFExporter reach for browser globals; build-pebble's stubs.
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
if (typeof globalThis.URL.createObjectURL !== 'function') globalThis.URL.createObjectURL = () => 'blob:stub'

const THREE = await import('three')
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
const { mergeVertices, toCreasedNormals } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
const { simplifyPart, compact, surfaceArea, surfaceMove } = await import('./pebble-simplify.mjs')

/** How far any metal surface may move, measured both ways. Decided with the user. */
export const BOX_MAX_MOVE_MM = 0.25
const MAX_MOVE_MM = BOX_MAX_MOVE_MM
/** Normals are split again where faces meet sharper than this, so edges stay crisp. */
export const CREASE_RAD = Math.PI / 6

const SRC = path.join(ASSET_DIR, 'models', 'baffles', 'Box')
const OUT = path.join(SRC, 'simplified')
const MAX_AREA_CHANGE = 0.05

// The file is in centimetres; the build works in millimetres (the simplifier's
// unit) and writes metres.
const CM_TO_MM = 10
const MM_TO_M = 0.001

/** A PANEL: long, thin across the run, and deep. In mm. */
export const isPanel = (s) => Math.max(s.x, s.z) >= 2000 && Math.min(s.x, s.z) <= 60 && s.y >= 70

/** A CROSS RAIL: a bar ACROSS the run (x, in this file), slim the other ways. */
export const isRail = (s) => s.x >= 1000 && s.y <= PART_MAX_MM && s.z <= PART_MAX_MM

/** A supplied ROD: slim, and far taller than wide. In mm. */
export const isRod = (s) => s.y >= 150 && Math.max(s.x, s.z) <= 20

/**
 * Cut a rod into its two fittings and the plain rod between them, by WIDTH:
 * up its height in 1 mm slices, the fittings are where it is wider than
 * WIDE_SHARE of its widest, the rod where it is not. Returns the triangles
 * below the rod, the triangles above it, and the rod's width, or null for a
 * part with no narrow middle.
 */
export const WIDE_SHARE = 0.6
export function splitRod(g) {
  const p = g.attributes.position
  const idx = g.index
  const n = idx ? idx.count : p.count
  const at = (k) => (idx ? idx.getX(k) : k)
  const box = new THREE.Box3().setFromBufferAttribute(p)
  const H = Math.ceil(box.max.y - box.min.y)
  const lo = new Array(H + 1).fill(null).map(() => [Infinity, -Infinity, Infinity, -Infinity])
  // By TRIANGLE, over every slice it crosses — not by vertex. The gripper's
  // sides are tall flat faces with corners only at its top and bottom, so a
  // slice through its middle holds no gripper vertex at all, and read by
  // vertex the rod looked 3.9 mm wide from end to end.
  for (let t = 0; t < n; t += 3) {
    const ids = [at(t), at(t + 1), at(t + 2)]
    const ys = ids.map((i) => p.getY(i) - box.min.y)
    const xs = ids.map((i) => p.getX(i)); const zs = ids.map((i) => p.getZ(i))
    const k0 = Math.max(0, Math.floor(Math.min(...ys))); const k1 = Math.min(H, Math.floor(Math.max(...ys)))
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
    for (let k = k0; k <= k1; k++) {
      const s = lo[k]
      s[0] = Math.min(s[0], x0); s[1] = Math.max(s[1], x1); s[2] = Math.min(s[2], z0); s[3] = Math.max(s[3], z1)
    }
  }
  const widths = lo.map((s) => (s[1] >= s[0] ? Math.max(s[1] - s[0], s[3] - s[2]) : null))
  const widest = Math.max(...widths.filter((w) => w != null))
  const narrow = widths.map((w) => w != null && w < WIDE_SHARE * widest)
  // The LONGEST narrow stretch is the rod. Not simply the first narrow slice:
  // the supplied rod's thread pokes 7 mm out below its gripper, so the first
  // narrow slice is at the very bottom, and that stub is part of the foot.
  let first = -1; let last = -1
  for (let k = 0, start = -1; k <= H + 1; k++) {
    const on = k <= H && narrow[k]
    if (on && start < 0) start = k
    if (!on && start >= 0) {
      if (k - 1 - start > last - first) { first = start; last = k - 1 }
      start = -1
    }
  }
  if (first < 1 || last >= H) return null
  const footTop = box.min.y + first
  const headBottom = box.min.y + last + 1
  const shaft = widths.slice(first, last + 1).filter((w) => w != null).sort((a, b) => a - b)
  const take = (test) => {
    const out = []
    for (let t = 0; t < n; t += 3) {
      const ids = [at(t), at(t + 1), at(t + 2)]
      const cy = (p.getY(ids[0]) + p.getY(ids[1]) + p.getY(ids[2])) / 3
      if (test(cy)) for (const i of ids) out.push(p.getX(i), p.getY(i), p.getZ(i))
    }
    const r = new THREE.BufferGeometry()
    r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
    return r
  }
  return {
    foot: take((y) => y < footTop),
    head: take((y) => y >= headBottom),
    width: shaft[Math.floor(shaft.length / 2)],
    footTop, headBottom, box,
  }
}

/**
 * A piece that belongs to ONE panel: centred on it across the run, no taller —
 * and no wider ACROSS the run (x, in this file) — than a clip or a channel, and
 * not a speck. Rails are 1.8 m across, rods 257 mm tall, and the rods' bracket
 * sits 47 mm off the nearest panel. Width across the run is a rule of its own,
 * not left to where a rail's centre happens to fall: one centred over a panel
 * would otherwise be kept.
 */
export const PART_REACH_MM = 20
export const PART_MAX_MM = 50
export const SPECK_MM = 1
export function ownsPart(size, dxToPanel) {
  return dxToPanel <= PART_REACH_MM && size.y <= PART_MAX_MM && size.x <= PART_MAX_MM
    && Math.max(size.x, size.y, size.z) >= SPECK_MM
}

/**
 * A box mapping for a fin panel, in the convention every finish expects: on its
 * two big faces u runs 0..1 along the fin and v 0..1 down its depth, the same
 * way round on both. Its ends, top and bottom take a slice of the same map at
 * the same scale — an end is u across its thickness over the fin's LENGTH, so a
 * 25 mm end of a 2780 mm fin reads 1/111 of the map's width, not all of it.
 * By triangle, each mapped by the axis its own normal faces.
 */
export function boxUV(g) {
  const ng = g.index ? g.toNonIndexed() : g.clone()
  ng.computeBoundingBox()
  const { min, max } = ng.boundingBox
  const size = new THREE.Vector3().subVectors(max, min)
  const along = size.x >= size.z ? 'x' : 'z'   // the fin's length
  const across = along === 'x' ? 'z' : 'x'     // its thickness
  const L = size[along]; const D = size.y
  const pos = ng.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let t = 0; t < pos.count; t += 3) {
    a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1); c.fromBufferAttribute(pos, t + 2)
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
    const ax = Math.abs(n[across]) >= Math.abs(n.y) && Math.abs(n[across]) >= Math.abs(n[along]) ? 'face'
      : Math.abs(n.y) >= Math.abs(n[along]) ? 'flat' : 'end'
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k]
      const u = ax === 'end' ? (p[across] - min[across]) / L : (p[along] - min[along]) / L
      const v = ax === 'flat' ? (p[across] - min[across]) / D : (p.y - min.y) / D
      uv[2 * (t + k)] = u
      uv[2 * (t + k) + 1] = v
    }
  }
  ng.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return mergeVertices(ng, 1e-6)
}

/**
 * One metal part, as light as BOX_MAX_MOVE_MM allows.
 *
 * Welded on POSITION only, and simplified with its open edges free to move
 * (`lockBorder: false`): the rails are an open mesh end to end, every vertex
 * on an open edge, and locked they lose nothing at all. Fly locks its borders
 * because unlocked its thin rails were eaten — but Fly only checks boxes and
 * area. Here every surface is MEASURED both ways and anything that moved too
 * far is locked and done again, so a part cannot be eaten; the area gate below
 * is the backstop all the same.
 *
 * Welding on position alone rounds every hard edge's shading, so the normals
 * are split again at CREASE_RAD afterwards: the edges stay crisp and the
 * triangles are the same.
 */
function lighten(g, name, problems, s) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k)
  const w = mergeVertices(g, 1e-3)
  w.computeVertexNormals()
  let out = w
  if (trisOf(w) > 200) {
    const r = simplifyPart(w, { maxMove: MAX_MOVE_MM, targetError: MAX_MOVE_MM / 2, lockBorder: false })
    if (r.settled) {
      out = compact(w, r.index)
      const moved = surfaceMove(w, out)
      if (moved > MAX_MOVE_MM) problems.push(`${name}: its surface moved ${moved.toFixed(3)} mm (limit ${MAX_MOVE_MM})`)
      if (moved > s.worst) { s.worst = moved; s.worstName = name }
    } else {
      s.unsettled.push(name)
    }
    const lost = Math.abs(1 - surfaceArea(out) / surfaceArea(w))
    if (lost > MAX_AREA_CHANGE) problems.push(`${name}: its surface area changed ${(lost * 100).toFixed(2)}% — collapsed, not simplified`)
  }
  for (const v of out.attributes.position.array) {
    if (!Number.isFinite(v)) { problems.push(`${name}: NaN in its positions`); break }
  }
  // creased, then welded again where position AND normal agree: the split
  // normals keep the edges crisp, and the weld puts back the vertices the
  // crease did not need to separate — a smaller file for the same triangles
  return mergeVertices(toCreasedNormals(out, CREASE_RAD), 1e-6)
}

const say = (s) => console.log(s)
const num = (n) => Math.round(n).toLocaleString('en-US')
const trisOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3

// The written materials: a grey felt, and black metal for the hardware.
const FELT = new THREE.MeshStandardMaterial({ name: 'BoxFelt', color: 0x8b8d8a, roughness: 0.95, metalness: 0 })
const METAL = new THREE.MeshStandardMaterial({ name: 'BoxMetal', color: 0x1d1f21, roughness: 0.45, metalness: 0.6 })

async function build(file) {
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  const b = fs.readFileSync(path.join(SRC, file))
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  root.updateMatrixWorld(true)

  const parts = []
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    const g = o.geometry.clone()
    g.applyMatrix4(o.matrixWorld)
    g.scale(CM_TO_MM, CM_TO_MM, CM_TO_MM)
    const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position)
    parts.push({ name: o.name, g, box, size: box.getSize(new THREE.Vector3()), centre: box.getCenter(new THREE.Vector3()) })
  })

  const problems = []
  const panels = parts.filter((p) => isPanel(p.size))
  if (panels.length < 2) problems.push(`found ${panels.length} panel(s) — a run needs at least two`)
  // the panels run along z; they are spread along x
  const panelXs = panels.map((p) => p.centre.x)
  const dxOf = (p) => Math.min(...panelXs.map((x) => Math.abs(p.centre.x - x)))

  const out = new THREE.Group()
  out.name = 'Box'
  const s = { before: 0, after: 0, kept: 0, rails: 0, rods: 0, dropped: [], worst: 0, worstName: '', unsettled: [], byKind: {} }
  const count = (kind, before, after) => {
    const k = s.byKind[kind] ?? (s.byKind[kind] = { n: 0, before: 0, after: 0 })
    k.n++; k.before += before; k.after += after
  }
  for (const p of parts) s.before += trisOf(p.g)

  // ONE supplied rod, as its fittings: the one on a rail nearest the middle of
  // the run, the commonest of the two rod sizes in the file.
  const rods = parts.filter((p) => isRod(p.size))
  const bySize = new Map()
  for (const r of rods) { const k = r.size.toArray().map((v) => v.toFixed(1)).join('|'); bySize.set(k, [...(bySize.get(k) ?? []), r]) }
  const common = [...bySize.values()].sort((a, b) => b.length - a.length)[0] ?? []
  const keepRod = [...common].sort((a, b) => Math.abs(a.centre.x) - Math.abs(b.centre.x))[0] ?? null
  if (!keepRod) problems.push('no supplied rod found — they were asked for')
  else {
    const cut = splitRod(keepRod.g)
    if (!cut) problems.push(`${keepRod.name}: no narrow rod between its fittings`)
    else {
      for (const [role, geo] of [['RailHangerFoot', cut.foot], ['RailHangerHead', cut.head]]) {
        const was = trisOf(geo)
        const g2 = lighten(geo, role, problems, s)
        count('rod fittings', was, trisOf(g2))
        g2.scale(MM_TO_M, MM_TO_M, MM_TO_M)
        const mesh = new THREE.Mesh(g2, METAL)
        mesh.name = role
        out.add(mesh)
        s.after += trisOf(g2)
      }
      // the plain rod between them: a cylinder of the measured width, standing
      // where the supplied rod's narrow part stood
      const cx = (cut.box.min.x + cut.box.max.x) / 2, cz = (cut.box.min.z + cut.box.max.z) / 2
      const shaft = new THREE.CylinderGeometry(cut.width / 2, cut.width / 2, cut.headBottom - cut.footTop, 12)
      shaft.translate(cx, (cut.footTop + cut.headBottom) / 2, cz)
      shaft.scale(MM_TO_M, MM_TO_M, MM_TO_M)
      const sm = new THREE.Mesh(shaft, METAL)
      sm.name = 'RailHangerShaft'
      out.add(sm)
      s.after += trisOf(shaft)
      s.rods = 1
      s.rodWidth = cut.width
    }
  }

  for (const p of parts) {
    const panel = panels.includes(p)
    const rail = !panel && isRail(p.size)
    if (rail) s.rails++
    if (rods.includes(p)) { s.dropped.push(`${p.name} (${num(trisOf(p.g))})${p === keepRod ? ' — kept as its fittings' : ''}`); continue }
    if (!panel && !rail && !ownsPart(p.size, dxOf(p))) {
      s.dropped.push(`${p.name} (${num(trisOf(p.g))})`)
      continue
    }
    let g = p.g
    const was = trisOf(g)
    if (panel) {
      // Its surface as it came — every triangle, every normal — with a clean
      // box mapping in place of the file's sideways atlas: see boxUV.
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k)
      g = boxUV(g)
      count('panels', was, trisOf(g))
    } else {
      // Hardware is a flat colour, so its UVs go — every seam is a split the
      // simplifier would have to keep for nothing.
      g = lighten(g, p.name, problems, s)
      count(rail ? 'rails' : Math.max(p.size.x, p.size.z) >= 2000 ? 'channels' : 'clips and washers', was, trisOf(g))
    }
    g.scale(MM_TO_M, MM_TO_M, MM_TO_M)
    const mesh = new THREE.Mesh(g, panel ? FELT : METAL)
    mesh.name = panel ? `BoxPanel ${p.name}` : rail ? `BoxRail ${p.name}` : p.name
    out.add(mesh)
    s.after += trisOf(g)
    s.kept++
  }

  // Every panel kept, and a channel on every one of them.
  const keptPanels = out.children.filter((m) => m.material === FELT).length
  if (keptPanels !== panels.length) problems.push(`${panels.length - keptPanels} panel(s) went missing`)
  const channels = out.children.filter((m) => {
    const sz = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())
    return m.material === METAL && Math.max(sz.x, sz.z) >= 2.0
  }).length
  if (channels !== panels.length) problems.push(`${channels} top channel(s) for ${panels.length} panels`)
  if (!s.rails) problems.push('no cross rail found — they were asked for')
  return { out, stats: { ...s, panels: panels.length, channels }, problems }
}

async function main() {
  if (!fs.existsSync(SRC)) { say(`no Box folder at ${SRC}`); return [] }
  const files = fs.readdirSync(SRC).filter((f) => /\.fbx$/i.test(f))
  if (!files.length) { say('no Box model to build'); return [] }
  const results = []
  for (const file of files) { say(`  ${file}`); results.push({ file, ...(await build(file)) }) }

  const bad = results.filter((r) => r.problems.length)
  if (bad.length) {
    say('\nREFUSED — nothing written:\n')
    for (const r of bad) for (const p of r.problems) say(`  ${r.file}: ${p}`)
    say('\nThe supplied model is untouched.')
    process.exitCode = 1
    return []
  }

  fs.mkdirSync(OUT, { recursive: true })
  const done = []
  for (const r of results) {
    const glb = await new Promise((res, rej) => { new GLTFExporter().parse(r.out, res, rej, { binary: true }) })
    const name = `${path.basename(r.file, path.extname(r.file))}.glb`
    fs.writeFileSync(path.join(OUT, name), Buffer.from(glb))
    const st = r.stats
    say(`\n  ${r.file}  ->  simplified/${name}  (${(glb.byteLength / 1048576).toFixed(2)} MB)`)
    say(`     triangles   ${num(st.before)} -> ${num(st.after)}  (${(st.before / st.after).toFixed(0)}x lighter)`)
    say(`     kept        ${st.panels} panels, ${st.channels} top channels, their clips, ${st.rails} cross rails — ${st.kept} parts`)
    say(`     and one supplied rod as its gripper and ceiling fixing, with a ${st.rodWidth?.toFixed(1)} mm rod between`)
    for (const [kind, k] of Object.entries(st.byKind)) say(`       ${kind.padEnd(18)} ${String(k.n).padStart(3)}  ${num(k.before).padStart(9)} -> ${num(k.after).padStart(8)}`)
    if (st.unsettled.length) say(`     kept as they came, would not settle under the limit: ${st.unsettled.join(', ')}`)
    say(`     left out    ${st.dropped.length}: ${st.dropped.join(', ')}`)
    say(`     worst any surface moved: ${st.worst.toFixed(3)} mm (${st.worstName}); limit ${MAX_MOVE_MM}`)
    done.push({ file: `baffles/Box/simplified/${name}`, ...st })
  }
  return done
}

if (process.argv[1]?.endsWith('build-box.mjs')) {
  say('Box — one run of panels with their own hardware, in metres;')
  say(`       the metal simplified, no surface moved more than ${MAX_MOVE_MM} mm, measured both ways\n`)
  const done = await main()
  if (done.length) say(`\n${done.length} model(s) written to ${OUT}`)
}

export { main as buildBox }
