// THE PIECES OF EACH SET, AS DRAWN — so a turn stepped with + / − or typed into
// an angle box is tested against what it would touch, as a dragged one is.
//
// Asked: "in fly pebble, when we do rotate the individual fly pebble from + -
// buttons, it is hitting the hardware sometimes, its not hitting when we do it
// from handle". The handle runs the clash test (three/turnClash, lib/turnClash)
// on the scene it lives in; the boxes are in the sidebar, outside the canvas.
// So each Fly and Pebble set on the ceiling registers its model (`host`), its
// pieces' pivots and its scene here, and the boxes ask turnTouches().
//
// By the item's id; a set registers on mount and when its model changes, and
// unregisters on unmount — only its own entry, so a remount that registered
// first is not undone by the old one going.

import { clashTest } from './turnClash.js'

const sets = new Map()

/** A set's pieces as registered (its scene, model and pivots), or null — for the checks. */
export const piecesOf = (id) => sets.get(id) ?? null

/** Register a set's pieces; returns the unregister. */
export function registerPieces(id, entry) {
  sets.set(id, entry)
  return () => { if (sets.get(id) === entry) sets.delete(id) }
}

/**
 * Would piece `index` of `item`, turned to `turn`, touch anything it does not
 * already touch at `start` (its turn now)? False when the set is not drawn —
 * nothing to test against, and the turn is taken as before.
 */
export function turnTouches(item, index, turn, start) {
  const e = sets.get(item?.id)
  const pivot = e?.pivots?.[index]
  if (!e?.scene || !e.host || !pivot) return false
  const clash = clashTest({ scene: e.scene, host: e.host, pivot, item, start })
  return !!clash && !!clash(turn)
}
