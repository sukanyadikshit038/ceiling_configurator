// Splitting an imported model into its fins and the hardware that hangs them.
//
// A supplier's file is an installation, not a single object: a run of identical
// fins, plus a clamp or two per fin and sometimes a rod above each clamp. To
// configure a fin individually — or to rebuild the run at a different count and
// spacing — those parts have to be told apart.
//
// Getting this wrong is the classic failure here, and it has already happened
// once: the largest group of meshes is NOT the fins. Baffle Curve has 13 fins
// and 26 clamps; baffle.fbx has 8 fins, 24 clamps and 24 rods. Picking by
// popularity would choose the clamps in both.
//
// Two tests do the work, and both are needed:
//
//   longest dimension is horizontal   a fin lies down, a hanger rod stands up.
//                                     Rods are just as slender as fins.
//   aspect ratio >= 10:1              a fin is long and thin. Clamps are chunky
//                                     — 6.5:1 in baffle.fbx, and the curved
//                                     clamps in Baffle Curve fail the first
//                                     test anyway.
//
// Both are ratios, so neither depends on the file's units or the scale it was
// authored at.

import * as THREE from 'three'
import { addHairline, UNIT_AXIS } from './hairline.js'
import { finFinish, finSizeMm, CLAMP_FINISH, shapeMirrors } from './catalog.js'

export const FIN_ASPECT = 10

// Suspension drawn between the file's own hardware and the slab. A unit
// cylinder stretched per instance, so every rod shares one geometry.
const ROD_GEO = new THREE.CylinderGeometry(1, 1, 1, 8)
const ROD_RADIUS = 0.006

/**
 * How far apart the rods that hang a cross rail are. The Box installation
 * hangs each 1.8 m rail from three rods 589 and 609 mm apart, so a rail of any
 * length gets one about every 600 mm — never fewer than two.
 */
export const RAIL_ROD_SPACING_M = 0.6

/** A part counts as spanning the run once it reaches this many fin pitches across. */
export const SPAN_PITCHES = 1.5
const ROD_MAT = new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.5, metalness: 0.6 })
ROD_MAT.userData.shared = true

// One material for every clamp in the scene, from the catalogue. Shared, so
// disposing a run leaves it alone the way it leaves the rod material alone.
const CLAMP_MAT = new THREE.MeshStandardMaterial({
  color: new THREE.Color(CLAMP_FINISH.hex),
  roughness: CLAMP_FINISH.roughness,
  metalness: CLAMP_FINISH.metalness,
})
CLAMP_MAT.userData.shared = true

const sizeOf = (mesh) => {
  mesh.geometry.computeBoundingBox()
  const b = mesh.geometry.boundingBox
  return new THREE.Vector3(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
}

const centreOf = (mesh) => {
  mesh.geometry.computeBoundingBox()
  return mesh.geometry.boundingBox.getCenter(new THREE.Vector3())
}

/** Is this mesh shaped like a fin: lying down, long and thin? */
export function looksLikeFin(size) {
  const horizontal = Math.max(size.x, size.z)
  const smallest = Math.min(size.x, size.y, size.z)
  if (smallest <= 0) return false
  return horizontal >= size.y && horizontal / smallest >= FIN_ASPECT
}

const median = (xs) => {
  const a = [...xs].sort((p, q) => p - q)
  return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
}

const spanXZ = (pts) => {
  let minX = Infinity; let maxX = -Infinity
  let minZ = Infinity; let maxZ = -Infinity
  for (const [x, z] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
  }
  return { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ }
}

/**
 * Put a hanger's top ring back into shape — in memory, never on disk.
 *
 * Flow.fbx ships with ONE vertex of ONE hanger's top ring 11.65 mm out, where
 * its fifteen neighbours sit at 2.9 mm. The two hangers are otherwise the same
 * mesh vertex for vertex, so the wire is a cone drawn from that ring down to
 * the one at the bottom, and a single displaced vertex splays one facet open
 * along the whole length of it. One row of every Baffle Curve run renders with
 * a wire that juts sideways; the other row is clean. It is a fault in the
 * delivered file, not in how we draw it — confirmed against the untouched
 * original.
 *
 * The supplier's file is left exactly as sent, and `npm run manifest` reports
 * the defect so a corrected re-export can be asked for.
 *
 * Only an unmistakable stray is moved. Two guards, because a false positive
 * here would deform a part that is simply not round: at most a quarter of the
 * ring may be out of line, and what remains once they are set aside has to be
 * round to within a third, measured about its own centre. A clamp's rectangular
 * top fails the second test by a mile — its corners sit five times further out
 * than its edge midpoints — so nothing happens to it.
 */
export function repairHangerRing(geometry) {
  // What was done to a geometry is a property OF that geometry, so it is
  // recorded there. analyseFins runs twice per load by design — once to work
  // out which way the model is turned, once again afterwards in the
  // coordinates the renderer uses — and the repair happens on the first pass.
  // Without this the second pass finds a ring that is already straight, and
  // reports a clean file. The fault would then be fixed and invisible, which
  // is the worst of both: nobody asks the supplier for a corrected export.
  if ('ringRepair' in geometry.userData) return geometry.userData.ringRepair
  const done = (report) => { geometry.userData.ringRepair = report; return report }

  geometry.computeBoundingBox()
  const b = geometry.boundingBox
  const cut = b.max.y - Math.max((b.max.y - b.min.y) * 0.01, 1e-5)
  const pos = geometry.attributes.position

  // Distinct POSITIONS, not raw vertices. This ring is 16 points stored as 90
  // vertices, duplicated unevenly between the faces that share them, so any
  // statistic taken over the raw list is weighted by how many triangles happen
  // to meet at each corner — enough to throw the centre off and make a clean
  // ring look misshapen.
  const at = new Map()
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < cut) continue
    const key = `${pos.getX(i).toFixed(7)},${pos.getZ(i).toFixed(7)}`
    if (!at.has(key)) at.set(key, { x: pos.getX(i), z: pos.getZ(i), verts: [] })
    at.get(key).verts.push(i)
  }
  const pts = [...at.values()]
  if (pts.length < 8) return done(null)

  // a first, rough centre — a median survives one bad point, a mean does not
  let cx = median(pts.map((q) => q.x))
  let cz = median(pts.map((q) => q.z))
  const radius = (q) => Math.hypot(q.x - cx, q.z - cz)
  const rough = median(pts.map(radius))
  if (!(rough > 0)) return done(null)

  const strays = pts.filter((q) => radius(q) > rough * 2)
  const rest = pts.filter((q) => radius(q) <= rough * 2)
  if (!strays.length || strays.length > pts.length * 0.25 || rest.length < 6) return done(null)

  // Now the real centre, from what is left: the midpoint of its extent, which
  // is what the centre of a ring IS. Re-centring matters — measured about the
  // first guess, a good ring still reads as 1.46 out of round, because the
  // stray drags the median with it.
  cx = (Math.min(...rest.map((q) => q.x)) + Math.max(...rest.map((q) => q.x))) / 2
  cz = (Math.min(...rest.map((q) => q.z)) + Math.max(...rest.map((q) => q.z))) / 2
  const good = rest.map(radius)
  const typical = median(good)
  const spread = Math.max(...good) / Math.min(...good)
  if (!(Math.min(...good) > 0) || spread > 1.35) return done(null)

  const was = Math.max(...strays.map(radius))
  for (const q of strays) {
    const pull = typical / radius(q)
    const x = cx + (q.x - cx) * pull
    const z = cz + (q.z - cz) * pull
    for (const i of q.verts) { pos.setX(i, x); pos.setZ(i, z) }
  }
  pos.needsUpdate = true
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return done({
    moved: strays.length,
    of: pts.length,
    verts: strays.reduce((n, q) => n + q.verts.length, 0),
    // HOW FAR OUT, as a multiple of the ring's own radius — deliberately not a
    // length. This runs on the first of the two analysis passes, before the
    // model is scaled to metres, so any distance recorded here would be in the
    // file's own units and would read as 12506.8 mm the moment someone treated
    // it as metres. A ratio cannot be misread that way, and it is the more
    // useful number anyway: the ring's actual size is already in the manifest.
    ratio: +(was / typical).toFixed(2),
  })
}

