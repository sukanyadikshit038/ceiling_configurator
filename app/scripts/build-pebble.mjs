// Make the Pebble model lighter WITHOUT changing its surface.
//
//   node scripts/build-pebble.mjs
//
// Asked for as "can we decrease its density while keeping the surface as it
// is". THE ORIGINAL IS NOT TOUCHED. Output is a .glb in pebble/simplified/, the
// bargain build-fly.mjs makes: delete that folder and nothing else changes.
//
// ---------------------------------------------------------------------------
// what is in the file
// ---------------------------------------------------------------------------
//
// 188 parts, 3,884,326 triangles, one material ("Material #25"), no textures,
// in millimetres. Where the weight is:
//
//   the two 2,093 mm rails         2,325,558   60%   a uniformly fine mesh:
//                                                    0.44 mm edges on a smooth
//                                                    strip, 1.17 M triangles each
//   threads, fillets, chamfers,    ~1.5 M      38%   CAD fittings at 3 - 30 k
//   rods, brackets                                   triangles a piece
//   the eight pebble panels           ~47 k     1%   already light
//
// So the panels are left exactly as they came — they are what anybody looks
// at, they carry the UVs a finish would be laid on, and simplifying 1% of the
// file saves nothing — and the rest is simplified.
//
// One thing IS done to a panel: each board's edge band — the 5 mm side wall a
// pebble shows side on — is split off into a mesh of its own, tagged
// `pebbleEdge`, so the app can paint it white ("5mm band"). Split, not
// changed: every triangle goes to exactly one of the two, and the count is
// checked. The rule is splitPebbleEdge in src/lib/pebble.js, the one the app
// uses on the supplied file when there is no build.
//
// ONE FILE PER PEBBLE. A replacement is dropped in beside the file it replaces
// ("Pebble.fbx" beside "Pebble 3D Model.fbx") and both are the Pebble, so only
// the newer is built — newestPebbleFiles, which the manifest uses as well.
//
// ---------------------------------------------------------------------------
// "keeping the surface as it is", as a number
// ---------------------------------------------------------------------------
//
// No surface may move more than MAX_MOVE_MM, MEASURED, both ways: every corner,
// edge midpoint and centre of every original triangle to the simplified
// surface, and the same for every simplified triangle back to the original.
// That is a distance between surfaces, not between boxes — build-fly learned
// the hard way that a box does not notice a rail collapsing to a sliver.
//
// The simplifier's own error target is not that guarantee. Asked for 0.05 mm it
// moved a fillet 0.40 mm, because it estimates error from planes and a sharp
// crease defeats the estimate. So the build does not trust it: it simplifies,
// measures, LOCKS every vertex of every triangle that moved too far, and
// simplifies again from the original, until a round locks nothing. A part that
// will not settle is kept as it came, and said. All of that is in
// pebble-simplify.mjs. Then the geometry actually WRITTEN is measured against
// the original once more, by a check that knows nothing of how it was made.
//
// Welded on position AND normal before simplifying, so a hard edge — where the
// normals split — is a seam the simplifier keeps, and the crisp lines of a
// chamfer stay crisp.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'

// FBXLoader and GLTFExporter reach for browser globals; the same stubs
// build-fly and fix-tile-models use.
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

const THREE = await import('three')
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
const { mergeVertices } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
// The simplifier and the measuring, in their own module so verify can check
// them without these stubs.
const { MAX_MOVE_MM, simplifyPart, compact, surfaceArea, surfaceMove } = await import('./pebble-simplify.mjs')
const { splitPebbleEdge, newestPebbleFiles } = await import('../src/lib/pebble.js')

const SRC = path.join(ASSET_DIR, 'models', 'pebble')
const OUT = path.join(SRC, 'simplified')

/**
 * A pebble PANEL, not hardware: flat, and at least this wide both ways. The
 * smallest panel is 461 x 495; the widest fitting is 195 across.
 */
const PANEL_MIN_MM = 300
const PANEL_MAX_THICK_MM = 40

