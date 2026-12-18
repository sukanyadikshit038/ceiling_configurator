// Where the person for scale stands — see three/ScaleFigure.jsx. Pure, so it
// can be checked without a renderer.

/** Shown at all: "Add a person at the floor for scale just to see how it looks". */
export const SHOW_SCALE_FIGURE = true
/** How tall the stand-in mannequin stands, in metres (shown only if the model fails). */
export const FIGURE_HEIGHT_M = 1.75
/**
 * What hovering the person says: "on hovering the model, just show its
 * height". Her height, in millimetres as every size in the app is, to the
 * nearest 10 — the scan measures 1697 mm, said "1700 mm".
 */
export const figureHeightLabel = (m) => `${Math.round((m * 1000) / 10) * 10} mm`
/**
 * The person: "I have put a human model in models/human , can you please look
 * at it and try to use it". A scanned figure (RenderPeople's "Mei", posed),
 * one mesh of 30,004 triangles, its colour texture inside the file. Under the
 * asset folder, like the products' models; not in the catalogue, so the upload
 * names it on its own (wantedFiles, scripts/upload-files.mjs).
 */
export const FIGURE_MODEL = 'models/human/rp_mei_posed_001_30k.fbx'
/** The file is in centimetres: 169.7 units tall, so 1.70 m. */
export const FIGURE_MODEL_SCALE = 0.01
/** The turn that brings the model's front to +z, the way figurePlace faces. */
export const FIGURE_MODEL_TURN = 0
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
