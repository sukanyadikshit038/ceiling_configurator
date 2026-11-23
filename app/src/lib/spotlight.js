// THE EDITOR'S SPOTLIGHT — asked for as "when a model is selected for editing,
// that model shouldn't be faded like the rest, it should be spotlit".
//
// The editor used to dim the whole workspace under one scrim, the set it was
// editing with it — so every change was made to something seen through a
// tint. A DOM scrim cannot leave a hole the shape of a 3D model, so the scrim
// is now four pieces, each the same tint, which add up to the old one
// everywhere except on the set:
//
//   the 3D view   dimmed in WebGL once the scene is drawn, everywhere the set
//                 is not — the set's own pixels marked first in the stencil
//                 buffer, so they are left exactly as drawn (Spotlight.jsx);
//   the sidebar   the old scrim, over just the part of the workspace that is
//                 not the view (EditModal);
//   what floats over the view — the product card, the presets, the counts,
//                 the view buttons, the dimension figures — through a colour
//                 matrix that IS the scrim's blend (index.css, [data-spotlit]);
//   the view cube, drawn by its own HUD after the rest of the view is
//                 dimmed: its corner is dimmed once it is drawn (Spotlight.jsx).
//
// All from the theme's own --scrim at SCRIM_ALPHA, so where one piece meets
// the next there is nothing to see.
//
// Why the set itself rather than "everything below its box on the ceiling",
// which was the suggestion: a column down from the ceiling, seen from eye
// level, runs to the floor and lights whatever stands in front of or behind
// the set in it. The set's own outline lights the set and nothing else.
// The patch on the ceiling under it is lit too (`userData.spotOf`), since that
// is how the set is marked as the one in hand.

/** How much of the scrim colour goes over what it dims — `bg-scrim/30`. */
export const SCRIM_ALPHA = 0.3

/**
 * The sets the editor is on: every selected one when it edits several — the
 * pencil on one of a selection opens the group tools for all of them — else
 * the one. None when it is shut.
 */
export function spotlitIds(editId, selectedIds = []) {
  if (editId == null) return []
  return selectedIds.length > 1 && selectedIds.includes(editId) ? [...selectedIds] : [editId]
}

/** An HSL token as index.css writes them — '215.3 24.6% 27.1%' — as sRGB, 0 to 1. */
export function hslToken(token) {
  const [h = 0, s = 0, l = 0] = String(token).trim().split(/[\s,/]+/).map(parseFloat)
  const sat = s / 100
  const lig = l / 100
  const k = (n) => (n + h / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [f(0), f(8), f(4)]
}

/** The theme's scrim colour, read off the page — the one token both sides share. */
export function readScrim() {
  if (typeof document === 'undefined') return [0, 0, 0]
  return hslToken(getComputedStyle(document.documentElement).getPropertyValue('--scrim') || '0 0% 0%')
}

/** A colour seen through the scrim: the scrim alpha-blended over it. */
export function tint(rgb, scrim, alpha = SCRIM_ALPHA) {
  return rgb.map((v, i) => v * (1 - alpha) + scrim[i] * alpha)
}

/**
 * tint() as an SVG colour matrix, for the DOM over the view. In sRGB, as the
 * scrim blends — the filter must say so, since SVG filters default to linear.
 * Alpha is left alone, so a half-clear card dims what shows through it by
 * exactly as much as the view around it.
 */
export function tintMatrix(scrim, alpha = SCRIM_ALPHA) {
  const k = +(1 - alpha).toFixed(4)
  const [r, g, b] = scrim.map((v) => +(v * alpha).toFixed(4))
  return `${k} 0 0 0 ${r}  0 ${k} 0 0 ${g}  0 0 ${k} 0 ${b}  0 0 0 1 0`
}

/**
 * A part a set draws only to be picked — the clear box over a whole set that
 * catches clicks between its fins — and never to be seen. Not part of its
 * outline, or the spotlight would be a box.
 */
export function pickOnly(material) {
  if (Array.isArray(material)) return material.every(pickOnly)
  return material.visible === false || material.colorWrite === false
    || (material.transparent && material.opacity === 0)
}

/**
 * The roots of the sets being edited in a scene — each set's group carries
 * its id as `setId` — and the ceiling patches marking them (`spotOf`). Not
 * into any other set, which holds no patch, so a big scene is walked once.
 */
export function spotRoots(scene, ids, out = []) {
  const id = scene.userData?.setId ?? scene.userData?.spotOf
  if (id != null) {
    if (ids.includes(id)) out.push(scene)
    return out
  }
  for (const c of scene.children) spotRoots(c, ids, out)
  return out
}
