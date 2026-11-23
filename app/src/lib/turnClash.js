// DOES A TURNED PIECE TOUCH ANYTHING? — while its turn handle is dragged.
//
// Asked for: "when tilting, can we make it not hit hardware ... when it hits a
// position where its touching another model or hardware, it shows red but the
// user can still rotate it, only if he drops it in a red state, it goes back
// to the state from where user picked it up". Only for a DRAG of a handle
// (three/TurnHandles); an angle typed into a box is taken as typed.
//
// The piece is a SLAB: its outline in plan (the convex hull lib/pebble and
// lib/fly make for picking) between the lowest and highest points of its
// meshes, level, in the set's frame. Turned, it is that slab turned about its
// pivot (the joint — lib/fittings). Two tests, both cheap enough to run on
// every pointer move:
//
//   - every OBSTACLE POINT — the vertices of everything near it that is not
//     this piece or its own fitting: the rails, rods and clamps, the other
//     pieces and their fittings, other sets — taken back into the piece's
//     level frame (the turn undone) and tested against the slab;
//   - every point of THE PIECE, turned, tested against the other pieces'
//     slabs (each as it is turned) and against the small, straight parts as
//     boxes — so an edge poked through the middle of a neighbour, or across a
//     thin rod between two of its vertices, still counts.
//
// Points and boxes are in the set's model frame, metres. "Touching" is within
// CLASH_MARGIN_M. Whatever the piece already touches where the drag starts is
// left out of that drag: it is the piece's own business (typed there, or
// built so), and counting it would leave every drag red with no way out.
// Pure — no three.js.

import { turnPoint, PIECE_TILT_MAX } from './pieceTurns.js'
import { insideConvex } from './hull.js'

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
 * A slab: { ring: [[x, z]…] convex, lo, hi, pivot: [x, y, z], turn }. The
 * ring and heights are the piece LEVEL; the turn is about the pivot.
 */
function inSlab(slab, p, margin) {
  const [px, py, pz] = slab.pivot
  const [x, y, z] = unturnPoint([p[0] - px, p[1] - py, p[2] - pz], slab.turn)
  const ly = y + py
  if (ly < slab.lo - margin || ly > slab.hi + margin) return false
  const lx = x + px
  const lz = z + pz
  if (lx < slab.box[0] - margin || lx > slab.box[2] + margin || lz < slab.box[1] - margin || lz > slab.box[3] + margin) return false
  return insideConvex(slab.ring, lx, lz) || nearRing(slab.ring, lx, lz, margin)
}

/** Within `margin` of the ring's edge (a point just outside still touches). */
function nearRing(ring, x, z, margin) {
  if (!margin) return false
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i]
    const [bx, bz] = ring[(i + 1) % ring.length]
    const dx = bx - ax
    const dz = bz - az
    const L = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L))
    if (Math.hypot(ax + t * dx - x, az + t * dz - z) <= margin) return true
  }
  return false
}

const withBox = (slab) => {
  const xs = slab.ring.map((q) => q[0])
  const zs = slab.ring.map((q) => q[1])
  return { ...slab, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }
}

const inBox = (b, p, m) => p[0] >= b.min[0] - m && p[0] <= b.max[0] + m && p[1] >= b.min[1] - m
  && p[1] <= b.max[1] + m && p[2] >= b.min[2] - m && p[2] <= b.max[2] + m

/**
 * The clash test for one drag.
 *
 *   piece      { ring, lo, hi, pivot }         the piece, level
 *   own        Float32Array of [x, y, z]…      points of the piece, level
 *   points     Float32Array of [x, y, z]…      obstacle points, as they are
 *   slabs      [{ ring, lo, hi, pivot, turn }] the other pieces, as they are
 *   boxes      [{ min, max }]                  small, straight parts
 *   start      the turn the drag starts from
 *
 * Returns turn => whether the piece, so turned, touches anything that it did
 * not already touch at `start`.
 */
export function makeClash({ piece, own, points = new Float32Array(0), slabs = [], boxes = [], start = {}, margin = CLASH_MARGIN_M }) {
  const me = withBox({ ...piece, turn: start })
  const others = slabs.map(withBox)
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
  // What it touches where the drag starts: left out of this drag.
  const atStart = turned(start)
  const skipPoint = new Uint8Array(points.length / 3)
  for (let i = 0; i < points.length; i += 3) if (inSlab(me, P(points, i), margin)) skipPoint[i / 3] = 1
  const live = (list, test) => list.filter((o) => {
    for (let i = 0; i < atStart.length; i += 3) if (test(o, P(atStart, i))) return false
    return true
  })
  const liveSlabs = live(others, (s, p) => inSlab(s, p, margin))
  const liveBoxes = live(boxes, (b, p) => inBox(b, p, margin))

  return (turn) => {
    const slab = { ...me, turn }
    for (let i = 0; i < points.length; i += 3) {
      if (!skipPoint[i / 3] && inSlab(slab, P(points, i), margin)) return true
    }
    if (!liveSlabs.length && !liveBoxes.length) return false
    const mine = turned(turn)
    for (let i = 0; i < mine.length; i += 3) {
      const p = P(mine, i)
      for (const s of liveSlabs) if (inSlab(s, p, margin)) return true
      for (const b of liveBoxes) if (inBox(b, p, margin)) return true
    }
    return false
  }
}

/**
 * SWEPT: whether a drag of ONE angle (`key`), from `start`, has passed through
 * anything on its way to `angle` — whole degrees, unwrapped for a spin (it can
 * go round more than once). Tipped on past a rail, the piece is clear of it
 * again, but it got there through the rail; so each way from the start the
 * first angle that touches is remembered, and everything beyond it is red —
 * until the drag comes back before it. Each degree is tested once.
 */
export function makeSweep(clash, start, key) {
  const t0 = { spin: 0, tilt: 0, roll: 0, ...(start ?? {}) }
  const from = Math.round(t0[key])
  const wrap = (a) => ((a % 360) + 360) % 360
  const held = (a) => (key === 'spin' ? a : Math.max(-PIECE_TILT_MAX, Math.min(PIECE_TILT_MAX, a)))
  const at = (a) => clash({ ...t0, [key]: key === 'spin' ? wrap(a) : a })
  let up = from
  let down = from
  let hitUp = Infinity
  let hitDown = -Infinity
  return (angle) => {
    const a = held(Math.round(angle))
    while (a > up && hitUp === Infinity) { up += 1; if (at(up)) hitUp = up }
    while (a < down && hitDown === -Infinity) { down -= 1; if (at(down)) hitDown = down }
    return a >= hitUp || a <= hitDown
  }
}