/**
 * Where a hanger has no wire modelled at all, stop pretending it has one.
 *
 * Baffle Curve's hanger is a hook and a tip and NOTHING BETWEEN THEM: above the
 * fin there are exactly two rings of geometry, the hook at 160 x 40 mm and the
 * tip at 2.4 x 3.6 mm, 136 mm apart, joined by 32 triangles that each span the
 * whole 412 mm. The file lofts the hook straight to a point. Drawn, that is a
 * spike — fat where it leaves the baffle, converging as it climbs, thin at the
 * ceiling — and because the two hooks are different depths (47 mm and 37 mm)
 * one row of the run looks noticeably chunkier than the other.
 *
 * A real hanger is a hook with a wire of ONE thickness rising out of it. So the
 * tip ring is brought down to just above the hook, which turns the loft into a
 * short transition, and the rod this renderer already draws carries the whole
 * visible length at the wire's own measured thickness. Both rows then read as
 * the same straight wire.
 *
 * Left strictly alone where a wire IS modelled. The test is whether there is
 * any geometry near the wire's axis just below the tip: baffle.fbx's hanger has
 * a ring there 28 mm across against a 22 mm tip, which is a rod with a slight
 * taper and nobody's problem. Baffle Curve has nothing within 30 mm of its own
 * axis, because the only thing down there is the hook.
 *
 * In memory only. The file on disk is never written.
 */
export function shortenHangerToHook(geometry, section) {
  if ('hangerShortened' in geometry.userData) return geometry.userData.hangerShortened
  const done = (r) => { geometry.userData.hangerShortened = r; return r }
  if (!section?.w) return done(null)

  geometry.computeBoundingBox()
  const b = geometry.boundingBox
  const pos = geometry.attributes.position
  const height = b.max.y - b.min.y
  if (!(height > 0)) return done(null)
  const cut = b.max.y - Math.max(height * 0.01, 1e-5)

  const tip = []
  let restTop = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y >= cut) tip.push(i)
    else if (y > restTop) restTop = y
  }
  if (!tip.length || !Number.isFinite(restTop)) return done(null)

  // Is a wire actually modelled? Anything near the wire's own axis, in the band
  // just below the tip, means yes — and then this must not touch it.
  const reach = Math.max(section.w, section.d) * 1.5 // three times the radius
  const band = Math.max(height * 0.02, 1e-5)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y >= cut || y < restTop - band) continue
    if (Math.hypot(pos.getX(i) - section.x, pos.getZ(i) - section.z) <= reach) return done(null)
  }

  // a transition one wire-thickness tall, so the loft is a short taper rather
  // than a zero-height sliver the renderer has to shade
  const newTop = restTop + Math.max(section.w, section.d)
  if (newTop >= b.max.y) return done(null)
  const was = b.max.y
  for (const i of tip) pos.setY(i, newTop)
  pos.needsUpdate = true
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return done({ moved: tip.length, from: +was.toFixed(5), to: +newTop.toFixed(5) })
}

/**
 * The cross-section of a hanger's SHAFT, taken at the top of the piece.
 *
 * The top is where the drawn extension takes over, so it is the section that
 * has to match. Not the bounding box: these hangers taper badly. Baffle Curve's
 * is a hooked wire modelled as one mesh, 372 mm across at the hook and 5.4 mm
 * at the top, and baffle.fbx's rod is 73 mm at its bottom flange against a
 * 22 mm shaft.
 *
 * The slice can catch more than the shaft, and did: Baffle Curve's second
 * hanger puts a SINGLE vertex of the hook at the same height as the wire, 10 mm
 * to the side. That measured the shaft as a 15 mm strap and drew a rod three
 * times too thick on the back row while the front row was right. So strays are
 * trimmed off before the section is measured; a lone corner is not a shaft.
 */
export function shaftSection(geometry) {
  geometry.computeBoundingBox()
  const b = geometry.boundingBox
  const cut = b.max.y - Math.max((b.max.y - b.min.y) * 0.01, 1e-5)
  const pos = geometry.attributes.position
  let pts = []
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) >= cut) pts.push([pos.getX(i), pos.getZ(i)])
  }
  if (!pts.length) return null

  // Drop anything far outside the crowd. Distance from the MEDIAN point, not
  // from the mean or the box: a single stray vertex moves both of those, which
  // is the whole problem. Three times the median distance is well clear of any
  // real section — a circle's vertices all sit at one distance — while the
  // stray that caused this sits at four times it.
  //
  // Single-linkage clustering was the obvious alternative and is wrong here: a
  // shaft modelled with four vertices has neighbours as far apart as the shaft
  // is wide, so any threshold that separates the stray also shatters the shaft.
  for (let pass = 0; pass < 3 && pts.length >= 4; pass++) {
    const cx = median(pts.map((q) => q[0]))
    const cz = median(pts.map((q) => q[1]))
    const away = pts.map((q) => Math.hypot(q[0] - cx, q[1] - cz))
    const typical = median(away)
    if (!(typical > 0)) break
    const keep = pts.filter((q, i) => away[i] <= typical * 3)
    if (keep.length === pts.length || keep.length < 3) break
    pts = keep
  }

  const e = spanXZ(pts)
  if (!(e.w > 0) && !(e.d > 0)) return null
  return {
    x: +((e.minX + e.maxX) / 2).toFixed(5),
    z: +((e.minZ + e.maxZ) / 2).toFixed(5),
    w: +e.w.toFixed(5),
    d: +e.d.toFixed(5),
  }
}

/**
 * The part of the texture a fin's two BIG faces actually use: { u: [lo, hi],
 * v: [lo, hi] }, over the triangles that face along z. Null without UVs.
 *
 * Measured because "the UVs run 0..1" is true of the fin and not of its faces.
 * Blade Standard was laid out for tiling, and normaliseFinUV rescales over the
 * WHOLE fin, edges included — which leaves the faces anyone looks at in
 * v 0.933..1, seven per cent of the map. Flow's own layout puts them in
 * 0.279..0.721. A finish that is merely tinted or speckled cannot tell; one
 * cut from a photographed panel to scale shows a sliver of it, and Univic
 * Strip's grooves — 13 mm apart — never crossed a face at all. Knowing the band,
 * the cut can be stretched to fill it.
 *
 * Read-only: it measures the geometry, it does not change it.
 */
export function faceUVBand(geometry) {
  const pos = geometry?.attributes?.position
  const uv = geometry?.attributes?.uv
  if (!pos || !uv) return null
  const idx = geometry.index
  const n = idx ? idx.count : pos.count
  const at = (k) => (idx ? idx.getX(k) : k)
  let u0 = Infinity; let u1 = -Infinity; let v0 = Infinity; let v1 = -Infinity
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3()
  for (let t = 0; t + 2 < n; t += 3) {
    const i = at(t); const j = at(t + 1); const k = at(t + 2)
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, j); c.fromBufferAttribute(pos, k)
    const nrm = b.clone().sub(a).cross(c.clone().sub(a))
    const len = nrm.length()
    if (!(len > 0) || Math.abs(nrm.z / len) < 0.9) continue   // not a big face
    for (const q of [i, j, k]) {
      const u = uv.getX(q); const v = uv.getY(q)
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
  }
  if (!(u1 > u0) || !(v1 > v0)) return null
  return { u: [u0, u1], v: [v0, v1] }
}

