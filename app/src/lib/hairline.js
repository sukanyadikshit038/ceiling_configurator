// A CABLE NEVER BREAKS UP INTO PIECES.
//
// Shown in a video of a hanging VMT run: its cables ended in mid-air at
// different heights, short of the slab, and the ends moved as the view turned.
// They were whole — every one ran from its fixing to the slab — but they are
// drawn at their true section, 1.9 to 2 mm across, and from an ordinary
// distance that is a third of a pixel. The GPU fills a pixel only where a
// triangle covers its centre, so a cable thinner than a pixel is drawn only
// where it happens to cross the centres: in stretches, which shift as the
// camera does.
//
// So each cable also carries a HAIRLINE down its axis: a line, which WebGL
// draws one pixel wide however far off it is. Close up the cable is wider than
// a pixel, covers it and is what you see; from a distance the line is, unbroken
// from the fixing to the slab. Nothing about the cable itself changes — not its
// section, not its shading, not the BOM.
//
// A hairline is a child of its cable's mesh, so it goes where the cable goes:
// scaled with it (a rod drawn as a unit cylinder stretched to the drop),
// hidden with it, cloned with it, gone with it. It takes no clicks.

import * as THREE from 'three'

/** A cable is this many times longer than it is wide, or more. */
const SLENDER = 8

const MATS = new Map()

/**
 * One unlit line material per colour, shared by every hairline wearing it and
 * never freed (`userData.shared`, which every dispose here respects).
 * Not tone-mapped: the colour asked for is the colour drawn.
 */
export function hairlineMaterial(colour) {
  const c = new THREE.Color(colour)
  const key = c.getHexString()
  let m = MATS.get(key)
  if (!m) {
    m = new THREE.LineBasicMaterial({ color: c, toneMapped: false })
    m.userData.shared = true
    MATS.set(key, m)
  }
  return m
}

/** A line from `a` to `b`, shared and never freed. */
export function lineGeometry(a, b) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b])
  g.userData.shared = true
  return g
}

/**
 * The pieces of a geometry: its vertices grouped by what joins them — a
 * triangle, or sitting at the same place (a seam splits a vertex in two). A
 * model's wires often come as ONE mesh, every cable of a cloud in it, and each
 * cable is one piece.
 */