/**
 * How much a part's surface AREA may change — the backstop, not the test.
 *
 * The distance check above is what "the surface as it is" means. This is here
 * for what build-fly learned: a part can collapse while some other number says
 * all is well, and a collapsed part loses nearly all its area. 5%, because a
 * THREAD legitimately loses some: on the 120 mm threaded rods, smoothing the
 * crests by under 0.09 mm takes 2.9% of their area with nothing visible moved.
 * The first run of this script had 1% and refused on exactly that.
 */
const MAX_AREA_CHANGE = 0.05

const say = (s) => console.log(s)
const num = (n) => Math.round(n).toLocaleString('en-US')
const pad = (s, n) => String(s).padEnd(n)
const trisOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3

export function isPanel(box) {
  const s = box.getSize(new THREE.Vector3())
  return Math.min(s.x, s.z) >= PANEL_MIN_MM && s.y <= PANEL_MAX_THICK_MM
}

async function build(file) {
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  const b = fs.readFileSync(path.join(SRC, file))
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  root.updateMatrixWorld(true)

  const source = []
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) source.push(o) })

  const out = new THREE.Group()
  out.name = 'Pebble'
  const problems = []
  const kept = []
  const s = { before: 0, after: 0, panelsBefore: 0, panelsAfter: 0, panels: 0, edges: 0, edgeTris: 0, worst: 0, worstName: '', areaWorst: 0, areaName: '' }

  for (const [n, o] of source.entries()) {
    let g = o.geometry.clone()
    g.applyMatrix4(o.matrixWorld)
    const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position)
    const panel = isPanel(box)
    const was = trisOf(g)
    s.before += was

    if (panel) {
      // As it came: every triangle, every UV. Welded only — which changes no
      // triangle, it merges vertices that agree on everything.
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
      g = mergeVertices(g, 1e-4)
      // The edge band, off into a mesh of its own — see the note at the top.
      const { face, edge } = splitPebbleEdge(g)
      const mesh = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ name: 'PebblePanel' }))
      mesh.name = o.name
      mesh.userData.pebblePanel = true
      mesh.userData.pebbleEdge = false
      out.add(mesh)
      s.after += trisOf(face); s.panelsBefore += was; s.panelsAfter += trisOf(face); s.panels++
      if (edge) {
        const band = new THREE.Mesh(edge, new THREE.MeshStandardMaterial({ name: 'PebbleEdge' }))
        band.name = `${o.name} edge`
        band.userData.pebblePanel = true
        band.userData.pebbleEdge = true
        out.add(band)
        s.after += trisOf(edge); s.panelsAfter += trisOf(edge); s.edges++; s.edgeTris += trisOf(edge)
      }
      continue
    }

    // Hardware is finished as a flat colour, so its UVs go — every UV seam is a
    // split the simplifier would have to keep for nothing.
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k)
    const w = mergeVertices(g, 1e-4)
    const t0 = Date.now()
    const r = simplifyPart(w)
    if (!r.settled) kept.push(`${o.name} (${num(was)} triangles; worst ${r.worst.toFixed(3)} mm)`)
    const g2 = r.settled ? compact(w, r.index) : w

    for (const v of g2.attributes.position.array) {
      if (!Number.isFinite(v)) { problems.push(`${o.name}: NaN in its positions`); break }
    }
    const lost = Math.abs(1 - surfaceArea(g2) / surfaceArea(w))
    if (lost > s.areaWorst) { s.areaWorst = lost; s.areaName = o.name }
    if (lost > MAX_AREA_CHANGE) problems.push(`${o.name}: its surface area changed ${(lost * 100).toFixed(2)}% (limit ${MAX_AREA_CHANGE * 100}%) — collapsed, not simplified`)
    // Measured again on what is WRITTEN, independently — build-fly's lesson:
    // a model with no frame in it once reported "all present", because the
    // check read the original indexed into rather than the output.
    if (r.settled) {
      const moved = surfaceMove(w, g2)
      if (moved > MAX_MOVE_MM) problems.push(`${o.name}: its surface moved ${moved.toFixed(3)} mm (limit ${MAX_MOVE_MM})`)
      if (moved > s.worst) { s.worst = moved; s.worstName = o.name }
    }
    const box2 = new THREE.Box3().setFromBufferAttribute(g2.attributes.position)
    const boxMove = Math.max(...['x', 'y', 'z'].flatMap((a) => [Math.abs(box.min[a] - box2.min[a]), Math.abs(box.max[a] - box2.max[a])]))
    if (boxMove > MAX_MOVE_MM) problems.push(`${o.name}: its extent moved ${boxMove.toFixed(3)} mm`)

    const mesh = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ name: 'PebbleHardware' }))
    mesh.name = o.name
    mesh.userData.pebblePanel = false
    out.add(mesh)
    s.after += trisOf(g2)
    if (was > 100000 || process.env.VERBOSE) {
      say(`     ${pad(o.name, 18)} ${pad(num(was), 10)} -> ${pad(num(trisOf(g2)), 9)} worst ${r.worst.toFixed(3)} mm, ${r.rounds} round(s), ${((Date.now() - t0) / 1000).toFixed(0)} s`)
    }
    if ((n + 1) % 25 === 0) say(`     ... ${n + 1} of ${source.length} parts`)
  }

  if (out.children.length !== source.length + s.edges) problems.push(`${source.length + s.edges - out.children.length} part(s) went missing`)
  if (!s.edges) problems.push('no edge band found on any panel — nothing for the white edge to be')
  if (s.panelsAfter !== s.panelsBefore) problems.push(`the panels changed: ${num(s.panelsBefore)} -> ${num(s.panelsAfter)} triangles`)
  return { out, stats: { ...s, parts: out.children.length, kept }, problems }
}

