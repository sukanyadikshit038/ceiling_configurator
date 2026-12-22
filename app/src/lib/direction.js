// DIRECTION FOR A FLY AND A PEBBLE: "pebble and fly also needs to have
// direction buttons", as the baffles have (BaffleFields' Direction).
//
// Vertical and Horizontal name the way the product's LONG SIDE runs on the
// plan: up and down the screen, or across it — seen from below (the angle
// cube's Bottom) and in the opening view alike. Not by the model's own plan at
// the moment: a Fly 4 is all but square and the Pebble's round presets are,
// and a direction that flipped from one model to the next of the same product
// would be no direction. So it is fixed per product, by the model the product
// is drawn from:
//   - a Fly is drawn long along Z (a Fly 8, 1099 × 2366 mm): unturned it runs
//     up and down — Vertical;
//   - a Pebble is drawn long along X (2207 × 1100 mm, its rails across):
//     unturned it runs across — Horizontal.
//
// It is the set's own `rot`, which the brush already carried (and placeAt and
// brushBlock already turn by), and which Rotate turns a placed set by. A
// quarter turn is the other direction; a half turn is the same direction the
// other way round. So picking the other direction moves it a quarter and no
// more, and picking back undoes it: 0 and 90 swap, and so do 180 and 270 — a
// set Rotate has half-turned keeps its half turn, and Horizontal then
// Vertical never leaves a Fly upside down.
//
// Not a question to answer: the brush opens as the product is drawn (rot 0),
// as the suspension height opens at its default, so Place does not wait on it.

/** Which way each product runs unturned: 'v' (Vertical) or 'h' (Horizontal). */
export const UNTURNED = Object.freeze({ fly: 'v', pebble: 'h' })

/** The products with a Direction of this kind. */
export const hasDirection = (type) => type in UNTURNED

/** The two answers, as the buttons say them. */
export const DIRECTIONS = Object.freeze([
  Object.freeze({ value: 'v', label: 'Vertical' }),
  Object.freeze({ value: 'h', label: 'Horizontal' }),
])

/** Its label: 'Vertical' or 'Horizontal'. */
export const directionLabel = (d) => DIRECTIONS.find((x) => x.value === d)?.label ?? null

/** Is a turn a quarter (90 or 270) rather than none or a half? */
const quarter = (rot) => ((((rot ?? 0) % 180) + 180) % 180) === 90

/** Which way a set of this type runs at this turn: 'v' or 'h'. */
export function directionOf(type, rot) {
  const zero = UNTURNED[type] ?? 'v'
  return quarter(rot) ? (zero === 'v' ? 'h' : 'v') : zero
}

/**
 * The turn that makes it run `want`: its own when it already does, else its
 * partner a quarter away — 0 and 90, 180 and 270.
 */
export function turnFor(type, rot, want) {
  const r = ((rot ?? 0) % 360 + 360) % 360
  if (directionOf(type, r) === want) return r
  return quarter(r) ? (r + 270) % 360 : (r + 90) % 360
}