/**
 * Give a fin texture coordinates when its file ships none.
 *
 * Blade Tapered arrived with no UV attribute at all. A material with a map but
 * no UVs samples the same texel for every fragment, so the fin renders in ONE
 * FLAT COLOUR taken from somewhere in the photograph — which looks like the
 * finish being ignored and a plain colour applied in its place. Every textured
 * finish was affected, not just the ombré it was noticed on.
 *
 * A fin is a slab, so a planar projection onto its length and depth is the
 * mapping any of these finishes want: u along the run, v down the face. That is
 * what the ombré crop assumes when it puts the fade along u, and what a weave
 * or a grain assumes for its repeat.
 *
 * Projecting from world x and y also means both faces come out agreeing about
 * which way the texture runs, so the mirror-image problem matchFaceUVs exists
 * for cannot arise on a fin that goes through here.
 *
 * Must run on a model already in its final orientation, for the same reason
 * matchFaceUVs must: it reads x as the length of the fin, and the loader's
 * quarter turn is what makes that true.
 */
export function planarFinUV(geometry) {
  if (geometry.attributes.uv) return null
  const pos = geometry.attributes.position
  if (!pos) return null
  geometry.computeBoundingBox()
  const b = geometry.boundingBox
  const w = b.max.x - b.min.x
  const h = b.max.y - b.min.y
  if (!(w > 0) || !(h > 0)) return null

  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - b.min.x) / w
    uv[i * 2 + 1] = (pos.getY(i) - b.min.y) / h
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return { generated: pos.count }
}

/**
 * Bring a fin's texture coordinates into the 0..1 the finishes assume.
 *
 * Blade Standard's fin is mapped for TILING: its u runs -109.4 to 109.4, which
 * says "repeat this texture 219 times along the fin". Every finish here assumes
 * the opposite convention — one span of the map across the face, with any
 * repeat set on the texture afterwards — and a photographed panel is clamped to
 * its edges, so coordinates that far out sample the edge texel. Measured, 22 of
 * its 36 vertices landed outside the panel, and the fin rendered in one flat
 * colour taken from the edge. It looks exactly like the finish being ignored.
 *
 * Rescaled per axis over the fin's own extent, so the direction of the mapping
 * survives and matchFaceUVs can still tell the two faces apart afterwards.
 *
 * A file already in the right convention is left alone — Baffle Curve's u runs
 * -0.0006 to 1.0006 and its v covers the middle 44% of the map, which is a
 * mapping someone meant, not a tiling count.
 */
export function normaliseFinUV(geometry) {
  const uv = geometry.attributes.uv
  if (!uv || uv.count === 0) return null

  let minU = Infinity; let maxU = -Infinity
  let minV = Infinity; let maxV = -Infinity
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i); const v = uv.getY(i)
    minU = Math.min(minU, u); maxU = Math.max(maxU, u)
    minV = Math.min(minV, v); maxV = Math.max(maxV, v)
  }

  // a little slack, because an honest 0..1 map can round a hair past its ends
  const ok = (lo, hi) => lo >= -0.05 && hi <= 1.05
  if (ok(minU, maxU) && ok(minV, maxV)) return null

  const spanU = maxU - minU
  const spanV = maxV - minV
  if (!(spanU > 0) || !(spanV > 0)) return null

  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) - minU) / spanU, (uv.getY(i) - minV) / spanV)
  }
  uv.needsUpdate = true
  return {
    was: { u: [+minU.toFixed(3), +maxU.toFixed(3)], v: [+minV.toFixed(3), +maxV.toFixed(3)] },
    repeats: +Math.max(spanU, spanV).toFixed(1),
  }
}

/**
 * Make a fin's two faces read a texture the same way round in the room.
 *
 * A fin is a slab, and a modeller lays its front and back out as mirror images
 * — which is the natural thing to do and invisible on a weave, a grain or a
 * flat colour. On a GRADIENT it is not invisible at all: Baffle Curve's fin has
 * u falling as x rises on the front and rising on the back, so one side of the
 * baffle fades left-to-right and the other right-to-left. Alternating the fins
 * then makes it worse rather than better, because each fin already disagrees
 * with itself.
 *
 * The intent is that a fin fades one way on BOTH its sides, and the next fin
 * the other way. That needs the two faces to agree first.
 *
 * Only the back is moved, and only when it disagrees: the front keeps exactly
 * the mapping the file gives it, so nothing that looks right today changes.
 * Mirroring is about the back face's own u extent rather than about 1, because
 * a fin's UVs need not fill 0..1 and mirroring about the wrong axis would slide
 * the texture off the fin instead of reversing it.
 *
 * Must run on a model that is already in its final orientation: it reads the
 * x and z axes to tell a face from an end, and those are what the loader's
 * quarter turn exchanges. Called from loadWhole after that turn, never from
 * analyseFins, which runs once before it.
 *
 * Refuses rather than guesses when a vertex is shared between the two faces —
 * moving it would drag the front along with the back. On a slab the faces have
 * opposite normals and so do not share vertices, but a smooth-shaded or welded
 * export could, and a corrupted front face is worse than a mismatched one.
 *
 * AND OVER THE SAME SPAN. Agreeing on direction was not enough. Blade
 * Standard lays its two faces side by side in one strip of the map — the front
 * on u 0..0.5, the back on 0.5..1 — so each side wears a different half of
 * whatever it is given. Reported on a Signature Ombré VMT: "the color on one
 * side of the fin is lighter from the other side" — one face had the pale half
 * of the fade and the other the dark half. So the back is also stretched onto
 * the front's span, and every point along the fin then reads the same place in
 * the map on both sides. faceUVBand, run after this, measures that span.
 */
export function matchFaceUVs(geometry) {
  if ('uvFacesMatched' in geometry.userData) return geometry.userData.uvFacesMatched
  const done = (r) => { geometry.userData.uvFacesMatched = r; return r }

  const pos = geometry.attributes.position
  const uv = geometry.attributes.uv
  if (!pos || !uv) return done(null)
  const index = geometry.index
  const count = index ? index.count : pos.count
  const at = (i) => (index ? index.getX(i) : i)

  const side = { front: { verts: new Set(), sense: 0 }, back: { verts: new Set(), sense: 0 } }
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3()
  const e1 = new THREE.Vector3(); const e2 = new THREE.Vector3(); const n = new THREE.Vector3()

  for (let t = 0; t + 2 < count; t += 3) {
    const i0 = at(t); const i1 = at(t + 1); const i2 = at(t + 2)
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2)
    e1.subVectors(b, a); e2.subVectors(c, a); n.crossVectors(e1, e2)
    const area = n.length()
    if (area < 1e-12) continue
    // the fin's two big faces point along z; edges and ends are not our business
    if (Math.abs(n.z) < area * 0.7) continue
    const s = side[n.z > 0 ? 'front' : 'back']
    s.verts.add(i0); s.verts.add(i1); s.verts.add(i2)
    for (const [p0, p1] of [[i0, i1], [i1, i2], [i2, i0]]) {
      const dx = pos.getX(p1) - pos.getX(p0)
      if (Math.abs(dx) < 1e-9) continue
      s.sense += Math.sign((uv.getX(p1) - uv.getX(p0)) / dx)
    }
  }

  const fs2 = Math.sign(side.front.sense)
  const bs = Math.sign(side.back.sense)
  if (!fs2 || !bs) return done(null)          // only one face, or no lengthwise run

  const span = (verts) => {
    let lo = Infinity; let hi = -Infinity
    for (const i of verts) { const u = uv.getX(i); lo = Math.min(lo, u); hi = Math.max(hi, u) }
    return [lo, hi]
  }
  const [flo, fhi] = span(side.front.verts)
  const [blo, bhi] = span(side.back.verts)
  const turned = fs2 !== bs
  const respanned = Math.abs(flo - blo) > 1e-6 || Math.abs(fhi - bhi) > 1e-6
  if (!turned && !respanned) return done({ moved: 0 })   // already agree; nothing to do
  if (!(bhi > blo)) return done(null)

  for (const i of side.back.verts) {
    if (side.front.verts.has(i)) return done(null) // welded; leave well alone
  }

  // Turned round where it ran the other way, and laid over the front's span.
  const k = (fhi - flo) / (bhi - blo)
  for (const i of side.back.verts) {
    const u = uv.getX(i)
    uv.setX(i, flo + (turned ? bhi - u : u - blo) * k)
  }
  uv.needsUpdate = true
  return done({ moved: side.back.verts.size, turned, respanned })
}

