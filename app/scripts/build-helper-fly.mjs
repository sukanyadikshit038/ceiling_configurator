// Make the Fly models in assets/fixed_presets/models/FLY lighter WITHOUT changing
// their shape.
//
//   node --max-old-space-size=8192 scripts/build-helper-fly.mjs [name] [--unhollowed] [--pebble] [--quick]
//
// Asked for as "i have put some models of fly and pebble in helper folder, we
// need to hollow it out as we did with other models, lets start with fly
// models". What was done to the other models is build-fly.mjs (Fly-4, Fly-8)
// and build-pebble.mjs (the Pebble): the felt kept exactly as it came, the
// hardware simplified, nothing moved that anybody could see. This is that, for
// the seven files supplied since:
//
//   Module Sets                  FLY 2 / 4 / 8 Modules Set
//   Direct Surface Mounting      2 Formation, 3 Formation, Flower
//   Direct Mount with Extensions Random
//
// THE ORIGINALS ARE NOT TOUCHED. Each is written as a .glb into a simplified/
// folder beside it — "Module Sets/simplified/FLY 4 Modules Set.glb". Delete the
// folder and nothing else changes. Pass part of a name to build only that one.
//
// ---------------------------------------------------------------------------
// what is in them
// ---------------------------------------------------------------------------
//
// The same as the first two Flys: almost all of the weight is in the metal and
// almost none in the felt anybody looks at. FLY 4 Modules Set is 2,055,686
// triangles; its two 1,050 mm rails are 1,232,376 of them, and its four wings
// 12,220. Random is 4.9 M, a million of them in 34 threaded studs.
//
// So, as before, the felt is left exactly as it came — every triangle and every
// UV, welded only — and the metal is simplified.
//
// Then "can u hollow them more?". Two things more, both to the metal only:
//
//   - the limit is 0.5 mm, not the Pebble's 0.1 — build-fly's own for the Fly-4
//     and Fly-8 the app already shows. Below a pixel from anywhere the room
//     view's camera can go (0.4 m away, ~0.2 - 0.5 mm a pixel);
//   - what NOBODY CAN SEE is removed — hollowing in the plain sense. Measured:
//     more than half of what was left of Flower could not be seen from any
//     direction at all: the faces of a fitting pressed against another, a
//     stud's shank inside its puck, ten inserts sealed between the two felt
//     faces of a wing. hidden-faces.mjs says which: a triangle stays if a ray
//     from it leaves the model in any direction, a margin round what stays is
//     kept, and a second look from fresh points and directions puts back
//     anything the first missed. A part with nothing left that can be seen is
//     removed whole, and named. The felt is never touched by any of it.
//
// --unhollowed also writes "<name> (unhollowed).glb", the same build without
// the hollowing, so a picture of the two can be compared pixel for pixel.
//
// ---------------------------------------------------------------------------
// "without changing the shape", as a number
// ---------------------------------------------------------------------------
//
// The Pebble's guarantee, not build-fly's older one: no surface may move more
// than MAX_MOVE_MM (0.5 mm), MEASURED both ways — every corner, edge midpoint
// and centre of every original triangle to the simplified surface, and back.
// pebble-simplify.mjs simplifies, measures, locks what moved too far and goes
// again until nothing does; a part that will not settle is kept as it came, and
// said. The geometry actually written is then measured once more by a check
// that knows nothing of how it was made. A part whose AREA changes by more than
// MAX_AREA_CHANGE has collapsed, not been simplified, and is refused. (Measured
// before hollowing: hollowing removes surface on purpose.)
//
// Each file stands alone: one that passes is written even if another is
// refused, because nothing loads these yet and a run over all seven is long.
//
// The files keep their own coordinates — these are Z-up and sit well away from
// the origin — because moving them is wiring them into the app, which is a
// separate step. Only meshes are written: the cameras the files carry are not.

