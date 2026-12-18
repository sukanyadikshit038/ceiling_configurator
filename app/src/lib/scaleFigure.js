// Where the person for scale stands — see three/ScaleFigure.jsx. Pure, so it
// can be checked without a renderer.

/** Shown at all: "Add a person at the floor for scale just to see how it looks". */
export const SHOW_SCALE_FIGURE = true
/** How tall the figure stands, in metres. */
export const FIGURE_HEIGHT_M = 1.75
/** How far in from the zone's corner it stands, in metres. */
export const FIGURE_INSET_M = 1

/**
 * Where it stands and which way it faces, for a ceiling zone ({ minX, maxX,
 * minZ, maxZ }): FIGURE_INSET_M in from the (minX, minZ) corner — nearer in
 * on a small ceiling, a third of it at most — turned to the zone's middle.
 * THAT corner because Home stands at eye level by the opposite one, looking
 * up across the ceiling to it: a person there is in the picture, under the
 * ceiling, where one by the camera's own corner or a side one is below the
 * frame.
 */
export function figurePlace(c) {
  const inset = Math.min(FIGURE_INSET_M, (c.maxX - c.minX) / 3, (c.maxZ - c.minZ) / 3)
  const x = c.minX + inset
  const z = c.minZ + inset
  const turn = Math.atan2(((c.minX + c.maxX) / 2) - x, ((c.minZ + c.maxZ) / 2) - z)
  return { x, z, turn }
}