/**
 * THE EDGE BAND AND THE ENDS, MAPPED AS THE FACES ARE. Reported, with a
 * picture of the bottom edges of Wood Classic VMT fins circled: "on the edge
 * band of the baffles, the textures appear distorted". Blade's file maps its
 * edges with the fin's LENGTH running along v — across the sheet, the grain
 * turned sideways — and barely any u, so the veneer was drawn across the edge
 * and squashed. Only the two big faces were matched (matchFaceUVs, "edges and
 * ends are not our business").
 *
 * So a face's own mapping is read off the front face — u per unit of x, v per
 * unit of y, fitted by least squares — and the thin faces are mapped as a
 * box-mapped panel's are (boxUV): an EDGE (facing up or down) takes u from x,
 * exactly as the face does, so the grain runs along it; and v a slice from 0
 * across its thickness (z) at the face's own rate. An END (facing along x)
 * takes v from y as the face does, and u a slice from 0 across z at the
 * face's u rate. trueScaleEdges then re-slices both at the size the fin is
 * drawn, as it does a Box's (the unit's `uvEdges`). Curved and slanted faces,
 * and a fin whose thin faces share corners with its big ones, are left as
 * they are; so is a Box, mapped at build. Returns { edges, ends } changed,
 * or null.
 */
export function matchEdgeUVs(geometry) {
  if ('uvEdgesMatched' in geometry.userData) return geometry.userData.uvEdgesMatched
  const done = (r) => { geometry.userData.uvEdgesMatched = r; return r }
  const pos = geometry.attributes.position
  const uv = geometry.attributes.uv
  if (!pos || !uv) return done(null)
  const index = geometry.index
  const count = index ? index.count : pos.count
  const at = (i) => (index ? index.getX(i) : i)
  const big = new Set()
  const front = []
  const edge = new Set()
  const end = new Set()
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3()
  const e1 = new THREE.Vector3(); const e2 = new THREE.Vector3(); const n = new THREE.Vector3()
  for (let t = 0; t + 2 < count; t += 3) {
    const tri = [at(t), at(t + 1), at(t + 2)]
    a.fromBufferAttribute(pos, tri[0]); b.fromBufferAttribute(pos, tri[1]); c.fromBufferAttribute(pos, tri[2])
    e1.subVectors(b, a); e2.subVectors(c, a); n.crossVectors(e1, e2)
    const area = n.length()
    if (area < 1e-12) continue
    if (Math.abs(n.z) >= area * 0.7) {
      for (const i of tri) big.add(i)
      if (n.z > 0) front.push(...tri)
    } else if (Math.abs(n.y) >= area * 0.9) {
      for (const i of tri) edge.add(i)
    } else if (Math.abs(n.x) >= area * 0.9) {
      for (const i of tri) end.add(i)
    }
  }
  if (front.length < 3 || (!edge.size && !end.size)) return done(null)
  // welded to the big faces: a corner cannot carry two mappings
  for (const i of edge) if (big.has(i)) return done(null)
  for (const i of end) if (big.has(i)) return done(null)
  // the face's mapping, u = au * x + bu and v = av * y + bv
  const fit = (xs, ys) => {
    const m = xs.length
    let sx = 0; let sy = 0; let sxx = 0; let sxy = 0
    for (let k = 0; k < m; k++) { sx += xs[k]; sy += ys[k]; sxx += xs[k] * xs[k]; sxy += xs[k] * ys[k] }
    const d = m * sxx - sx * sx
    if (Math.abs(d) < 1e-12) return null
    const s = (m * sxy - sx * sy) / d
    return [s, (sy - s * sx) / m]
  }
  const fu = fit(front.map((i) => pos.getX(i)), front.map((i) => uv.getX(i)))
  const fv = fit(front.map((i) => pos.getY(i)), front.map((i) => uv.getY(i)))
  if (!fu || !fv || !fu[0] || !fv[0]) return done(null)
  let zMin = Infinity
  for (const i of [...edge, ...end]) zMin = Math.min(zMin, pos.getZ(i))
  for (const i of edge) uv.setXY(i, fu[0] * pos.getX(i) + fu[1], Math.abs(fv[0]) * (pos.getZ(i) - zMin))
  for (const i of end) uv.setXY(i, Math.abs(fu[0]) * (pos.getZ(i) - zMin), fv[0] * pos.getY(i) + fv[1])
  uv.needsUpdate = true
  return done({ edges: edge.size, ends: end.size })
}

/**
 * Analyse a normalised model (flat group, metres, top at y = 0, centred).
 *
 * Returns null when nothing in the file looks like a run of fins — a single
 * sculpted object, say. The caller then treats the file as one whole thing,
 * which is what it did before any of this existed.
 */