async function main() {
  if (!fs.existsSync(SRC)) { say(`no pebble folder at ${SRC}`); return [] }
  const all = fs.readdirSync(SRC).filter((f) => /\.fbx$/i.test(f))
    .map((f) => ({ file: f, mtimeMs: fs.statSync(path.join(SRC, f)).mtimeMs }))
  const { kept: files, skipped } = newestPebbleFiles(all)
  for (const k of skipped) say(`  ${k.file}: not built — ${k.for} is the same Pebble, and newer`)
  if (!files.length) { say('no pebble models to build'); return [] }

  const results = []
  for (const file of files) {
    say(`  ${file}`)
    results.push({ file, ...(await build(file)) })
  }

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
    say(`\n  ${r.file}  ->  simplified/${name}  (${(glb.byteLength / 1048576).toFixed(1)} MB)`)
    say(`     triangles   ${pad(num(st.before), 11)} -> ${pad(num(st.after), 10)} ${(st.before / st.after).toFixed(1)}x lighter`)
    say(`     the panels  ${pad(num(st.panelsBefore), 11)} -> ${pad(num(st.panelsAfter), 10)} untouched (${st.panels} meshes)`)
    say(`     edge bands  ${st.edges} split off, ${num(st.edgeTris)} triangles, for the white edge`)
    say(`     worst any surface moved: ${st.worst.toFixed(3)} mm (${st.worstName}); limit ${MAX_MOVE_MM}`)
    say(`     worst area change:       ${(st.areaWorst * 100).toFixed(3)}% (${st.areaName})`)
    say(`     ${st.parts} parts, all present`)
    if (st.kept.length) say(`     kept as they came, would not settle under the limit: ${st.kept.join('; ')}`)
    done.push({ file: `pebble/simplified/${name}`, ...st })
  }
  return done
}

if (process.argv[1]?.endsWith('build-pebble.mjs')) {
  say(`Pebble — simplifying the hardware, panels untouched;`)
  say(`         no surface may move more than ${MAX_MOVE_MM} mm, measured both ways\n`)
  const done = await main()
  if (done.length) say(`\n${done.length} model(s) written to ${OUT}`)
}

export { main as buildPebble, MAX_MOVE_MM }
