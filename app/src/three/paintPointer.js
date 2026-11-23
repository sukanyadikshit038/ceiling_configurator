// The paint tool, as each placed set sees it. Every set's pick box calls these
// first — BaffleSet, TileSet, CloudSet, FlySet, PebbleSet — so a click with the
// paint tool paints (or picks) instead of selecting and starting a drag, and
// the cursor says before the click whether the paint will go on.
//
// Read off the store at the moment of the event rather than subscribed to: a
// set does not need to re-render when the paint changes, only to answer the
// next pointer event correctly.

import { useStore } from '../lib/store.js'

/** A pointer-down while painting: paint or pick, and claim the event. */
export function paintDown(e, id) {
  const s = useStore.getState()
  if (s.tool !== 'paint') return false
  e.stopPropagation()
  s.paintClick(id)
  return true
}

/**
 * The cursor over a set while painting — `copy` where the paint will go on,
 * `not-allowed` where it will not, a crosshair where the click will pick — or
 * null when the paint tool is not in hand.
 */
export function paintCursor(id) {
  const s = useStore.getState()
  if (s.tool !== 'paint') return null
  const v = s.paintVerdict(id)
  return v === 'ok' ? 'copy' : v === 'pick' ? 'crosshair' : 'not-allowed'
}

/** Is the paint tool in hand? For handlers that should stand down. */
export const painting = () => useStore.getState().tool === 'paint'

/**
 * In Isolate, with Paint on: a click on one fin or tile paints (or picks) that
 * part. Returns false — leave the click to the view — when Paint is off.
 */
export function paintPart(id, part) {
  const s = useStore.getState()
  if (!s.focusPaint) return false
  s.paintClick(id, part)
  return true
}

/** The cursor over one fin or tile in Isolate with Paint on, else null. */
export function paintPartCursor(id, part) {
  const s = useStore.getState()
  if (!s.focusPaint) return null
  const v = s.paintVerdict(id, part)
  return v === 'ok' ? 'copy' : v === 'pick' ? 'crosshair' : 'not-allowed'
}