import fs from 'node:fs'
import path from 'node:path'
import { ASSET_DIR } from '../../server/paths.mjs'

// FBXLoader and GLTFExporter reach for browser globals; the same stubs
// build-fly and build-pebble use — and a window, because these files carry
// cameras and FBXLoader sizes a camera from it.
globalThis.self = globalThis
globalThis.window ??= { innerWidth: 1920, innerHeight: 1080 }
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
const { simplifyPart, compact, surfaceArea, surfaceMove } = await import('./pebble-simplify.mjs')
const { simplifyParallel, CHUNK_MIN_TRIS } = await import('./simplify-parallel.mjs')
const { hiddenFaces } = await import('./hidden-faces.mjs')
const { isFlyWing, helperFlyFiles, outFileOf, presetSourceDir } = await import('./fly-parts.mjs')

const SRC = presetSourceDir(ASSET_DIR, 'FLY')
// --pebble: the fixed presets' PEBBLE folder's models instead — "hollow the wavy flow-
// half in pebble". The same build: their pebbles are felt panels the size of
// a wing (isFlyWing: not Metal, 300 mm two ways, no more than 800 mm along),
// their bended channels hardware however they are finished, being longer.
const PEBBLE_SRC = presetSourceDir(ASSET_DIR, 'Pebble')
const ROOT = process.argv.includes('--pebble') ? PEBBLE_SRC : SRC

/**
 * The most any surface of the metal may move, in millimetres, measured both
 * ways. build-fly's limit for the Fly-4 and Fly-8 the app shows; five times the
 * Pebble's, which these were first built to. Measured on Flower and FLY 4, from
 * the originals each time:
 *
 *   limit      Flower     FLY 4
 *   0.1 mm    116,463   270,202
 *   0.25       79,087   153,950
 *   0.5        65,839   115,094    <- here
 *   1          54,667    93,646
 *   2          46,377    81,258
 *
 * Past 0.5 each halving of detail buys less, and what goes is a thread's crests
 * and a chamfer's face — the detail a close look at a fitting is for.
 */
const MAX_MOVE_MM = 0.5

/**
 * The second look may put back at most this share of what the first would
 * remove. More, and the first look is too coarse to trust: refused.
 */
const MAX_PUT_BACK = 0.01

/**
 * How much a hardware part's surface AREA may change — the backstop for a
 * collapse, not the test of shape (the distance is). At 0.5 mm a thread may
 * lose its crests, and a thread flattened to its core loses about 13% of its
 * area; a part that has COLLAPSED loses nearly all of it. 25%.
 */
const MAX_AREA_CHANGE = 0.25

/**
 * --quick: "we want it quick ... we dont want it exactly identical". One pass
 * of the simplifier per hardware part, asked for this error in millimetres,
 * and NOTHING MEASURED — no rounds of measuring and locking, no surfaceMove on
 * what is written, no hollowing. Minutes become seconds; the price is that the
 * error is meshoptimizer's own estimate (it can stray past it at a sharp
 * crease) and hidden faces stay. The felt is as it came all the same.
 */
const QUICK = process.argv.includes('--quick')
const QUICK_ERROR_MM = 1
// At ~1 mm a 6 mm threaded stud loses its crests and some roundness — 25 to
// 32% of its area in the 2 Rings — which is coarse, not collapsed (a collapse
// loses nearly all). So the backstop is wider here.
const QUICK_AREA_CHANGE = 0.5
// A quick pass that keeps more than this share of a part was held back by its
// open edges; it goes again with them free.
const QUICK_STUCK = 0.5
// Quick mode welds the metal on POSITION ONLY, so a thread's crests are not
// seams the simplifier must keep (the 2 Module Chandelier's 120 mm threaded
// rods stayed ~7,300 triangles each welded on normals too), then gives the
// normals back creased: a hard edge wherever faces meet at more than this.
const QUICK_CREASE_DEG = 30
// And never more than this share of the part's own size: at 1 mm the
// Chandelier's 5 mm screw heads lost over half their area.
const QUICK_SHARE = 0.1
const { MeshoptSimplifier } = await import('meshoptimizer')
await MeshoptSimplifier.ready
const { toCreasedNormals } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')