export function piecesOf(geometry) {
  const pos = geometry.attributes?.position
  if (!pos) return []
  const n = pos.count
  const up = new Int32Array(n)
  for (let i = 0; i < n; i++) up[i] = i
  const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[a] = b }
  const at = new Map()
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`
    const seen = at.get(k)
    if (seen == null) at.set(k, i); else join(i, seen)
  }
  const idx = geometry.index
  const corners = idx ? idx.count : n
  for (let t = 0; t + 2 < corners; t += 3) {
    const a = idx ? idx.getX(t) : t
    const b = idx ? idx.getX(t + 1) : t + 1
    const c = idx ? idx.getX(t + 2) : t + 2
    join(a, b); join(b, c)
  }
  const groups = new Map()
  for (let i = 0; i < n; i++) {
    const r = find(i)
    if (!groups.has(r)) groups.set(r, [])
    groups.get(r).push(i)
  }
  return [...groups.values()]
}

/**
 * A piece's axis, if it is slender: its longest direction through its middle,
 * from end to end — [from, to] — or null. Any direction, so a cable that
 * slants to its fixing is followed too.
 */
export function axisOfPiece(pos, verts) {
  if (verts.length < 4) return null
  const v = new THREE.Vector3()
  const mid = new THREE.Vector3()
  for (const i of verts) mid.add(v.fromBufferAttribute(pos, i))
  mid.divideScalar(verts.length)
  // A first direction: from the vertex farthest from the middle to the one
  // farthest from that — end to end.
  const farthestFrom = (p) => {
    let best = -1
    const out = new THREE.Vector3()
    for (const i of verts) {
      const d = v.fromBufferAttribute(pos, i).distanceToSquared(p)
      if (d > best) { best = d; out.copy(v) }
    }
    return out
  }
  const a = farthestFrom(mid)
  const rough = farthestFrom(a).sub(a)
  const len = rough.length()
  if (!(len > 0)) return null
  rough.divideScalar(len)
  // THE CABLE ITSELF, from its middle: a cable often ends in a fitting far
  // wider than it (a cloud's: 100 mm round a 13 mm wire), which would both
  // fail it as slender and pull an end-to-end axis off the wire. So the axis
  // is taken through the middles of its second and fourth fifths, and it is
  // judged slender by what lies between a fifth and four fifths along.
  const near = new THREE.Vector3()
  const far = new THREE.Vector3()
  let nNear = 0, nFar = 0
  const along = (i) => v.fromBufferAttribute(pos, i).sub(a).dot(rough) / len
  for (const i of verts) {
    const t = along(i)
    if (t >= 0.2 && t <= 0.45) { near.add(v.fromBufferAttribute(pos, i)); nNear++ }
    else if (t >= 0.55 && t <= 0.8) { far.add(v.fromBufferAttribute(pos, i)); nFar++ }
  }
  let middle = [0.2, 0.8] // where it is judged slender
  if (!nNear || !nFar) {
    // NOTHING IN ITS MIDDLE — a plain cylinder of one segment has vertices at
    // its two ends only: the axis through the middles of its two halves, and
    // judged along all of it.
    near.set(0, 0, 0); far.set(0, 0, 0); nNear = 0; nFar = 0
    for (const i of verts) {
      if (along(i) < 0.5) { near.add(v.fromBufferAttribute(pos, i)); nNear++ }
      else { far.add(v.fromBufferAttribute(pos, i)); nFar++ }
    }
    if (!nNear || !nFar) return null
    middle = [-Infinity, Infinity]
  }
  near.divideScalar(nNear)
  far.divideScalar(nFar)
  const dir = far.clone().sub(near)
  if (!(dir.lengthSq() > 0)) return null
  dir.normalize()
  let lo = Infinity, hi = -Infinity, off = 0
  const r = new THREE.Vector3()
  for (const i of verts) {
    const t0 = along(i)
    r.fromBufferAttribute(pos, i).sub(near)
    const t = r.dot(dir)
    lo = Math.min(lo, t); hi = Math.max(hi, t)
    if (t0 >= middle[0] && t0 <= middle[1]) off = Math.max(off, r.addScaledVector(dir, -t).length())
  }
  // slender: as long as SLENDER widths at the least
  if (!(hi > lo) || 2 * off * SLENDER > hi - lo) return null
  return [near.clone().addScaledVector(dir, lo), near.clone().addScaledVector(dir, hi)]
}

/**
 * The axes of every slender piece of a geometry, as one line geometry (a pair
 * of points per cable), or null where there is none. Made once per geometry:
 * a rod shared by every corner of every tile field has one.
 */
const AXES = new WeakMap()
export function axisGeometry(geometry) {
  if (AXES.has(geometry)) return AXES.get(geometry)
  const pos = geometry.attributes?.position
  const points = []
  if (pos) {
    for (const verts of piecesOf(geometry)) {
      const ax = axisOfPiece(pos, verts)
      if (ax) points.push(...ax)
    }
  }
  const out = points.length ? new THREE.BufferGeometry().setFromPoints(points) : null
  if (out) out.userData.shared = true
  AXES.set(geometry, out)
  return out
}

/**
 * The colour a hairline takes from its cable: the cable's own, lifted 45%
 * toward white. A lit metal rod reads a good deal lighter than its base colour
 * (the baffles' is #2b2e31, nearly black) and an unlit line drawn in that base
 * read heavier than the cable ever does — a black stroke from fin to slab.
 */
export const HAIRLINE_LIFT = 0.45
const WHITE = new THREE.Color(0xffffff)
const colourOf = (mesh) => {
  const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  return (m?.color ? m.color.clone() : new THREE.Color('#2b2e31')).lerp(WHITE, HAIRLINE_LIFT)
}

/**
 * Give one cable its hairline. `axis` for a cable whose geometry is not
 * slender by itself — a unit cylinder made slender by its scale — else its
 * geometry's own axis. Returns the line, or null where there is none to draw.
 */
export function addHairline(mesh, { axis = null, colour = null } = {}) {
  if (mesh.userData.hairlined) return null
  const geo = axis ?? axisGeometry(mesh.geometry)
  if (!geo) return null
  const line = new THREE.LineSegments(geo, hairlineMaterial(colour ?? colourOf(mesh)))
  line.raycast = () => {} // never a pick target
  line.userData.hairline = true
  mesh.add(line)
  mesh.userData.hairlined = true
  return line
}

/** Every slender mesh under `root` — a model's wires or rods — gets one. */
export function addHairlines(root) {
  if (!root) return root
  const meshes = []
  root.traverse((o) => { if (o.isMesh) meshes.push(o) })
  for (const m of meshes) addHairline(m)
  return root
}

/** The axis of a unit cylinder or box standing on end, centred: y from -½ to ½. */
export const UNIT_AXIS = lineGeometry(new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0, 0.5, 0))