export function analyseFins(object) {
  if (!object?.children?.length) return null

  // A RAIL HANGER (build-box: one supplied rod, as its fittings) is no fin and
  // no fin's hardware: it hangs the rails, at positions the run decides.
  const isRailHanger = (m) => /^RailHanger(Foot|Head|Shaft)/.test(m.name)
  const railHangerParts = object.children.filter((o) => o.isMesh && isRailHanger(o))
  const meshes = object.children.filter((o) => o.isMesh && o.geometry?.attributes?.position && !isRailHanger(o))
  if (!meshes.length) return null

  const described = meshes.map((mesh) => {
    const size = sizeOf(mesh)
    const centre = centreOf(mesh)
    return { mesh, size, centre, isFinShaped: looksLikeFin(size) }
  })

  // Group the fin-shaped meshes by shape; identical fins share a signature, so
  // the largest such group is the run. A file with two fin profiles keeps the
  // dominant one and leaves the rest as hardware, which is the safe way round:
  // an unrecognised fin still renders, it just is not individually addressable.
  const sig = (d) => [
    d.mesh.geometry.attributes.position.count,
    d.size.x.toFixed(3), d.size.y.toFixed(3), d.size.z.toFixed(3),
  ].join('|')

  const groups = new Map()
  for (const d of described) {
    if (!d.isFinShaped) continue
    const k = sig(d)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(d)
  }
  if (!groups.size) return null

  // The most numerous group is the run. On a TIE the deepest wins: Box ships a
  // black channel along the top of each of its eight felt panels, so panels and
  // channels are two groups of eight, and which came first in the file decided
  // it — the channel, 23 mm deep, then sized every fin. A fin is the deep part.
  const finGroup = [...groups.values()].sort((a, b) => b.length - a.length || b[0].size.y - a[0].size.y)[0]
  if (finGroup.length < 2) return null // one fin is not a run

  // Which way the fins run is a property of the FINS, not of the file's overall
  // bounding box: Baffle Curve is 4.84 x 4.18 m overall, so the box says
  // nothing, while its fins clearly lie along Z. Read it off a fin.
  const s0 = finGroup[0].size
  const longAxis = s0.x >= s0.z ? 'x' : 'z'
  const spreadAxis = longAxis === 'x' ? 'z' : 'x'

  const fins = [...finGroup].sort((a, b) => a.centre[spreadAxis] - b.centre[spreadAxis])
  const finSet = new Set(fins.map((f) => f.mesh))

  // Everything else is hardware, tied to the fin it sits nearest along the run
  // so it repeats with that fin rather than staying where the file put it.
  const hardware = described
    .filter((d) => !finSet.has(d.mesh))
    .map((d) => {
      let nearest = 0
      let best = Infinity
      fins.forEach((f, i) => {
        const gap = Math.abs(d.centre[spreadAxis] - f.centre[spreadAxis])
        if (gap < best) { best = gap; nearest = i }
      })
      return {
        mesh: d.mesh,
        finIndex: nearest,
        offset: d.centre[spreadAxis] - fins[nearest].centre[spreadAxis],
      }
    })

  const spread = fins.map((f) => f.centre[spreadAxis])
  const authoredPitch = fins.length > 1
    ? (spread[spread.length - 1] - spread[0]) / (fins.length - 1)
    : 0
  const thickness = fins[0].size[spreadAxis]

  // PARTS THAT SPAN THE RUN — Box's cross rails, 1.8 m across all eight fins.
  // Tied to its nearest fin, a rail would be repeated on every fin, 1.8 m wide
  // each time. It belongs to the run: taken out of the per-fin hardware here,
  // and stretched across however many fins a run has by buildModelRun.
  const spanning = new Set(authoredPitch > 0
    ? described.filter((d) => !finSet.has(d.mesh) && d.size[spreadAxis] >= SPAN_PITCHES * authoredPitch).map((d) => d.mesh)
    : [])
  for (let i = hardware.length - 1; i >= 0; i--) if (spanning.has(hardware[i].mesh)) hardware.splice(i, 1)
  const spans = described.filter((d) => spanning.has(d.mesh)).map((d) => {
    d.mesh.geometry.computeBoundingBox()
    const bb = d.mesh.geometry.boundingBox
    return {
      mesh: d.mesh,
      // where along the fins it crosses them
      along: d.centre[longAxis],
      // its ends, across the run
      lo: bb.min[spreadAxis], hi: bb.max[spreadAxis],
      topY: bb.max.y,
    }
  })
  // How far a span reaches past the outer fins, in pitches — Box's rails, half
  // a pitch each side — so a run of any spacing overhangs by the same share.
  const spanOverhang = spans.length && authoredPitch > 0
    ? spans.reduce((t, sp) => t + ((spread[0] - sp.lo) + (sp.hi - spread[spread.length - 1])) / 2, 0) / spans.length / authoredPitch
    : 0

  // The rails' hanger, measured against the rail it stood on: how far the
  // gripper reaches below and above the rail's top, how tall the ceiling fixing
  // is, how thick the rod between them, and where each fitting's axis is.
  let railHanger = null
  const partOf = (n) => railHangerParts.find((m) => m.name.startsWith(n))
  const foot = partOf('RailHangerFoot'); const head = partOf('RailHangerHead'); const shaft = partOf('RailHangerShaft')
  if (spans.length && foot && head && shaft) {
    const boxOf = (m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox }
    const fb = boxOf(foot); const hb = boxOf(head); const sb = boxOf(shaft)
    const axis = sb.getCenter(new THREE.Vector3())
    const railTop = Math.max(...spans.map((sp) => sp.topY))
    railHanger = {
      foot: foot, head: head,
      // the rod's own axis, which both fittings are placed on
      axis: { x: axis.x, z: axis.z },
      footBelow: railTop - fb.min.y,
      footAbove: fb.max.y - railTop,
      footTop: fb.max.y,
      headHeight: hb.max.y - hb.min.y,
      headTop: hb.max.y,
      radius: (sb.max.x - sb.min.x) / 2,
    }
  }

  // Vertical landmarks of the repeating unit, measured about the FIN's top.
  //
  // The file's own origin is the top of the whole assembly — usually the top of
  // a clamp — so hanging the unit by that origin buries the fin a clamp-height
  // deeper than the drop asked for, and leaves the selection box measuring from
  // the wrong place at both ends. Everything downstream is expressed relative to
  // the fin's top instead.
  const unitHardware = hardware.filter((h) => h.finIndex === 0)
  const finBox = fins[0].mesh.geometry.boundingBox
  const finTopY = finBox.max.y
  let hardwareTopY = finTopY // re-read below if a hanger gets cut back
  for (const h of unitHardware) {
    h.mesh.geometry.computeBoundingBox()
    hardwareTopY = Math.max(hardwareTopY, h.mesh.geometry.boundingBox.max.y)
  }

  // Which pieces are HANGERS, as against the clamps that grip the fin: the ones
  // that reach the top of the assembly. A clamp has nothing above it to
  // continue, so only a hanger gets an extension drawn up to the slab. This
  // model carries a clamp and a hanger at each of three points a few
  // millimetres apart, so extending every piece drew six rods for three
  // suspensions — one of them rising out of a clamp with no hanger in it.
  const topTol = Math.max(1e-4, (hardwareTopY - finTopY) * 0.02)
  const hangers = unitHardware.filter(
    (h) => h.mesh.geometry.boundingBox.max.y >= hardwareTopY - topTol
  )
  const anchors = hangers.length ? hangers : unitHardware

  // Tell the two kinds apart for the renderer: a HANGER carries the fin up to
  // the slab and keeps whatever colour the file gives it, a CLAMP grips the fin
  // and is drawn in the catalogue's clamp finish. Baffle Curve has no separate
  // clamp — its hook is the hanger — so it has none to recolour.
  for (const h of unitHardware) h.isHanger = hangers.includes(h)

  // Each hanger's cross-section AT ITS TOP — the exact height where the drawn
  // rod takes over, so the join is not a step.
  //
  // NOT the bounding box, which measures whichever end of the piece is widest
  // and so reads a tapered hanger as far thicker than the shaft it continues.
  // The box also used to decide WHETHER a piece was a rod, by asking if it was
  // slender, and that read Baffle Curve exactly wrong: its hanger is a hooked
  // wire modelled as one mesh, 372 mm across at the hook and 5.5 mm at the top,
  // so the box said "bracket". The file was treated as having no rod at all and
  // the extension fell back to a flat 12 mm against a wire that renders under 4.
  // A delivered file can carry a broken ring. Repaired before anything is
  // measured, so the section we match our rod to and the wire the viewer
  // actually sees are both the shape the part is meant to be.
  const ringRepairs = []
  anchors.forEach((h, i) => {
    const fixed = repairHangerRing(h.mesh.geometry)
    if (fixed) ringRepairs.push({ hanger: i, ...fixed })
  })

  // Where each shaft sits, as well as how thick it is. A hooked hanger is not
  // symmetric: Baffle Curve's wire leaves the top 11.8 mm from the centre of
  // the hook's bounding box, further than the rod is wide, so an extension
  // placed on the box centre stands beside the wire rather than on it.
  const suspensions = anchors.map((h) => {
    const c = h.mesh.geometry.boundingBox.getCenter(new THREE.Vector3())
    return shaftSection(h.mesh.geometry)
      ?? { x: +c.x.toFixed(5), z: +c.z.toFixed(5), w: 0, d: 0 }
  })

  // With the sections measured off the geometry as delivered, a hanger that
  // has no wire in it can be cut back to its hook — see shortenHangerToHook.
  // Order matters: measuring after the cut would read the section off a stub.
  const hangerCuts = []
  anchors.forEach((h, i) => {
    const cut = shortenHangerToHook(h.mesh.geometry, suspensions[i])
    if (cut) hangerCuts.push({ hanger: i, ...cut })
  })
  // and the assembly is shorter than it was, so how far it reaches is re-read
  if (hangerCuts.length) {
    hardwareTopY = finTopY
    for (const h of unitHardware) {
      h.mesh.geometry.computeBoundingBox()
      hardwareTopY = Math.max(hardwareTopY, h.mesh.geometry.boundingBox.max.y)
    }
  }

  // The narrowest of them, as the file's headline suspension size.
  const suspension = suspensions
    .filter((s) => s.w > 0)
    .sort((a, b) => Math.max(a.w, a.d) - Math.max(b.w, b.d))[0] ?? null

  return {
    count: fins.length,
    // geometry + material of one fin, and the hardware that belongs to it
    unit: {
      fin: fins[0].mesh,
      hardware: unitHardware,
      // y of the fin's top in the file's own coordinates
      finTopY,
      // how far the hardware reaches above the fin's top, before scaling
      hardwareAboveFin: Math.max(0, hardwareTopY - finTopY),
      // the file's own hanger, as a cross-section in the file's metres, taken
      // where the drawn rod meets it; null when none could be measured
      suspension: suspension ? { x: suspension.w, z: suspension.d } : null,
      // one entry per hanger: where along the fin it sits, and how thick it is
      // at the height the drawn rod takes over
      hangers: suspensions,
      // rings straightened on the way in; empty for a well-formed file
      ringRepairs,
      // hangers cut back to their hook because the file modelled no wire
      hangerCuts,
      // Filled in by loadWhole once the model is in its final orientation.
      // It CANNOT be done here: analyseFins runs a first time to work out which
      // way the model is turned, and this reads the x and z axes — the very
      // axes that turn. Run on the first pass it classifies the fin's ENDS as
      // its faces and mirrors the wrong vertices.
      uvFix: null,
      // where along the fin the hardware sits, so suspension rods line up with
      // it — derived from the same list, so the two cannot drift apart
      hardwareX: suspensions.map((s) => s.x),
      // parts that span the whole run (Box's cross rails), and how far past
      // the outer fins they reach, in pitches. With any, the run hangs from
      // them rather than fin by fin.
      spans,
      spanOverhang: +spanOverhang.toFixed(4),
      // the supplied rod that hangs them, as its two fittings; null to draw
      // plain rods instead
      railHanger,
    },
    fins,
    hardware,
    size: { length: fins[0].size[longAxis], depth: fins[0].size.y, thickness },
    longAxis,
    spreadAxis,
    authoredPitch: +authoredPitch.toFixed(4),
    // edge-to-edge, which is how the workbook and the app both express spacing
    authoredSpacingMm: Math.max(0, Math.round((authoredPitch - thickness) * 1000)),
    spread,
  }
}

