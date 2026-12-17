// LAYERED CLOUDS — one hung over another, overlapping in plan.
//
// Asked for with a picture of five round clouds, two pairs of them overlapping
// ("the yellow fabric over the red print"), decided with the user as "layered,
// as drawn": clouds may overlap in plan when they hang at different heights.
// Until then no two sets could overlap in plan at all, whatever their heights,
// because every placement check compared flat rectangles (grid.js overlaps).
//
// Two clouds may share plan space when BOTH hold:
//
//   1. THEY ARE FAR ENOUGH APART IN HEIGHT. The upper one's underside is at
//      least LAYER_GAP_M above the lower one's top. A cloud is taken as
//      CLOUD_DEPTH_M deep — panel and backing disc, the deepest measured is
//      40 mm — hanging from its drop down.
//
//   2. THE UPPER ONE CLEARS THE LOWER ONE'S WIRE. A cloud hangs from a bridle:
//      legs from feet near its rim up to a point over its centre at the ceiling
//      (measured: scripts/probe-cloud-wires.mjs). Those legs pass up through
//      whatever hangs above, so the upper cloud has to stay outside the cone
//      they make — at the upper cloud's underside, its widest there.
//
// Anything else that overlaps in plan still clashes, as before: two clouds at
// about the same height, a cloud and a baffle, two tiles. Only clouds carry a
// layer (grid.js footprint), and a rectangle without one is a rectangle.
//
// Pure arithmetic, no imports: grid.js uses it on every placement check, and
// the suite runs it in Node.

/** Clear air between the upper cloud's underside and the lower cloud's top. */
export const LAYER_GAP_M = 0.1

/** A cloud's depth, panel and backing disc together. */
export const CLOUD_DEPTH_M = 0.05

/** Kept between a wire and the cloud it passes, on top of the measured reach. */
export const WIRE_MARGIN_M = 0.03

/**
 * Where a cloud's wire runs, from its centre, in metres: `foot`, the furthest
 * a leg reaches at the panel, and `head`, the furthest at the ceiling, where
 * the legs meet. Measured off the eleven supplied files by
 * scripts/probe-cloud-wires.mjs. The triangle's legs meet off its centre, so
 * its head is far out.
 */
export const CLOUD_WIRES = {
  circle: { 600: [0.237, 0.034], 900: [0.349, 0.050], 1200: [0.476, 0.068] },
  hexagon: { 600: [0.257, 0.038], 900: [0.387, 0.057], 1200: [0.458, 0.068] },
  square: { 600: [0.249, 0.031], 900: [0.370, 0.045], 1200: [0.498, 0.061] },
  triangle: { 900: [0.461, 0.076], 1200: [0.544, 0.213] },
}

/**
 * A TRIANGLE HANGS FROM A BRIDLE OFF ITS CENTRE: four legs meeting at a point
 * toward its flat side, near the centre of its area. CLOUD_WIRES measures that
 * as a cone round the box's centre, 213 mm wide even at the ceiling on the
 * 1200, which no layered triangle could clear. So a triangle's wire is
 * measured from where its legs meet: `toBase`, how far that point sits from
 * the box's centre toward the flat side; `head`, the legs' spread there; and
 * `foot`, the furthest a foot is from it. In metres, measured off the two
 * files (the suspension's vertices: the legs are straight, end to end).
 *
 * `apex` is the way the FILE's point faces along z, unturned: the two files
 * disagree, one exported through a mirrored transform (see projectCloudUV in
 * clouds.js) — the 1200's point is at +z, the 900's at -z.
 */
export const TRIANGLE_BRIDLE = {
  900: { toBase: 0.046, head: 0.039, foot: 0.428, apex: -1 },
  1200: { toBase: 0.189, head: 0.036, foot: 0.394, apex: 1 },
}

/**
 * A round cloud's plan radius, backing disc included: the disc overhangs the
 * panel (590, 869 and 1186 mm across for the "600", "900" and "1200", whose
 * panels measure 572, 843 and 1149).
 */
