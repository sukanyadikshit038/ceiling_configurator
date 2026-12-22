// DOES A TURNED PIECE TOUCH ANYTHING? — while its turn handle is dragged.
//
// Asked for: "when tilting, can we make it not hit hardware ... when it hits a
// position where its touching another model or hardware, it shows red but the
// user can still rotate it, only if he drops it in a red state, it goes back
// to the state from where user picked it up". Only for a DRAG of a handle
// (three/TurnHandles); an angle typed into a box is taken as typed.
//
// The piece is its SOLID: the convex hull, in 3D, of its meshes' points,
// level, in the set's frame — kept as the planes of its faces (`planes`).
// Turned, it is that solid turned about its pivot (the joint — lib/fittings).
//
// It was a SLAB — its outline in plan between its lowest and highest points —
// until "even tho it can rotate, its very limited, even tho the fly/pebble is
// not touching any hardware it says its touching", with a photograph of Flys
// overlapping without touching. A Fly's wing hangs 6° off level, so its slab
// was 81 mm deep round a 39 mm panel, and a pebble is a cushion, thinner at
// its edge than its slab: rails, rods and neighbours 13 to 60 mm clear of the
// real piece were inside the slab, and called touching. The solid is the
// piece. (A slab given as `ring`, `lo` and `hi` is still taken, as the prism
// it is: prismPlanes.)
//
// Two tests, both cheap enough to run on every pointer move:
//
//   - every OBSTACLE POINT — the vertices of everything near it that is not
//     this piece or its own fitting: the rails, rods and clamps, the other
//     pieces and their fittings, other sets — taken back into the piece's
//     level frame (the turn undone) and tested against the solid;
//   - every point of THE PIECE, turned, tested against the other pieces'
//     solids (each as it is turned) and against the small, straight parts as
//     boxes — so an edge poked through the middle of a neighbour, or across a
//     thin rod between two of its vertices, still counts.
//
// Points and boxes are in the set's model frame, metres. "Touching" is within
// CLASH_MARGIN_M. What the piece is NEAR where a turn starts (within the
// margin, not in it) may stay near, or come away — never go in. It was left
// out of the turn altogether (the piece's own business, and counting it would
// leave every drag red with no way out), until "with handles it wasnt going
// through the hardware (good) but with the input fields, i could have them
// clash with the hardware to some extent". A drag is one turn from where it
// was pressed; + and − are turns of 5° each from where the last one left it.
// So a step that ended within the margin of a rail left the rail out of the
// next, which could go in. Now near is held at the surface (turnRefused), so
// steps add up to no more than one turn does. What a piece is already IN at
// the start — only a design saved before the boxes were tested — is still
// left out, so it can be turned free; the first turn that finds it out holds
// it out.
// Pure — no three.js.

import { turnPoint, PIECE_TILT_MAX } from './pieceTurns.js'

/** How close counts as touching, in metres. */
export const CLASH_MARGIN_M = 0.003

const rad = (deg) => (deg * Math.PI) / 180

/** The turn undone: a point in the turned frame taken back to the level one. */
export function unturnPoint([x, y, z], { spin = 0, tilt = 0, roll = 0 } = {}) {
  const [cs, ss] = [Math.cos(rad(spin)), Math.sin(rad(spin))]
  const [ct, st] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))]
  const [cr, sr] = [Math.cos(rad(roll)), Math.sin(rad(roll))]
  // about Y by -spin
  const x1 = x * cs - z * ss
  const z1 = x * ss + z * cs
  // about X by -tilt
  const y2 = y * ct + z1 * st
  const z2 = -y * st + z1 * ct
  // about Z by -roll
  return [x1 * cr + y2 * sr, -x1 * sr + y2 * cr, z2]
}

/**
 * A prism as planes: the convex `ring` in plan ([[x, z]…]) between heights
 * `lo` and `hi`. Planes are [nx, ny, nz, c, …], n outward and unit, a point
 * inside when n·p − c ≤ 0 for every one.
 */