/**
 * Where each fin sits along the run, in metres, centred on the item.
 *
 * Takes the count and pitch the user has chosen rather than the file's own, so
 * an authored run of 13 can be rebuilt as 6 or 20 at any spacing.
 */
export function finPositions(count, pitchM) {
  const n = Math.max(1, count | 0)
  const span = (n - 1) * pitchM
  return Array.from({ length: n }, (_, i) => -span / 2 + i * pitchM)
}

/**
 * The shallowest a run may hang before its own clamps push through the slab.
 *
 * The file's hardware sits above the fin, so the drop cannot be less than the
 * height of that hardware at the current scale. Both the renderer and the drop
 * slider read this, so the control cannot offer a value the scene would have to
 * override.
 */
export function modelMinDrop(finset, sizeMm) {
  if (!finset) return 0
  const above = finset.unit?.hardwareAboveFin ?? 0
  const depth = finset.size?.depth || 1
  // hardware rides the fin's own fit, so the height it reaches above the fin is
  // its authored height through the fin's vertical scale
  const sy = sizeMm ? (sizeMm.h / 1000) / depth : 1
  return +Math.max(above * sy, railHangerMinDrop(finset, sy)).toFixed(4)
}

/**
 * The least drop a railed run can hang at with the supplied rod's fittings:
 * the rail above the fin, the gripper above the rail, the ceiling fixing, and
 * RAIL_HANGER_MIN_ROD of rod between them. The fittings are real hardware and
 * keep their size; only the rail rides the fin's scale.
 */
export const RAIL_HANGER_MIN_ROD = 0.01
export function railHangerMinDrop(finset, sy = 1) {
  const h = finset?.unit?.railHanger
  const spans = finset?.unit?.spans ?? []
  if (!h || !spans.length) return 0
  const railTop = (Math.max(...spans.map((sp) => sp.topY)) - finset.unit.finTopY) * sy
  return railTop + h.footAbove + RAIL_HANGER_MIN_ROD + h.headHeight
}

const NO_RAYCAST = () => {}

/** Which fin a part belongs to: the nearest index tagged at or above it. */
function ownerFin(object, root) {
  for (let n = object; n; n = n.parent) {
    const i = n.userData?.finIndex
    if (i != null) return i
    if (n === root) break
  }
  return null
}

/**
 * Show one fin of a built set and take the rest out of the scene entirely.
 * Pass `null` to bring them all back.
 *
 * Works on a rebuilt model run and a parametric set alike: both builders tag
 * their parts with `userData.finIndex` — the fin, and the clamps, rods and
 * wires that hang it — so the whole unit travels together.
 *
 * Hiding is not enough on its own, and this is the trap. three.js raycasts by
 * LAYER and never once looks at `visible`, so an invisible fin stays a
 * perfectly good pick target: the cursor turns to a pointer over what looks
 * like empty space, and a click selects a fin that is not on screen. So the
 * raycast is taken away with the visibility, and handed back with it.
 */
export function showOnlyFin(group, index) {
  if (!group) return
  group.traverse((o) => {
    if (!o.isMesh) return
    const owner = ownerFin(o, group)
    // a part of the whole RUN — a cross rail and its rods — is no part of one fin
    const shown = index == null || (owner == null ? !o.userData.runPart : owner === index)
    o.visible = shown
    // remember whatever the part had — some are no-ops already (hardware is
    // never a pick target), and restoring the wrong thing would make them one
    if (o.userData.rayBackup === undefined) o.userData.rayBackup = o.raycast
    o.raycast = shown ? o.userData.rayBackup : NO_RAYCAST
  })
}

/**
 * The y a built group must be placed at by its caller.
 *
 * buildBaffleSet and buildModelRun both hang their own fins at the drop.
 * Whole-object model copies are the exception — baffleOffsets only spreads them
 * in Z — so those alone still need lowering. Dropping every model group, which
 * is what the renderer used to do, hung a rebuilt run at TWICE its drop and
 * left the selection outline floating a whole drop above the baffles.
 */
export function runDropOffset(params, finset) {
  return params?.model && !finset ? -(params.drop ?? 0) : 0
}

/**
 * Build a run of fins from an analysed model.
 *
 * The file's authored positions are not used: one fin and the hardware
 * belonging to it are taken as a repeating unit and laid out at the chosen
 * count and pitch. That is what lets an authored run of 13 become 6 or 20, and
 * it is the same shape of layout the parametric builder produces — fins along
 * X, spread along Z, hanging from y = 0.
 *
 * `overrides` is keyed by fin index: { hidden, colour, family, drop, offsetMm,
 * rotDeg }. `materialFor(family, colour, fin)` supplies a finish when one is
 * asked for; anything not overridden keeps the material the file shipped with.
 */
/**
 * A fin's geometry with its TOP EDGE as a second material group, for Blade's
 * white top — see BAFFLE_TYPES.blade.topEdge.
 *
 * The top edge is the narrow face along the length that meets the clamps.
 * Measured on all three Blade files (scripts/probe-blade-top.mjs): two
 * triangles facing straight up, exactly length x thickness in area, and
 * nothing else faces up — Flow undulates along its BOTTOM only. So a triangle
 * is the top edge when it faces up or down (either winding) and all three of
 * its corners sit at the fin's top.
 *
 * The attributes are the fin's own, shared; only the index is new, with the
 * rest first (group 0) and the top edge after it (group 1). Built once per
 * file and kept on the unit, like the fin's geometry it is cut from.
 */
const TOP_FACING = 0.9
const TOP_BAND = 0.02 // of the fin's depth

