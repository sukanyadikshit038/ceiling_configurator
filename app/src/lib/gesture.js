// ONE UNDO STEP PER GESTURE.
//
// A slider fires a change for every pixel it is dragged, and each change to a
// placed set takes an undo step: one drag of a cloud's Suspension height
// slider took 61, measured. With the history capped at 40, that one drag
// pushed out every step before it — and taking it back meant pressing Undo
// sixty times. A held arrow key, on a set or in a number box, did the same a
// step per repeat. Found while costing "increase the number of undos and
// redos to infinite", and agreed with the user as the first half of the
// answer (the other is the memory-capped history in the store).
//
// So a control that makes many changes out of one movement of the hand says
// so: beginGesture() when the movement starts, endGesture() when it ends. In
// between, the FIRST change takes its undo step as usual — the ceiling as it
// was before the gesture — and the rest take none, so one Undo takes the whole
// gesture back. The store asks mergedIntoGesture() before every step it takes.
//
// No product knowledge, and no store: anything that changes the document
// through the store is covered, whichever control it came from.

let open = null

// A gesture whose end was never heard — the pointer let go in another window,
// the tab hidden mid-drag — must not go on swallowing every step after it.
// (No window under Node, where verify drives the store.)
const abandon = () => endGesture()
const page = typeof window !== 'undefined'

/** A movement of the hand starts: until it ends, its changes are one step. */
export function beginGesture() {
  if (open) return
  open = { took: false }
  if (!page) return
  window.addEventListener('blur', abandon)
  document.addEventListener('visibilitychange', abandon)
}

/** It ends: the next change takes a step of its own again. */
export function endGesture() {
  if (!open) return
  open = null
  if (!page) return
  window.removeEventListener('blur', abandon)
  document.removeEventListener('visibilitychange', abandon)
}

/**
 * For the store, before it takes an undo step: true when the gesture under
 * way has already taken its one, so this change rides on it.
 */
export function mergedIntoGesture() {
  if (!open) return false
  if (open.took) return true
  open.took = true
  return false
}

/** Whether a gesture is under way — for tests and nothing else. */
export const gestureOpen = () => open != null

/**
 * The props that make a pointer drag one gesture: begun on the press, ended
 * on the release wherever the pointer is by then — it can leave the control
 * mid-drag — or on a cancel.
 */
export function pointerGesture() {
  return {
    onPointerDown: () => {
      beginGesture()
      const done = () => {
        endGesture()
        window.removeEventListener('pointerup', done, true)
        window.removeEventListener('pointercancel', done, true)
      }
      window.addEventListener('pointerup', done, true)
      window.addEventListener('pointercancel', done, true)
    },
  }
}
