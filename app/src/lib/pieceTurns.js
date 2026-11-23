// ONE PIECE TURNED — a pebble of a placed Pebble, a wing of a placed Fly (and
// of the Fly designs, which the Pebble's code draws).
//
// Asked for: "can we make the pebble's and fly's set's individual pebble and
// fly rotatable - both horizontally and vertically", and decided with the
// user: SPIN and TILT, set with angle boxes in the set's editor. Then: "for
// the tilting functionality, can u use fusion as a reference" — tilt in more
// than one direction, with handles on the ceiling like Fusion's Move/Copy
// (three/TurnHandles.jsx). Decided with the user: two tilts and a spin.
//
//   spin  turns the piece about its own hanging point, in plan: 0–359°.
//   tilt  tips it front to back, about the level axis across it (its X, as
//         spun): ±PIECE_TILT_MAX°.
//   roll  tips it side to side, about the axis along it (its Z, as spun and
//         tilted): ±PIECE_TILT_MAX°. Shown as "Tilt Z".
//
// One rotation, in that order — spin, then tilt about the spun X, then roll
// about the spun-and-tilted Z (an Euler 'YXZ'). A turn saved before roll
// existed has none, and draws exactly as it did.
//
// The pivot is the TOP of the piece over its middle — where it is fixed — so
// the fitting it hangs from stays where it was and the piece turns under it
// rather than drifting off it. Held per set in `pieceTurns`, keyed by the
// piece's number (pebbleIndex / wingIndex, as its colour of its own is): only
// the turned are kept. Pure — no three.js; the renderer is three/pieceTurns.

/** The most a piece tips, either way, in degrees — front to back and side to side. */
export const PIECE_TILT_MAX = 45
/** What one press of the angle boxes moves, in degrees. */
export const PIECE_STEP = 5
/** What a handle dragged with Shift held snaps to, in degrees. */
export const PIECE_SNAP = 15

const wrap = (deg) => ((Math.round(deg) % 360) + 360) % 360
const tip = (deg) => Math.max(-PIECE_TILT_MAX, Math.min(PIECE_TILT_MAX, Math.round(Number(deg) || 0)))

/**
 * `pieceTurns` tidied: a spin in 0–359, a tilt and a roll within
 * ±PIECE_TILT_MAX, whole degrees; a piece at none of them dropped; a number
 * outside the set's `count` pieces (when known) dropped — a set turned to
 * another model keeps none of the old one's. A roll of 0 is left out, so a
 * turn saved before roll existed comes back exactly as it was.
 */
export function cleanPieceTurns(turns, count = null) {
  const out = {}
  for (const [k, t] of Object.entries(turns ?? {})) {
    const i = Number(k)
    if (!Number.isInteger(i) || i < 0 || (Number.isInteger(count) && i >= count)) continue
    const spin = wrap(Number(t?.spin) || 0)
    const tilt = tip(t?.tilt)
    const roll = tip(t?.roll)
    if (spin || tilt || roll) out[i] = roll ? { spin, tilt, roll } : { spin, tilt }
  }
  return out
}

/** One piece's turn: { spin, tilt, roll }, level when it has none. */
export const pieceTurnAt = (p, i) => ({ spin: 0, tilt: 0, roll: 0, ...(p?.pieceTurns?.[i] ?? {}) })

/** `pieceTurns` with one piece set; level, it is taken out. */
export function withPieceTurn(turns, i, turn) {
  const next = { ...(turns ?? {}), [i]: { ...pieceTurnAt({ pieceTurns: turns }, i), ...turn } }
  return cleanPieceTurns(next)
}

/** Level again: every angle 0. */
export const LEVEL = { spin: 0, tilt: 0, roll: 0 }

const rad = (deg) => (deg * Math.PI) / 180

/**
 * A point of the piece, in the set's frame relative to its pivot, as the turn
 * leaves it: [x, y, z] → [x, y, z]. Roll about Z, then tilt about X, then spin
 * about Y — the matrix Ry·Rx·Rz that three.js's Euler 'YXZ' is.
 */
export function turnPoint([x, y, z], { spin = 0, tilt = 0, roll = 0 } = {}) {
  const [cr, sr] = [Math.cos(rad(roll)), Math.sin(rad(roll))]
  const [ct, st] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))]
  const [cs, ss] = [Math.cos(rad(spin)), Math.sin(rad(spin))]
  // about Z: x' = x cos − y sin, y' = x sin + y cos
  const x1 = x * cr - y * sr
  const y1 = x * sr + y * cr
  // about X: y' = y cos − z sin, z' = y sin + z cos
  const y2 = y1 * ct - z * st
  const z2 = y1 * st + z * ct
  // about Y: x' = x cos + z sin, z' = −x sin + z cos
  return [x1 * cs + z2 * ss, y2, -x1 * ss + z2 * cs]
}