export function splitTopEdge(src) {
  const pos = src.attributes.position
  const at = (k) => (src.index ? src.index.getX(k) : k)
  const n = (src.index ? src.index.count : pos.count) / 3
  src.computeBoundingBox()
  const { min, max } = src.boundingBox
  const floor = max.y - Math.max(1e-6, (max.y - min.y) * TOP_BAND)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3()
  const rest = [], top = []
  for (let t = 0; t < n; t++) {
    const tri = [at(3 * t), at(3 * t + 1), at(3 * t + 2)]
    a.fromBufferAttribute(pos, tri[0]); b.fromBufferAttribute(pos, tri[1]); c.fromBufferAttribute(pos, tri[2])
    e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2)
    const len = e1.length()
    const isTop = len > 0 && Math.abs(e1.y) / len > TOP_FACING && Math.min(a.y, b.y, c.y) >= floor
    ;(isTop ? top : rest).push(...tri)
  }
  const g = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(src.attributes)) g.setAttribute(name, attr)
  g.setIndex([...rest, ...top])
  g.addGroup(0, rest.length, 0)
  g.addGroup(rest.length, top.length, 1)
  g.boundingBox = src.boundingBox.clone()
  g.computeBoundingSphere()
  return g
}

/** A model file's fin, split once and kept with it — see splitTopEdge. */
export function topEdgeGeometry(unit) {
  if (!unit.finTopSplit) unit.finTopSplit = splitTopEdge(unit.fin.geometry)
  return unit.finTopSplit
}

/**
 * A box-mapped panel (build-box.mjs names them BoxPanel…, boxUV maps them):
 * faces 0..1 along and down, ends and top and bottom a true-scale slice.
 */
export const BOX_MAPPED = /^BoxPanel/

/**
 * The fin's geometry with its ENDS and its TOP AND BOTTOM mapped at the size
 * the fin is DRAWN, not the size it was modelled.
 *
 * Reported: "its better from the below edge but still not fixed for front and
 * back edges". boxUV gives an end a slice of the map as wide as the MODEL's
 * thickness over its length — 25 / 2780 — but a Box is drawn 50 thick and 2400
 * long, so the run's own scale stretched that slice 2.3 times across 50 mm:
 * the weave magnified into streaks. The bottom, likewise, 2.7 times. The faces
 * stretch with the map, so only these slices are put right: an end's u by the
 * drawn w / l over the model's, a top's or bottom's v by the drawn w / h over
 * the model's. Each axis is classed by the vertex's own normal (fins along x,
 * spread along z, as loadWhole leaves them).
 *
 * Only for a box-mapped panel — anything else is returned as it is — and kept
 * per size on the unit, so every set the same size shares one. Twelve
 * triangles.
 */
export function trueScaleEdges(unit, finSize, sizeMm) {
  // a Box, mapped at build; or a fin whose edges matchEdgeUVs mapped the same way
  if (!(BOX_MAPPED.test(unit?.fin?.name ?? '') || unit?.uvEdges) || !sizeMm || !finSize) return unit.fin.geometry
  const key = `${sizeMm.l}|${sizeMm.w}|${sizeMm.h}`
  unit.edgeScaled ??= new Map()
  if (unit.edgeScaled.has(key)) return unit.edgeScaled.get(key)
  const src = unit.fin.geometry
  const g = src.clone()
  const uv = g.attributes.uv
  const nrm = g.attributes.normal
  if (!uv || !nrm) return src
  const kEnd = (sizeMm.w / sizeMm.l) / (finSize.thickness / finSize.length)
  const kFlat = (sizeMm.w / sizeMm.h) / (finSize.thickness / finSize.depth)
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i))
    if (nx >= ny && nx >= nz) uv.setX(i, uv.getX(i) * kEnd)        // an end
    else if (ny >= nz) uv.setY(i, uv.getY(i) * kFlat)             // the top or bottom
  }
  uv.needsUpdate = true
  unit.edgeScaled.set(key, g)
  return g
}

/**
 * One shared material per top-edge colour. Flagged `shared`, the flag
 * disposeGroup in lib/baffle.js already skips, because a fin built from the
 * catalogue is disposed with its set and this is not its to free.
 */
const TOP_EDGE_MATS = new Map()
export function topEdgeMaterial(hex) {
  if (!TOP_EDGE_MATS.has(hex)) {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0 })
    m.userData.shared = true
    TOP_EDGE_MATS.set(hex, m)
  }
  return TOP_EDGE_MATS.get(hex)
}