const say = (s) => console.log(s)
const num = (n) => Math.round(n).toLocaleString('en-US')
const pad = (s, n) => String(s).padEnd(n)
const trisOf = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3
const materialOf = (o) => (Array.isArray(o.material) ? o.material : [o.material]).map((m) => m?.name ?? '').join('+')

async function build(file) {
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  const b = fs.readFileSync(file)
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
  root.updateMatrixWorld(true)

  const source = []
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) source.push(o) })

  const out = new THREE.Group()
  out.name = path.basename(file, path.extname(file))
  const problems = []
  const kept = []
  const s = { before: 0, after: 0, feltBefore: 0, feltAfter: 0, wings: 0, worst: 0, worstName: '', areaWorst: 0, areaName: '' }
  const t0 = Date.now()

  for (const [n, o] of source.entries()) {
    let g = o.geometry.clone()
    g.applyMatrix4(o.matrixWorld)
    const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position)
    const wing = isFlyWing(box.getSize(new THREE.Vector3()), materialOf(o))
    const was = trisOf(g)
    s.before += was

    if (wing) {
      // As it came: every triangle, every UV. Welded only, which changes no
      // triangle — it merges vertices that agree on everything.
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
      g = mergeVertices(g, 1e-4)
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'FlyWing' }))
      mesh.name = o.name
      mesh.userData.flyWing = true
      out.add(mesh)
      s.after += trisOf(g); s.feltBefore += was; s.feltAfter += trisOf(g); s.wings++
      continue
    }

    // Hardware is a flat colour, so its UVs go — every UV seam is a split the
    // simplifier would have to keep for nothing. Welded on position AND normal,
    // so a hard edge is a seam it keeps.
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k)
    const w = mergeVertices(g, 1e-4)
    const tp = Date.now()
    if (QUICK) {
      // One pass, unmeasured (see QUICK), on positions alone (QUICK_CREASE_DEG).
      // Open edges kept where they are — unless that leaves the part nearly
      // as it came, when it goes again with its edges free, by the same ~1 mm.
      const gp = g.clone()
      for (const k of Object.keys(gp.attributes)) if (k !== 'position') gp.deleteAttribute(k)
      const wp = mergeVertices(gp, 1e-4)
      const vp = wp.attributes.position
      const span = box.getSize(new THREE.Vector3())
      const err = Math.min(QUICK_ERROR_MM, QUICK_SHARE * Math.max(span.x, span.y, span.z))
      const quickPass = (flags) => MeshoptSimplifier.simplify(wp.index.array, vp.array, 3, 0, err, flags)[0]
      let qi = quickPass(['ErrorAbsolute', 'LockBorder'])
      if (qi.length > QUICK_STUCK * wp.index.count) qi = quickPass(['ErrorAbsolute'])
      const gq = qi.length ? mergeVertices(toCreasedNormals(compact(wp, qi), (QUICK_CREASE_DEG * Math.PI) / 180), 1e-4) : w
      if (qi.length) gq.normalizeNormals()
      for (const v of gq.attributes.position.array) {
        if (!Number.isFinite(v)) { problems.push(`${o.name}: NaN in its positions`); break }
      }
      const lostQ = Math.abs(1 - surfaceArea(gq) / surfaceArea(w))
      if (lostQ > s.areaWorst) { s.areaWorst = lostQ; s.areaName = o.name }
      if (lostQ > QUICK_AREA_CHANGE) problems.push(`${o.name}: its surface area changed ${(lostQ * 100).toFixed(2)}% (limit ${QUICK_AREA_CHANGE * 100}%) — collapsed, not simplified`)
      const mq = new THREE.Mesh(gq, new THREE.MeshStandardMaterial({ name: 'FlyHardware' }))
      mq.name = o.name
      mq.userData.flyWing = false
      out.add(mq)
      s.after += trisOf(gq)
      if (was > 100000 || process.env.VERBOSE) say(`     ${pad(o.name, 18)} ${pad(num(was), 10)} -> ${pad(num(trisOf(gq)), 9)} one pass, ${((Date.now() - tp) / 1000).toFixed(1)} s`)
      if ((n + 1) % 50 === 0) say(`     ... ${n + 1} of ${source.length} parts, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
      continue
    }
    // A part too big for one core — Large Round's 2.56 M-triangle spiral rail
    // — in slices, on many (simplify-parallel.mjs). The same limit, measured
    // the same way, and the joined part measured again below.
    const big = trisOf(w) > CHUNK_MIN_TRIS
    const r = big
      ? await simplifyParallel(w, { maxMove: MAX_MOVE_MM, targetError: MAX_MOVE_MM / 2 })
      : simplifyPart(w, { maxMove: MAX_MOVE_MM, targetError: MAX_MOVE_MM / 2 })
    if (big) say(`     ${o.name}: ${num(trisOf(w))} triangles simplified in ${r.slices} slices on worker threads${r.keptSlices ? `, ${r.keptSlices} kept as they came` : ''}`)
    if (!r.settled) kept.push(`${o.name} (${num(was)} triangles; worst ${r.worst.toFixed(3)} mm)`)
    const g2 = r.settled ? compact(w, r.index) : w

    for (const v of g2.attributes.position.array) {
      if (!Number.isFinite(v)) { problems.push(`${o.name}: NaN in its positions`); break }
    }
    const lost = Math.abs(1 - surfaceArea(g2) / surfaceArea(w))
    if (lost > s.areaWorst) { s.areaWorst = lost; s.areaName = o.name }
    if (lost > MAX_AREA_CHANGE) problems.push(`${o.name}: its surface area changed ${(lost * 100).toFixed(2)}% (limit ${MAX_AREA_CHANGE * 100}%) — collapsed, not simplified`)
    // Measured again on what is WRITTEN, independently of how it was made.
    if (r.settled) {
      const moved = surfaceMove(w, g2)
      if (moved > MAX_MOVE_MM) problems.push(`${o.name}: its surface moved ${moved.toFixed(3)} mm (limit ${MAX_MOVE_MM})`)
      if (moved > s.worst) { s.worst = moved; s.worstName = o.name }
    }
    const box2 = new THREE.Box3().setFromBufferAttribute(g2.attributes.position)
    const boxMove = Math.max(...['x', 'y', 'z'].flatMap((a) => [Math.abs(box.min[a] - box2.min[a]), Math.abs(box.max[a] - box2.max[a])]))
    if (boxMove > MAX_MOVE_MM) problems.push(`${o.name}: its extent moved ${boxMove.toFixed(3)} mm`)

    const mesh = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ name: 'FlyHardware' }))
    mesh.name = o.name
    mesh.userData.flyWing = false
    out.add(mesh)
    s.after += trisOf(g2)
    if (was > 100000 || process.env.VERBOSE) {
      say(`     ${pad(o.name, 18)} ${pad(num(was), 10)} -> ${pad(num(trisOf(g2)), 9)} worst ${r.worst.toFixed(3)} mm, ${r.rounds} round(s), ${((Date.now() - tp) / 1000).toFixed(0)} s`)
    }
    if ((n + 1) % 50 === 0) say(`     ... ${n + 1} of ${source.length} parts, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  }

  if (out.children.length !== source.length) problems.push(`${source.length - out.children.length} part(s) went missing`)
  s.simplified = s.after

  if (QUICK) {
    // Not hollowed (see QUICK).
    if (!s.wings) problems.push('no wing found — nothing the felt could go on')
    if (s.feltAfter !== s.feltBefore) problems.push(`the felt changed: ${num(s.feltBefore)} -> ${num(s.feltAfter)} triangles`)
    out.userData.flyBuild = { quick: true, targetErrorMm: QUICK_ERROR_MM, measured: false, hollowed: false }
    Object.assign(s, { hidden: 0, margin: 0, putBack: 0, sealed: [], hollowSeconds: 0 })
    return { out, unhollowed: null, stats: { ...s, parts: out.children.length, kept, seconds: (Date.now() - t0) / 1000 }, problems }
  }

  // ---- hollowing: what nobody can see goes ---------------------------------
  // The whole model in one, so everything can hide everything; only the metal
  // may go.
  const unhollowed = process.argv.includes('--unhollowed') ? out.clone() : null
  const meshes = [...out.children]
  let nTri = 0
  let nVert = 0
  for (const m of meshes) { nTri += trisOf(m.geometry); nVert += m.geometry.attributes.position.count }
  const pos = new Float32Array(nVert * 3)
  const index = new Uint32Array(nTri * 3)
  const partOf = new Uint32Array(nTri)
  const canGo = new Uint8Array(nTri)
  let v0 = 0
  let tAt = 0
  for (const [i, m] of meshes.entries()) {
    const g = m.geometry
    pos.set(g.attributes.position.array, v0 * 3)
    const ix = g.index.array
    for (let k = 0; k < ix.length; k++) index[tAt * 3 + k] = ix[k] + v0
    const n = ix.length / 3
    partOf.fill(i, tAt, tAt + n)
    if (!m.userData.flyWing) canGo.fill(1, tAt, tAt + n)
    v0 += g.attributes.position.count
    tAt += n
  }
  const th = Date.now()
  const hollow = await hiddenFaces({ pos, index, partOf, canGo })
  const sealed = []
  let at = 0
  for (const m of meshes) {
    const g = m.geometry
    const n = trisOf(g)
    if (m.userData.flyWing) { at += n; continue }
    const ix = g.index.array
    const stay = []
    for (let k = 0; k < n; k++) if (hollow.keep[at + k]) stay.push(ix[3 * k], ix[3 * k + 1], ix[3 * k + 2])
    at += n
    if (!stay.length) { sealed.push(m.name); out.remove(m); continue }
    if (stay.length !== ix.length) m.geometry = compact(g, Uint32Array.from(stay))
  }
  s.after = 0
  s.feltAfter = 0
  for (const m of out.children) {
    s.after += trisOf(m.geometry)
    if (m.userData.flyWing) s.feltAfter += trisOf(m.geometry)
  }
  s.hidden = hollow.removed
  s.margin = hollow.margin
  s.putBack = hollow.putBack
  s.sealed = sealed
  s.hollowSeconds = (Date.now() - th) / 1000
  if (hollow.putBack > MAX_PUT_BACK * (hollow.removed + hollow.putBack)) {
    problems.push(`the second look put back ${num(hollow.putBack)} of ${num(hollow.removed + hollow.putBack)} triangles (limit ${MAX_PUT_BACK * 100}%) — the first look is too coarse to trust`)
  }
  if (out.children.length + sealed.length !== source.length) problems.push(`${source.length - out.children.length - sealed.length} part(s) went missing`)
  if (!s.wings) problems.push('no wing found — nothing the felt could go on')
  if (s.feltAfter !== s.feltBefore) problems.push(`the felt changed: ${num(s.feltBefore)} -> ${num(s.feltAfter)} triangles`)
  out.userData.flyBuild = { maxMoveMm: MAX_MOVE_MM, hollowed: true, hiddenRemoved: hollow.removed, sealedParts: sealed.length }
  return { out, unhollowed, stats: { ...s, parts: out.children.length, kept, seconds: (Date.now() - t0) / 1000 }, problems }
}

