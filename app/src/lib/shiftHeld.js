// IS SHIFT HELD DOWN? One answer for the whole app.
//
// Asked for: "when we are holding shift, the edit button is not visible on
// hovering, cause then it get accidently clicked while trying to select the
// panels". Shift-click adds a set to the selection (`additive` in every set's
// click); the Edit button sits on the middle of the set under the pointer, so
// a shift-click aimed at the set could land on the button and open the editor
// instead. The button reads this and stays away while Shift is down
// (three/EditChip).
//
// From the keys, and from every pointer move and press as well: a Shift
// pressed while another window had focus never sends this one a key-down,
// and one let go there never sends a key-up, but the pointer's own events say
// whether it is down. Let go of on blur, and when the tab is hidden.

import { useSyncExternalStore } from 'react'

let held = false
const subs = new Set()
const set = (v) => {
  if (v === held) return
  held = v
  subs.forEach((fn) => fn())
}

let installed = false
function install() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('keydown', (e) => { if (e.key === 'Shift') set(true) }, true)
  window.addEventListener('keyup', (e) => { if (e.key === 'Shift') set(false) }, true)
  window.addEventListener('pointermove', (e) => set(!!e.shiftKey), true)
  window.addEventListener('pointerdown', (e) => set(!!e.shiftKey), true)
  window.addEventListener('blur', () => set(false))
  document.addEventListener('visibilitychange', () => { if (document.hidden) set(false) })
}

/** Is Shift down right now? */
export const shiftHeld = () => held

/** Told whenever it goes down or comes up. Listening starts with the first subscriber. */
export function subscribeShift(fn) {
  install()
  subs.add(fn)
  return () => subs.delete(fn)
}

/** For a component: re-renders as Shift goes down and comes up. */
export const useShiftHeld = () => useSyncExternalStore(subscribeShift, shiftHeld, () => false)