export function buildModelRun(finset, params, materialFor, { topEdge = null } = {}) {
  const g = new THREE.Group()
  if (!finset) return g

  const count = Math.max(1, params.count | 0)
  const size = params.sizeMm ?? {
    l: finset.size.length * 1000,
    w: finset.size.thickness * 1000,
    h: finset.size.depth * 1000,
  }
  // A fin is scaled from ITS OWN size. One fin may be longer, thicker or
  // deeper than its set — see finSizeMm — and a single scale taken from the
  // set would have merged that override and then drawn every fin the same.
  const scaleOf = (s) => [
    s.l / 1000 / finset.size.length,
    s.h / 1000 / finset.size.depth,
    s.w / 1000 / finset.size.thickness,
  ]
  const scale = scaleOf(size)
  // THE SET'S. Pitch is the rhythm of the run, so a fin with a thickness of its
  // own does not move every other fin — which is the point of editing one fin.
  const pitch = (params.spacing + size.w) / 1000
  const overrides = params.finOverrides ?? {}
  // A run with cross rails hangs from THEM — "rods on the rails", decided with
  // the user — so its fins get no rods of their own.
  const spans = finset.unit.spans ?? []
  const railed = spans.length > 0

  // The unit is recentred on its own fin — in Y as well as X and Z — so
  // scaling and placement act about the fin's TOP, not about wherever the file
  // happened to put its origin. Drop then means the same thing it means for a
  // catalogue set: slab to the top of the fin.
  const ref = finset.fins[0].centre
  const finTopY = finset.unit.finTopY ?? 0

  // How far the file's own hardware reaches above the fin, at this scale. The
  // suspension spans from there to the slab, so the run is never left floating.
  // How far the hardware reaches above the fin — at the HARDWARE's scale, which
  // is no longer the fin's. Left on scale[1] the extension started at a height
  // nothing was actually at, so it either floated or overlapped the clamp.
  const hardwareTopOf = (s) => (finset.unit.hardwareAboveFin ?? 0) * (s.h / 1000 / finset.size.depth)
  const rodXsOf = (s) => ((finset.unit.hardwareX ?? []).length
    ? finset.unit.hardwareX.map((x) => (x - ref.x) * (s.l / 1000 / finset.size.length))
    : [-(s.l / 1000) * 0.4, (s.l / 1000) * 0.4])

  for (const [i, z] of finPositions(count, pitch).entries()) {
    const ov = overrides[i] ?? {}
    if (ov.hidden) continue

    // Only a fin that actually carries a size of its own is measured again.
    // Everything else takes the set's `size` object unchanged, so a document
    // with no size overrides draws exactly as it did.
    const ownSize = ov.length !== undefined || ov.thickness !== undefined || ov.width !== undefined
    const fsize = ownSize ? finSizeMm(params, i) : size
    const fscale = ownSize ? scaleOf(fsize) : scale
    // The clamps sit above the fin at the FIN's vertical scale, and the rods
    // stand at its own length — both follow the fin, not the set.
    const hardwareTop = hardwareTopOf(fsize)
    const rodXs = rodXsOf(fsize)

    // never shallower than the hardware, or the clamps come through the ceiling
    const drop = Math.max(ov.drop ?? params.drop, hardwareTop)
    const fin = new THREE.Group()
    // the unit carries its index, so hiding one hides its clamps and rods too
    fin.userData.finIndex = i
    fin.position.set(0, -drop, z + (ov.offsetMm ?? 0) / 1000)
    // ALTERNATE MIRRORED, ON THE SHAPE: a Flow (wave) or Tapered run turns every
    // other fin half round, so its wave or taper runs the other way — see
    // shapeMirrors. The unit is centred on its own fin, so the half turn is
    // about the fin's middle and the fin stays where it is. Added to a fin's
    // own turn rather than replacing it, so a turned fin among alternated ones
    // is reversed from where it was. Anything else mirrors its finish only
    // (useBaffleGroup's `flip`).
    const yaw = (ov.rotDeg ?? 0) + (params.mirror === 'alternate' && i % 2 === 1 && shapeMirrors(params) ? 180 : 0)
    if (yaw % 360) fin.rotation.y = (yaw * Math.PI) / 180

    const scaled = new THREE.Group()
    scaled.scale.set(...fscale)
    fin.add(scaled)

    const unit = new THREE.Group()
    unit.position.set(-ref.x, -finTopY, -ref.z)
    scaled.add(unit)

    // Suspension up to the slab. The file supplies the clamp and, sometimes, a
    // short rod; the plain span from there to the ceiling is drawn here so
    // there is never a gap between the ceiling and what hangs from it.
    const rise = drop - hardwareTop
    if (rise > 0.001 && !railed) {
      // The extension has to live OUTSIDE the scaled group — its length is the
      // gap up to the slab, which is nothing the model knows — so the fin's own
      // scale is applied to it by hand. Applying exactly that scale, to its
      // cross-section AND its position, is what makes it continuous with the
      // hanger below rather than a rod standing near one.
      //
      // Every earlier version got this wrong somewhere: a flat 12 mm against a
      // wire that renders at 2.4; then the right thickness through the wrong
      // scale; then aligned on the hanger's bounding box, which for a hooked
      // wire is 11.8 mm away from the wire itself.
      const susp = finset.unit.suspension
      const hangers = finset.unit.hangers ?? []
      const anyX = susp ? (susp.x / 2) * fscale[0] : ROD_RADIUS
      const anyZ = susp ? (susp.z / 2) * fscale[2] : ROD_RADIUS
      for (const [n, rx] of rodXs.entries()) {
        const h = hangers[n]
        const rod = new THREE.Mesh(ROD_GEO, ROD_MAT)
        rod.position.set(rx, hardwareTop + rise / 2, h ? (h.z - ref.z) * fscale[2] : 0)
        rod.scale.set(
          h?.w ? (h.w / 2) * fscale[0] : anyX,
          rise,
          h?.d ? (h.d / 2) * fscale[2] : anyZ,
        )
        rod.raycast = () => {}
        // its hairline: never in pieces when thinner than a pixel (lib/hairline)
        addHairline(rod, { axis: UNIT_AXIS })
        fin.add(rod)
      }
    }

    // A fin's own finish, or the whole run's, or the file's materials —
    // resolved as a pair by the catalogue, never mixed field by field.
    const finish = finFinish(params, i)
    // A finish that is not ready yet returns nothing, and the fin keeps the
    // material the FILE gives it rather than being painted with a guess.
    const chosen = finish && materialFor ? materialFor(finish.family, finish.colour, i) : null
    const own = chosen ?? finset.unit.fin.material
    // A Blade's fin: the same geometry with its top edge as a second group,
    // and that group in white.
    const blade = topEdge
      ? new THREE.Mesh(topEdgeGeometry(finset.unit), [Array.isArray(own) ? own[0] : own, topEdge])
      // a Box panel's ends and edges at the size this fin is drawn
      : new THREE.Mesh(trueScaleEdges(finset.unit, finset.size, fsize), own)
    blade.userData.finIndex = i
    // The blade, not the clamps and rods round it: what the DXF export
    // outlines. See lib/dxf.js.
    blade.userData.finBlade = true
    unit.add(blade)

    // The clamps and rods that belong to this fin travel with it, drawn exactly
    // as the file draws them under the fin's own fit — NOT re-scaled by us.
    // Reshaping them to a "real" size is a change to the product's own
    // suspension, which is not ours to make. The only thing we are entitled to
    // size is the extension WE add above them, and that is matched to these
    // rather than the other way round.
    for (const h of finset.unit.hardware) {
      // The clamps are one part in one finish; the files disagree about which,
      // so the catalogue decides. Hangers keep the file's own material.
      const piece = new THREE.Mesh(h.mesh.geometry, h.isHanger ? h.mesh.material : CLAMP_MAT)
      piece.raycast = () => {} // hardware is never a pick target
      unit.add(piece)
    }

    g.add(fin)
  }

  // THE CROSS RAILS, across the whole run: each stretched from half a pitch
  // (spanOverhang) past the first fin to as far past the last, at the place
  // along the fins and the height above them the file gives it, at the set's
  // drop. Then hung: a rod about every RAIL_ROD_SPACING_M, at least two, from
  // the rail's top up to the slab.
  if (railed) {
    const zs = finPositions(count, pitch)
    const z0 = zs[0]; const z1 = zs[zs.length - 1]
    const over = (finset.unit.spanOverhang ?? 0) * pitch
    const runLen = Math.max(z1 - z0 + 2 * over, size.w / 1000)
    const sy = scale[1]
    const drop = Math.max(params.drop, hardwareTopOf(size), railHangerMinDrop(finset, sy))
    const hanger = finset.unit.railHanger
    for (const sp of spans) {
      const holder = new THREE.Group()
      holder.position.set(0, -drop, (z0 + z1) / 2)
      holder.scale.set(scale[0], scale[1], runLen / Math.max(1e-6, sp.hi - sp.lo))
      const rail = new THREE.Mesh(sp.mesh.geometry, CLAMP_MAT)
      rail.position.set(-ref.x, -finTopY, -(sp.lo + sp.hi) / 2)
      rail.raycast = () => {} // hardware is never a pick target
      rail.userData.runPart = true
      holder.add(rail)
      g.add(holder)

      const railTop = (sp.topY - finTopY) * scale[1]
      const rise = drop - railTop
      if (rise <= 0.001) continue
      const n = Math.max(2, Math.ceil(runLen / RAIL_ROD_SPACING_M - 1e-9))
      const x = (sp.along - ref.x) * scale[0]
      const tag = (m) => { m.raycast = () => {}; m.userData.runPart = true; g.add(m); return m }
      for (let k = 0; k < n; k++) {
        const z = (z0 + z1) / 2 - runLen / 2 + ((k + 0.5) * runLen) / n
        if (!hanger) {
          const rod = new THREE.Mesh(ROD_GEO, ROD_MAT)
          rod.position.set(x, -drop + railTop + rise / 2, z)
          rod.scale.set(ROD_RADIUS, rise, ROD_RADIUS)
          addHairline(rod, { axis: UNIT_AXIS })
          tag(rod)
          continue
        }
        // THE SUPPLIED ROD: its gripper round the rail where the file had it,
        // its ceiling fixing up against the slab, and the rod drawn between —
        // as thick as the supplied one — at whatever length this drop needs.
        // The fittings keep their own size: real hardware does not scale with
        // a fin's depth.
        const atRailTop = -drop + railTop
        const footMesh = new THREE.Mesh(hanger.foot.geometry, CLAMP_MAT)
        // its top where the file had it: footAbove over the rail's top
        footMesh.position.set(x - hanger.axis.x, atRailTop + hanger.footAbove - hanger.footTop, z - hanger.axis.z)
        tag(footMesh)
        const headMesh = new THREE.Mesh(hanger.head.geometry, CLAMP_MAT)
        headMesh.position.set(x - hanger.axis.x, -hanger.headTop, z - hanger.axis.z)
        tag(headMesh)
        const bottom = atRailTop + hanger.footAbove
        const top = -hanger.headHeight
        if (top - bottom > 1e-4) {
          const rod = new THREE.Mesh(ROD_GEO, CLAMP_MAT)
          rod.position.set(x, (bottom + top) / 2, z)
          rod.scale.set(hanger.radius, top - bottom, hanger.radius)
          addHairline(rod, { axis: UNIT_AXIS })
          tag(rod)
        }
      }
    }
  }

  g.userData.isModelRun = true
  return g
}