/**
 * A piece's outline in plan as it is turned, seen from straight below — the
 * far side of a tipped piece comes nearer, by the cosine. In the set's own
 * frame, [x, z] metres, as the outlines are.
 *
 * Turned about where the piece turns: with `at` an outline that has a `hang`
 * (the joint where its fitting meets the rail — lib/fittings), about that,
 * the piece `at.y` below it, so a piece that swings under its joint is drawn
 * where it swung to; without one, about its own middle.
 */
export function turnedRing(ring, centre, turn = {}, at = null) {
  const { spin = 0, tilt = 0, roll = 0 } = turn
  if (!spin && !tilt && !roll) return ring
  const [cx, cy, cz] = at?.hang ?? [centre[0], 0, centre[1]]
  const dy = at?.hang ? (at.y ?? cy) - cy : 0
  return ring.map(([x, z]) => {
    const [tx, , tz] = turnPoint([x - cx, dy, z - cz], { spin, tilt, roll })
    return [cx + tx, cz + tz]
  })
}

/** A set's outlines, each turned as `pieceTurns` says — the same objects for the level. */
export function turnedOutlines(outlines, pieceTurns) {
  if (!outlines || !pieceTurns || !Object.keys(pieceTurns).length) return outlines
  return outlines.map((o) => {
    const t = pieceTurns[o.index]
    return t ? { ...o, ring: turnedRing(o.ring, o.centre, t, o) } : o
  })
}

// ---------------------------------------------------------------------------
// THE HANDLES — what each one turns about, and what a drag does.
// ---------------------------------------------------------------------------

/**
 * The three angles, in the order the handles are offered: tip front to back,
 * tip side to side, spin. `axis` is the letter Fusion would give it; `colour`
 * is that axis's, as Fusion, three.js and every CAD package draw them.
 */
export const TURN_KEYS = [
  { key: 'tilt', axis: 'X', label: 'Tilt X', colour: '#e5484d', limit: PIECE_TILT_MAX },
  { key: 'roll', axis: 'Z', label: 'Tilt Z', colour: '#3e7bfa', limit: PIECE_TILT_MAX },
  { key: 'spin', axis: 'Y', label: 'Spin', colour: '#2fa36b', limit: null },
]

/**
 * The axis each angle turns the piece about, in the set's frame, unit length,
 * for the turn as it is. Each is a TRUE axis for its angle: turning the piece
 * by d about pieceAxes(t)[key] is exactly the turn with that angle d larger.
 *
 *   spin  straight up, +Y — it never tips.
 *   tilt  the spun X: Ry·X. Tilting does not move it.
 *   roll  the spun-and-tilted Z: Ry·Rx·Z. Rolling does not move it.
 *
 * So a drag of one handle changes one number, and the boxes and the handles
 * can never disagree about what the piece is doing.
 */
export function pieceAxes({ spin = 0, tilt = 0 } = {}) {
  const [cs, ss] = [Math.cos(rad(spin)), Math.sin(rad(spin))]
  const [ct, st] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))]
  return {
    spin: [0, 1, 0],
    tilt: [cs, 0, -ss],
    roll: [ct * ss, -st, ct * cs],
  }
}

/**
 * Two directions in the plane a handle's ring lies in — square to its axis,
 * and to each other, with u × v = the axis, so an angle measured from u
 * towards v grows as the piece turns the positive way.
 */
export function ringBasis(turn = {}) {
  const { spin = 0, tilt = 0 } = turn
  const a = pieceAxes(turn)
  const [cs, ss] = [Math.cos(rad(spin)), Math.sin(rad(spin))]
  const [ct, st] = [Math.cos(rad(tilt)), Math.sin(rad(tilt))]
  const spunZ = [ss, 0, cs]
  const up = [0, 1, 0]
  // The piece's own up, as spun and tilted: Ry·Rx·Y.
  const ownUp = [st * ss, ct, st * cs]
  return {
    spin: { u: spunZ, v: a.tilt },          // Z × X = Y
    tilt: { u: up, v: spunZ },              // Y × Z = X
    roll: { u: a.tilt, v: ownUp },          // X × Y = Z
  }
}

/**
 * The turn after a handle has been dragged through `delta` degrees: the one
 * angle it holds, moved and tidied — a spin wrapped into 0–359, a tilt held
 * within ±PIECE_TILT_MAX. With `snap` (Shift), the angle lands on a multiple
 * of PIECE_SNAP; otherwise on a whole degree.
 */
export function turnBy(turn, key, delta, { snap = false } = {}) {
  const t = { ...LEVEL, ...(turn ?? {}) }
  let v = t[key] + delta
  if (snap) v = Math.round(v / PIECE_SNAP) * PIECE_SNAP
  v = key === 'spin' ? wrap(v) : tip(v)
  return { ...t, [key]: v }
}

/** "Spin 30°, Tilt X 10°" — the angles a piece is turned by, or 'level'. */
export function turnSaid(turn) {
  const t = { ...LEVEL, ...(turn ?? {}) }
  const said = TURN_KEYS.filter((k) => t[k.key]).map((k) => `${k.label} ${t[k.key]}°`)
  return said.length ? said.join(', ') : 'level'
}