export function prismPlanes(ring, lo, hi) {
  const cx = ring.reduce((t, q) => t + q[0], 0) / ring.length
  const cz = ring.reduce((t, q) => t + q[1], 0) / ring.length
  const out = [0, 1, 0, hi, 0, -1, 0, -lo]
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    let nx = bz - az
    let nz = -(bx - ax)
    const L = Math.hypot(nx, nz)
    if (!L) continue
    nx /= L; nz /= L
    // outward: away from the middle of the ring
    if ((cx - ax) * nx + (cz - az) * nz > 0) { nx = -nx; nz = -nz }
    out.push(nx, 0, nz, nx * ax + nz * az)
  }
  return out
}

/**
 * A solid: { planes, bounds: [minX, minY, minZ, maxX, maxY, maxZ], pivot:
 * [x, y, z], turn } — the piece LEVEL, turned about its pivot. Given as a
 * slab ({ ring, lo, hi }) it is made the prism.
 */
const solidOf = (s) => {
  if (s.planes && s.bounds) return s
  const xs = s.ring.map((q) => q[0])
  const zs = s.ring.map((q) => q[1])
  return {
    ...s,
    planes: s.planes ?? prismPlanes(s.ring, s.lo, s.hi),
    bounds: s.bounds ?? [Math.min(...xs), s.lo, Math.min(...zs), Math.max(...xs), s.hi, Math.max(...zs)],
  }
}

/** Is p (in the set's frame) within `margin` of the solid, as it is turned? */
function inSolid(solid, p, margin) {
  const [px, py, pz] = solid.pivot
  const [x, y, z] = unturnPoint([p[0] - px, p[1] - py, p[2] - pz], solid.turn)
  const lx = x + px
  const ly = y + py
  const lz = z + pz
  const b = solid.bounds
  if (lx < b[0] - margin || ly < b[1] - margin || lz < b[2] - margin || lx > b[3] + margin || ly > b[4] + margin || lz > b[5] + margin) return false
  const P = solid.planes
  for (let i = 0; i < P.length; i += 4) if (P[i] * lx + P[i + 1] * ly + P[i + 2] * lz - P[i + 3] > margin) return false
  return true
}

/**
 * How far p is outside a solid, as it is turned: the most any of its faces
 * says (≤ 0 inside — then how deep). Infinity when it is well clear of the
 * solid's bounds, which is all a caller needs: clear.
 */
function depthIn(solid, p, margin) {
  const [px, py, pz] = solid.pivot
  const [x, y, z] = unturnPoint([p[0] - px, p[1] - py, p[2] - pz], solid.turn)
  const lx = x + px
  const ly = y + py
  const lz = z + pz
  const b = solid.bounds
  if (lx < b[0] - margin || ly < b[1] - margin || lz < b[2] - margin || lx > b[3] + margin || ly > b[4] + margin || lz > b[5] + margin) return Infinity
  const P = solid.planes
  let d = -Infinity
  for (let i = 0; i < P.length; i += 4) d = Math.max(d, P[i] * lx + P[i + 1] * ly + P[i + 2] * lz - P[i + 3])
  return d
}

/** How far p is outside a box (≤ 0 inside). */
const boxDepth = (b, p) => Math.max(b.min[0] - p[0], p[0] - b.max[0], b.min[1] - p[1], p[1] - b.max[1], b.min[2] - p[2], p[2] - b.max[2])

/** Rounding, and no more: what is near at the start may not go this far into it. */
const INTO_M = 0.0001

/**
 * Whether a turn is refused, by how close one thing came at its start (`d0`)
 * and comes at its end (`d1`), in metres (≤ 0: in it):
 *   clear at the start    it must stay clear, outside the margin;
 *   near at the start     (within the margin, not in) it may stay near or come
 *                         away, never go in;
 *   in it at the start    (only a design saved before the boxes were tested,
 *                         18 December) — left out, as everything touched at
 *                         the start was: free to come out, and held as above
 *                         from the first turn that finds it out.
 */
function turnRefused(d0, d1, margin) {
  if (d0 > margin) return d1 <= margin
  if (d0 >= 0) return d1 < -INTO_M
  return false
}