async function main(only) {
  const files = helperFlyFiles(ROOT).filter((f) => !only || path.basename(f).toLowerCase().includes(only.toLowerCase()))
  if (!files.length) { say(`no models${only ? ` matching "${only}"` : ''} in ${ROOT}`); return { done: [], refused: [] } }

  const done = []
  const refused = []
  for (const file of files) {
    const rel = path.relative(ROOT, file)
    say(`\n  ${rel}`)
    const r = await build(file)
    if (r.problems.length) {
      say('     REFUSED — not written:')
      for (const p of r.problems) say(`       ${p}`)
      refused.push({ file: rel, problems: r.problems })
      continue
    }
    const glb = await new Promise((res, rej) => { new GLTFExporter().parse(r.out, res, rej, { binary: true }) })
    const to = outFileOf(file)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    const extra = r.unhollowed ? [[to.replace(/\.glb$/, ' (unhollowed).glb'), r.unhollowed]] : []
    for (const [where, what] of [[to, null], ...extra]) {
      const bytes = what ? await new Promise((res, rej) => { new GLTFExporter().parse(what, res, rej, { binary: true }) }) : glb
      fs.writeFileSync(where, Buffer.from(bytes))
    }
    const st = r.stats
    const was = fs.statSync(file).size
    say(`     -> ${path.relative(ROOT, to)}  ${(was / 1048576).toFixed(1)} MB -> ${(glb.byteLength / 1048576).toFixed(1)} MB`)
    say(`     triangles   ${pad(num(st.before), 11)} -> ${pad(num(st.after), 10)} ${(st.before / st.after).toFixed(1)}x lighter`)
    if (QUICK) say(`       --quick: one pass at ~${QUICK_ERROR_MM} mm, not measured, not hollowed`)
    else {
      say(`       simplified to ${num(st.simplified)}, then hollowed: ${num(st.hidden)} that nobody can see removed (${st.hollowSeconds.toFixed(0)} s)`)
      say(`       kept as a margin ${num(st.margin)}; put back on a second look ${num(st.putBack)}`)
    }
    if (st.sealed.length) say(`       sealed inside, removed whole: ${st.sealed.length} part(s) — ${st.sealed.join(', ')}`)
    say(`     the felt    ${pad(num(st.feltBefore), 11)} -> ${pad(num(st.feltAfter), 10)} untouched (${st.wings} felt pieces)`)
    if (!QUICK) say(`     worst any surface moved: ${st.worst.toFixed(3)} mm (${st.worstName}); limit ${MAX_MOVE_MM}`)
    say(`     worst area change:       ${(st.areaWorst * 100).toFixed(3)}% (${st.areaName})`)
    say(`     ${st.parts} parts${st.sealed.length ? ` (and ${st.sealed.length} that cannot be seen)` : ', all present'}; ${st.seconds.toFixed(0)} s`)
    if (st.kept.length) say(`     kept as they came, would not settle under the limit: ${st.kept.join('; ')}`)
    done.push({ file: rel, out: path.relative(ROOT, to), bytesBefore: was, bytesAfter: glb.byteLength, ...st })
  }
  if (refused.length) process.exitCode = 1
  return { done, refused }
}

if (process.argv[1]?.endsWith('build-helper-fly.mjs')) {
  if (QUICK) {
    say('Fly (helper) --quick — the hardware simplified in one pass, the felt untouched;')
    say(`               about ${QUICK_ERROR_MM} mm, not measured, not hollowed`)
  } else {
    say('Fly (helper) — simplifying the hardware and hollowing it, the felt untouched;')
    say(`               no surface may move more than ${MAX_MOVE_MM} mm, measured both ways`)
  }
  const { done, refused } = await main(process.argv.slice(2).find((a) => !a.startsWith('--')))
  say(`\n${done.length} written${refused.length ? `, ${refused.length} refused` : ''}`)
}

export { main as buildHelperFly, MAX_MOVE_MM, MAX_AREA_CHANGE, MAX_PUT_BACK }