export const CIRCLE_RADIUS_M = { 600: 0.295, 900: 0.435, 1200: 0.593 }

/**
 * One cloud's layer: where it is in plan and in height, and where its wire
 * runs. `fp` is its footprint and `pitch` the grid's, in metres; positions are
 * from the grid's origin; `rot` is the cloud's turn in degrees, and `base` its
 * own extent in cells before it was turned ({ ci, cj }; the footprint's when
 * not given). Null for a cloud that does not say how it hangs.
 */
export function cloudLayer(params, fp, pitch, rot = 0, base = null) {
  const drop = Number(params?.drop)
  if (!Number.isFinite(drop) || !params?.shape || !params?.size) return null
  const size = Number(params.size)
  const turn = Number(rot) || 0
  const bridle = params.shape === 'triangle' ? TRIANGLE_BRIDLE[size] : null
  const [foot, head] = bridle ? [bridle.foot, bridle.head]
    : CLOUD_WIRES[params.shape]?.[size] ?? [size / 1000 * 0.47, size / 1000 * 0.2]
  const cx = (fp.i0 + fp.ci / 2) * pitch
  const cz = (fp.j0 + fp.cj / 2) * pitch
  // The file's point, and where the legs meet, turned as the cloud is (its
  // mesh turns by rotation.y = rot: local (x, z) goes to
  // (x cos + z sin, -x sin + z cos)).
  const t = (turn * Math.PI) / 180
  const turned = (x, z) => [x * Math.cos(t) + z * Math.sin(t), -x * Math.sin(t) + z * Math.cos(t)]
  const apex = bridle ? turned(0, bridle.apex).map((v) => Math.round(v * 1e6) / 1e6) : null
  const [ox, oz] = bridle ? turned(0, -bridle.apex * bridle.toBase) : [0, 0]
  return {
    cx,
    cz,
    hx: (fp.ci * pitch) / 2,
    hz: (fp.cj * pitch) / 2,
    // A circle is measured as a circle: two round clouds side by side touch
    // only where their discs do, not where the squares around them would.
    r: params.shape === 'circle' ? (CIRCLE_RADIUS_M[size] ?? size / 2000) : null,
    // A HEXAGON IS MEASURED AS A HEXAGON, for the same reason, from a picture
    // of five that overlap and nest ("make this preset in clouds"): measured as
    // its box, a 600 drawn over a 900's corner reached 140 mm from the 900's
    // centre where it is really 270 mm off, and the 900 had to hang 1.85 m
    // down to clear its wire. Square and straight it fills its footprint
    // exactly — the files are regular, 1046 x 1208 mm for the "1200", corners
    // along the long side — so its own box gives the outline, turned with it.
    hex: params.shape === 'hexagon',
    // A TRIANGLE IS MEASURED AS A TRIANGLE, for the next picture ("now
    // this"): four triangles, layered. `tri` is the way its point faces on
    // the plan, [x, z].
    //
    // AT ANY TURN, both: a triangle drawn turned 45 degrees among others
    // ("the previous one and these two") was the box around its turned box,
    // 1.2 m square for a 900, and overlapped neighbours the picture has air
    // between. `bx`, `bz` are its own half-extents before the turn.
    tri: bridle ? apex : null,
    // A SQUARE TURNED OFF THE GRID IS MEASURED AS A SQUARE TOO: "some presets
    // are not rotating, i checked in clouds". Turned 45 degrees it was the box
    // round its turned box — √2 its side — so a square in a layered preset
    // (Rust steps, Blue cascade, Teal sunburst) read as covering its
    // neighbour's wire and would not turn. Square on, its box IS its outline.
    sq: params.shape === 'square',
    bx: ((base?.ci ?? fp.ci) * pitch) / 2,
    bz: ((base?.cj ?? fp.cj) * pitch) / 2,
    turn,
    top: drop,
    bottom: drop + CLOUD_DEPTH_M,
    foot,
    head,
    // Where its legs meet, in plan: over the centre, but for a triangle's.
    wx: cx + ox,
    wz: cz + oz,
  }
}

