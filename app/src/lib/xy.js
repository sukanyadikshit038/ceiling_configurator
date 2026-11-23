// The X × Y count: how many of a product one click lays down — X across, Y
// down. A BRUSH setting, not a placed set's: they land as separate sets, in
// one group or each on its own as chosen (see placeAt, brushBlock and
// xyGrouped in the store), so a placed set has no count of its own.
//
// Asked for first as "put the x, y thing in clouds too", like the tiles' — and
// then "the xy thing needs to be added for all products": Baffles, Fly and
// Pebble have it too. A ceiling tile's X × Y is something else, the tiles in
// its own block (see tileCells), and stays that.

/** One to twelve each way, one by default. */
export const XY_FIELD = { min: 1, max: 12, default: 1 }

/** A count kept in range: whole, at least one, at most twelve. */
export const xyCount = (n) => {
  const v = Math.round(Number(n))
  return Number.isFinite(v) ? Math.min(XY_FIELD.max, Math.max(XY_FIELD.min, v)) : XY_FIELD.default
}

/** The products whose X × Y is a count of separate sets. */
export const xyCounted = (type) => type !== 'tiles'