/** Whether p touches a solid (or slab), turned as it says — for the checks. */
export const touchesSolid = (solid, p, margin = CLASH_MARGIN_M) => inSolid(solidOf({ turn: {}, ...solid }), p, margin)

/**
 * The clash test for one drag.
 *
 *   piece      { planes, bounds, pivot }       the piece, level — or a slab,
 *              { ring, lo, hi, pivot }         taken as its prism
 *   own        Float32Array of [x, y, z]…      points of the piece, level
 *   points     Float32Array of [x, y, z]…      obstacle points, as they are
 *   slabs      [{ planes, bounds, pivot, turn }] the other pieces, as they are
 *              (or slabs, as above)
 *   boxes      [{ min, max }]                  small, straight parts
 *   start      the turn the drag starts from
 *
 * Returns turn => whether the piece, so turned, touches anything that it did
 * not already touch at `start`.
 */
export function makeClash({ piece, own, points = new Float32Array(0), slabs = [], boxes = [], start = {}, margin = CLASH_MARGIN_M }) {
  const me = solidOf({ ...piece, turn: start })
  const others = slabs.map(solidOf)
  const P = (arr, i) => [arr[i], arr[i + 1], arr[i + 2]]
  const turned = (turn) => {
    const [px, py, pz] = piece.pivot
    const out = new Float32Array(own.length)
    for (let i = 0; i < own.length; i += 3) {
      const [x, y, z] = turnPoint([own[i] - px, own[i + 1] - py, own[i + 2] - pz], turn)
      out[i] = x + px; out[i + 1] = y + py; out[i + 2] = z + pz
    }
    return out
  }
  // How each thing stands where the turn starts — see the top of this file.
  // A point of the hardware: its own depth in the piece. Another piece or a
  // box: the closest the piece's own points come to it.
  const atStart = turned(start)
  const pointStart = new Float32Array(points.length / 3)
  for (let i = 0; i < points.length; i += 3) pointStart[i / 3] = depthIn(me, P(points, i), margin)
  const closest = (pts, depth) => {
    let d = Infinity
    for (let i = 0; i < pts.length; i += 3) d = Math.min(d, depth(P(pts, i)))
    return d
  }
  const slabStart = others.map((s) => closest(atStart, (q) => depthIn(s, q, margin)))
  const boxStart = boxes.map((b) => closest(atStart, (q) => boxDepth(b, q)))

  return (turn) => {
    const slab = { ...me, turn }
    for (let i = 0; i < points.length; i += 3) {
      if (turnRefused(pointStart[i / 3], depthIn(slab, P(points, i), margin), margin)) return true
    }
    if (!others.length && !boxes.length) return false
    const mine = turned(turn)
    for (let j = 0; j < others.length; j++) {
      if (turnRefused(slabStart[j], closest(mine, (q) => depthIn(others[j], q, margin)), margin)) return true
    }
    for (let j = 0; j < boxes.length; j++) {
      if (turnRefused(boxStart[j], closest(mine, (q) => boxDepth(boxes[j], q)), margin)) return true
    }
    return false
  }
}

/**
 * WHERE IT IS NOW: whether a drag of ONE angle (`key`), from `start`, touches
 * anything at `angle` — whole degrees, a spin taken round 360. Only where the
 * piece is: a drag taken through a rail and on, clear of it, is clear. It was
 * SWEPT (red from the first angle that touched, on, until the drag came back
 * before it) until "while holding it, i turn it more and now its not hitting,
 * but when i leave it, it will still return to the position because we hit the
 * hardware previosly while we were holding it, we dont want that". Each degree
 * is tested once and remembered for the drag.
 */
export function makeClashAt(clash, start, key) {
  const t0 = { spin: 0, tilt: 0, roll: 0, ...(start ?? {}) }
  const wrap = (a) => ((a % 360) + 360) % 360
  const held = (a) => (key === 'spin' ? wrap(a) : Math.max(-PIECE_TILT_MAX, Math.min(PIECE_TILT_MAX, a)))
  const seen = new Map()
  return (angle) => {
    const a = held(Math.round(angle))
    if (!seen.has(a)) seen.set(a, !!clash({ ...t0, [key]: a }))
    return seen.get(a)
  }
}