/** A layer's own half-extents before it was turned: `bx`, `bz`, or for a layer that has none, its box. */
const unturned = (layer) => (layer.bx != null ? [layer.bx, layer.bz] : [layer.hx, layer.hz])

/** Points drawn round the cloud's centre in its own frame, turned by `angle` (radians) as its mesh is, and placed. */
function placed(layer, pts, angle) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return pts.map(([x, z]) => [layer.cx + x * c + z * s, layer.cz - x * s + z * c])
}

/**
 * A hexagon layer's outline, corners along the longer side of its own box,
 * turned as it is: six [x, z] points, in order round it.
 */
export function hexOutline(layer) {
  const [bx, bz] = unturned(layer)
  const pts = bz >= bx
    ? [[0, -bz], [bx, -bz / 2], [bx, bz / 2], [0, bz], [-bx, bz / 2], [-bx, -bz / 2]]
    : [[-bx, 0], [-bx / 2, -bz], [bx / 2, -bz], [bx, 0], [bx / 2, bz], [-bx / 2, bz]]
  return placed(layer, pts, layer.bx != null ? ((layer.turn ?? 0) * Math.PI) / 180 : 0)
}

/**
 * A triangle layer's outline: a corner-rounded equilateral triangle, as the
 * files are, held by the straight sides it is rounded inside and its box. The
 * rounding's radius follows from the box (W = side + 2r, H = side·√3/2 + 2r):
 * 113 mm on the 1200, 89 on the 900. Its straight sides lie r out from the
 * sharp triangle the rounding is drawn round, so the triangle they make,
 * clipped by the box, holds the whole panel and is no more than r off it at a
 * corner. Six points, in order round it, point toward `layer.tri`.
 */
export function triOutline(layer) {
  const { tri } = layer
  // across the point's axis, and along it, in the cloud's own frame (a layer
  // with no own extents has its box, already turned: along is then the axis
  // it points along)
  let [ha, hb] = unturned(layer)
  if (layer.bx == null && Math.abs(tri[0]) > Math.abs(tri[1])) [ha, hb] = [hb, ha]
  const r = Math.max(0, (2 * hb - 2 * ha * Math.sqrt(3) / 2) / (2 - Math.sqrt(3)))
  const tan = Math.tan(Math.PI / 6)
  // where a straight side meets the box's side, from the point's end
  const meet = Math.min(2 * hb, ha / tan - r)
  // drawn pointing to -z, the flat side at +z ...
  const pts = [[-r * tan, -hb], [r * tan, -hb], [ha, -hb + meet], [ha, hb], [-ha, hb], [-ha, -hb + meet]]
  // ... and turned to point along `tri`: (0, -1) goes to (-sin, -cos)
  return placed(layer, pts, Math.atan2(-tri[0], -tri[1]))
}

/** Is this a square cloud turned off the grid — one its box does not describe? */
const turnedSquare = (layer) => !!layer.sq && layer.bx != null && ((layer.turn ?? 0) % 90) !== 0

/** A square layer's outline, turned as it is: four [x, z] points, in order round it. */
export function squareOutline(layer) {
  const [bx, bz] = unturned(layer)
  return placed(layer, [[-bx, -bz], [bx, -bz], [bx, bz], [-bx, bz]], ((layer.turn ?? 0) * Math.PI) / 180)
}

/** The corners of a layer that is not round: its hexagon or triangle, a turned square, or its box. */
const outlineOf = (layer) => (layer.hex ? hexOutline(layer) : layer.tri ? triOutline(layer) : turnedSquare(layer) ? squareOutline(layer) : [
  [layer.cx - layer.hx, layer.cz - layer.hz], [layer.cx + layer.hx, layer.cz - layer.hz],
  [layer.cx + layer.hx, layer.cz + layer.hz], [layer.cx - layer.hx, layer.cz + layer.hz],
])

