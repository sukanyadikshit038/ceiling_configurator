// The button that appears over a set on hover — "Edit", and nothing else —
// and the way into its editor.
//
// One at a time, because the hover it hangs off is one id in the store rather
// than a flag in every set. It lives over the canvas as DOM (drei's Html), so
// three things have to be true of it that are not true of the model under it:
//
// 1. IT IS THE BUTTON AND NOTHING ELSE. Asked for: "only edit should be seen
//    when hovering over model, and make that button a lil bigger". It was a
//    chip: a 20 px pencil saying "Edit" at its left end and the set's name and
//    design code running off to the right as a label. The label is gone; the
//    name and code are still read out to a screen reader (aria-label), and the
//    editor that opens says them in its header. 28 px high, 12 px type, where
//    it was 20 and 10. Earlier: "only when you click the pencil icon will it
//    open the edit modal, else not" — the button is still the only thing that
//    opens it, and nothing around it takes a click.
//
// 2. IT HOLDS THE HOVER, AND KEEPS ITS EVENTS. Moving onto it is leaving the
//    model as far as the canvas knows, and a hover that ended there would take
//    the button away from the pointer reaching for it — so entering holds the
//    hover and leaving lets it go after the usual grace. A press on it would
//    otherwise bubble on to the canvas and select, drag or orbit; it stops
//    here.
//
// 3. IT SITS UNDER THE MODALS. zIndexRange below the editor's and the fabric
//    manager's z-20 and their scrim, so nothing open over the ceiling has a
//    button showing through it.
//
// 4. IT IS CENTRED ON THE MIDDLE OF THE SET. The middle of a set always
//    projects inside its own outline, so the button is always over the model
//    and reaching for it never leaves the model ("when I try to bring my mouse
//    over the pencil button the hover div disappears", when the chip's pencil
//    sat up to 100 px off-centre).
//
// 5. A CLICK OPENS THE EDITOR AND ZOOMS IN: "when i click on edit on hovering
//    them, it should automatically zoom into the view". The editor's own Zoom
//    into view, pressed for you once the editor stands where it will — see
//    `editZoom` in the store and EditDialog.
//
// 6. NOT WHILE SHIFT IS HELD: "when we are holding shift, the edit button is
//    not visible on hovering, cause then it get accidently clicked while
//    trying to select the panels". Shift-click adds a set to the selection,
//    and the button sits on the set's middle, where that click lands. With
//    Shift down (lib/shiftHeld) it is not there; let go, and it is back. If
//    it goes from under the pointer, it lets go of the hover it was holding
//    (2.), so the set beneath takes the hover back as the pointer moves.

import { useEffect } from 'react'
import { Html } from '@react-three/drei'
import { useStore } from '../lib/store.js'
import { useShiftHeld } from '../lib/shiftHeld.js'
import { itemLabel } from '../lib/itemLabel.js'
import { PencilIcon } from '../ui/bits.jsx'

export default function EditChip({ item, position }) {
  const hover = useStore((s) => s.hover)
  const unhover = useStore((s) => s.unhover)
  const openEditor = useStore((s) => s.openEditor)
  // Nothing to offer while the set is being dragged, while the camera owns the
  // pointer, with the mask tool in hand, in preview, or with something already
  // open over the ceiling.
  // With the paint tool too: a click is a paint stroke then, and a pencil under
  // the pointer would catch it.
  const quiet = useStore((s) =>
    s.dragFrom != null || s.spacePan || s.preview || s.tool === 'obstruct' || s.tool === 'paint' ||
    s.editId != null || s.focusId != null || s.focusAsk != null ||
    // and while a piece has the turn handles on it: the chip sits on the
    // set's middle, where the handles are, and would catch their presses
    s.turnPick != null)
  // and while Shift is held, for a shift-click to select (6.)
  const shift = useShiftHeld()
  useEffect(() => {
    if (shift && useStore.getState().hoverHeld) unhover(item.id, { release: true })
  }, [shift, item.id, unhover])
  // One of SEVERAL selected: the button edits all of them (see openEditor),
  // and its spoken name says so rather than promising this one set.
  const together = useStore((s) =>
    (s.selectedIds.length > 1 && s.selectedIds.includes(item.id) ? s.selectedIds.length : 0))
  // EVERY HOOK ABOVE THIS LINE. A hook after the early return runs on some
  // renders and not others, and React throws the moment the chip goes from
  // quiet to shown — which is what the first version of `together` did.
  if (quiet || shift) return null

  const { name, code } = itemLabel(item)
  const stop = (e) => e.stopPropagation()

  return (
    // The wrapper passes every event through; the button alone takes them.
    <Html position={position} zIndexRange={[9, 1]} style={{ pointerEvents: 'none' }}>
      <div
        data-edit-chip={item.id}
        style={{ transform: 'translate(-50%, -50%)' }}
        className="pointer-events-none select-none"
      >
        <button
          type="button"
          data-edit-pencil={item.id}
          aria-label={together ? `Edit the ${together} selected` : `Edit ${name}${code ? `, ${code}` : ''}`}
          onPointerEnter={() => hover(item.id, { hold: true })}
          onPointerLeave={() => unhover(item.id, { release: true })}
          onPointerDown={stop}
          onPointerMove={stop}
          onPointerUp={stop}
          onDoubleClick={stop}
          onClick={(e) => {
            e.stopPropagation()
            // Where it was clicked: a new anchor is a new opening, so the
            // editor starts at the far right again (EditModal). And the
            // camera comes in on what it edits (5).
            openEditor(item.id, { x: e.clientX, y: e.clientY }, { zoom: true })
          }}
          className={
            'pointer-events-auto flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full pl-2.5 pr-3.5 ' +
            'bg-accent text-on-accent shadow-md transition-colors hover:bg-accent-600 ' +
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1'
          }
        >
          <PencilIcon className="h-3.5 w-3.5 shrink-0" />
          <span data-edit-word aria-hidden="true" className="text-[12px] font-semibold leading-none">Edit</span>
        </button>
      </div>
    </Html>
  )
}
