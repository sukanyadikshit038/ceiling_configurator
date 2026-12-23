// The X × Y count: how many of a product one click lays down — X across, Y
// down. A BRUSH setting, not a placed set's: they land as separate sets,
// ungrouped — "when placing models, make them ungrouped by default" (see
// placeAt, brushBlock and landLoose in the store) — so a placed set has no
// count of its own.
//
// Asked for first as "put the x, y thing in clouds too", like the tiles' — and
// then "the xy thing needs to be added for all products": Baffles, Fly and
// Pebble have it too. A ceiling tile's X × Y was something else, the tiles in
// its own block (see tileCells), until "remove the quantity and xy thing from
// ceiling tiles": the ceiling is tiled whole now, and the tiles have none.

/** One to twelve each way, one by default. */
export const XY_FIELD = { min: 1, max: 12, default: 1 }

/**
 * How many squares the X × Y's table picker shows each way (ui/TablePicker).
 * FIXED, not growing as the pointer moves: "make the default ones fixed, the
 * rows and columns would be the same as the quantity". The quantity where the
 * product has one (the tiles'), and the limit where it has none. The tiles'
 * limit is the Quantity's own now ("the rows and columns will be the same as
 * the quantity i told u"), so their grid is the Quantity each way, whatever
 * it is; the cap stays for any other caller.
 */
export const pickerSpan = (quantity, max) =>
  (Number.isFinite(quantity) && quantity >= 1 ? Math.min(max, Math.floor(quantity)) : max)

/** A count kept in range: whole, at least one, at most twelve. */
export const xyCount = (n) => {
  const v = Math.round(Number(n))
  return Number.isFinite(v) ? Math.min(XY_FIELD.max, Math.max(XY_FIELD.min, v)) : XY_FIELD.default
}

/**
 * The products whose X × Y, if any, is a count of separate sets: everything
 * but a tile, whose X × Y is its own block. Whatever count such a brush holds
 * is the brush's, never a placed set's — placeAt and the fills strip it.
 */
export const xyCounted = (type) => type !== 'tiles'

/**
 * The products that OFFER that count — one click laying X × Y of them: NONE
 * NOW. The baffles' went first ("remove x y thing from baffle altogether"),
 * then the rest: "remove x y thing from fly, pebble and clouds too". A click
 * lays one; a brush that still holds a count from before (a saved draft) lays
 * one too, since nothing reads it for them. A tile's X × Y is not this count
 * — it is the block itself — and stays (TileFields). One list away from
 * coming back: everything that lays a count still reads it from here.
 */
export const XY_OFFERED = Object.freeze([])
export const xyOffered = (type) => XY_OFFERED.includes(type)

/** What each product's X × Y counts, as its field says it (XY_WORDS). */
const XY_MANY = { clouds: 'clouds', fly: 'Flys', pebble: 'Pebbles' }

/**
 * What the ⓘ beside each product's X × Y says, a short sentence a line:
 * "add info button in X Y section". The same facts as the label's tooltip
 * (`help` in ui/XYField's XY_WORDS, and the tiles' in TileFields), said
 * plainly and in order:
 * what the two numbers are, how the pieces sit, that they land as a group,
 * how to set the count, and what the two Fill buttons under it do.
 */
export function xyInfo(type) {
  const many = XY_MANY[type]
  if (!many) return []
  return [
    // non-breaking spaces: "3 × 2" and "1 to 12" are one thing each, not to be
    // broken over a line
    `X is how many across, Y how many down: 3\u00a0×\u00a02 places 6 ${many} in one click. Each can be 1\u00a0to\u00a0${XY_FIELD.max}.`,
    'They sit edge to edge, with no gap between them.',
    'Each lands as a set of its own, to edit or move alone. Select several and Group, in the bar at the top right, makes them one.',
    `Click the X\u00a0×\u00a0Y to choose it: how many, and every block of that many, 1\u00a0×\u00a06, 2\u00a0×\u00a03, 3\u00a0×\u00a02 and 6\u00a0×\u00a01 for 6, with a picture of the one picked. Confirm sets it and moves on to the next question.`,
    'Fill rest of the ceiling lays as many more as fit around what is already there, in the same pattern. Fill whole ceiling replaces everything on the ceiling.',
  ]
}