/** How far a point is from a convex outline, its points either way round; 0 on or inside it. */
function distanceToOutline(pts, x, z) {
  let left = true
  let right = true
  let best = Infinity
  for (let k = 0; k < pts.length; k++) {
    const [ax, az] = pts[k]
    const [bx, bz] = pts[(k + 1) % pts.length]
    const ex = bx - ax
    const ez = bz - az
    const side = ex * (z - az) - ez * (x - ax)
    if (side < 0) left = false
    if (side > 0) right = false
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)))
    best = Math.min(best, Math.hypot(x - ax - t * ex, z - az - t * ez))
  }
  return left || right ? 0 : best
}

/**
 * Do two convex outlines overlap — share area, not merely touch? Separating
 * axes: they are apart if, along the normal of some edge of either, their
 * shadows do not overlap.
 */
function outlinesOverlap(p, q) {
  for (const pts of [p, q]) {
    for (let k = 0; k < pts.length; k++) {
      const [ax, az] = pts[k]
      const [bx, bz] = pts[(k + 1) % pts.length]
      const nx = az - bz
      const nz = bx - ax
      const span = (ps) => ps.reduce(([lo, hi], [x, z]) => {
        const v = x * nx + z * nz
        return [Math.min(lo, v), Math.max(hi, v)]
      }, [Infinity, -Infinity])
      const [plo, phi] = span(p)
      const [qlo, qhi] = span(q)
      const eps = 1e-9 * Math.hypot(nx, nz)
      if (phi <= qlo + eps || qhi <= plo + eps) return false
    }
  }
  return true
}

/** How far a point is from a layer's plan shape; 0 inside it. */
function distanceTo(layer, x, z) {
  if (layer.r != null) return Math.max(0, Math.hypot(x - layer.cx, z - layer.cz) - layer.r)
  if (layer.hex || layer.tri || turnedSquare(layer)) return distanceToOutline(outlineOf(layer), x, z)
  const dx = Math.max(0, Math.abs(x - layer.cx) - layer.hx)
  const dz = Math.max(0, Math.abs(z - layer.cz) - layer.hz)
  return Math.hypot(dx, dz)
}

/** Do two clouds' plan shapes overlap? Circles as circles, hexagons, triangles and turned squares as themselves, anything else as its box. */
export function planOverlap(a, b) {
  if (a.r != null && b.r != null) return Math.hypot(a.cx - b.cx, a.cz - b.cz) < a.r + b.r - 1e-9
  if (a.r != null) return distanceTo(b, a.cx, a.cz) < a.r - 1e-9
  if (b.r != null) return distanceTo(a, b.cx, b.cz) < b.r - 1e-9
  if (a.hex || b.hex || a.tri || b.tri || turnedSquare(a) || turnedSquare(b)) return outlinesOverlap(outlineOf(a), outlineOf(b))
  return Math.abs(a.cx - b.cx) < a.hx + b.hx - 1e-9 && Math.abs(a.cz - b.cz) < a.hz + b.hz - 1e-9
}

/**
 * How far out the lower cloud's wire runs at a depth below the ceiling: its
 * legs go from `head` at the ceiling (depth 0) to `foot` at its own top.
 */
export const wireReach = (lower, depth) =>
  lower.head + (lower.foot - lower.head) * Math.min(1, Math.max(0, depth / lower.top))

/**
 * May these two clouds share plan space? True when they do not touch in plan
 * at all, or when one hangs clear above the other (see the top of the file).
 */
export function layersClear(a, b) {
  if (!planOverlap(a, b)) return true
  const [upper, lower] = a.top <= b.top ? [a, b] : [b, a]
  if (lower.top - upper.bottom < LAYER_GAP_M - 1e-9) return false
  // The legs are widest, of the stretch the upper cloud spans, at its underside.
  const reach = wireReach(lower, upper.bottom) + WIRE_MARGIN_M
  return distanceTo(upper, lower.wx ?? lower.cx, lower.wz ?? lower.cz) >= reach - 1e-9
}
