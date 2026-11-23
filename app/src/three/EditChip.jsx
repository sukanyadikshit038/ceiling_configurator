// The chip that appears over a set on hover: a pencil, the set's name and the
// design code of what it wears — and the way into its editor.
//
// One at a time, because the hover it hangs off is one id in the store rather
// than a flag in every set. It lives over the canvas as DOM (drei's Html), so
// three things have to be true of it that are not true of the model under it:
//
// 1. ONLY THE PENCIL IS A BUTTON. Asked for: "only when you click the pencil
//    icon will it open the edit modal, else not". The name and code are a
//    label, and a label that swallowed clicks would sit over the middle of the
//    model — exactly where somebody clicks to select it or grabs it to drag —
//    and turn that into a dead spot. So the label takes no pointer events at
//    all: a press on it is a press on the model behind it.
//
// 2. THE PENCIL HOLDS THE HOVER, AND KEEPS ITS EVENTS. Moving onto it is
//    leaving the model as far as the canvas knows, and a hover that ended
//    there would take the pencil away from the pointer reaching for it — so
//    entering holds the hover and leaving lets it go after the usual grace. A
//    press on it would otherwise bubble on to the canvas and select, drag or
//    orbit; it stops here.
//
// 3. IT SITS UNDER THE MODALS. zIndexRange below the editor's and the fabric
//    manager's z-20 and their scrim, so nothing open over the ceiling has a
//    chip showing through it.
//
// 4. THE PENCIL IS ON THE MIDDLE OF THE SET, not the middle of the chip. The
//    chip used to be centred on the set, which put the pencil at its left end
//    — up to 100 px off-centre, and off the model altogether on a narrow or
//    distant one. Reaching for it then meant leaving the model, and the hover
//    lapsed on the way: "when I try to bring my mouse over the pencil button
//    the hover div disappears". The middle of a set always projects inside
//    its own outline, so a pencil there is always over the model, and the
//    label runs off to the right of it, still letting clicks through.
//
// Small on purpose: it labels a set on a ceiling of them, and a chip the size
// of a button covers the set it is naming.

import { Html } from '@react-three/drei'
import { useStore } from '../lib/store.js'
import { itemLabel } from '../lib/itemLabel.js'
import { PencilIcon } from '../ui/bits.jsx'

// From the chip's left edge to the middle of its pencil: the 1 px border, the
// 2 px of pl-0.5, and half of the 20 px (h-5 w-5) pencil. The chip is shifted
// back by this much so the pencil's centre, not the chip's, lands on the set.
export const PENCIL_CENTRE_PX = 1 + 2 + 20 / 2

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
  // One of SEVERAL selected: the pencil edits all of them (see openEditor), so
  // the chip says so rather than promising this one set.
  const together = useStore((s) =>
    (s.selectedIds.length > 1 && s.selectedIds.includes(item.id) ? s.selectedIds.length : 0))
  // EVERY HOOK ABOVE THIS LINE. A hook after the early return runs on some
  // renders and not others, and React throws the moment the chip goes from
  // quiet to shown — which is what the first version of `together` did.
  if (quiet) return null

  const { name, code, more } = itemLabel(item)
  const stop = (e) => e.stopPropagation()

  return (
    // The wrapper and the label pass every event through; the pencil alone
    // takes them back.
    <Html position={position} zIndexRange={[9, 1]} style={{ pointerEvents: 'none' }}>
      <div
        data-edit-chip={item.id}
        style={{ transform: `translate(-${PENCIL_CENTRE_PX}px, -50%)` }}
        className={
          'pointer-events-none flex max-w-[200px] select-none items-center gap-1.5 whitespace-nowrap rounded-full ' +
          'border border-line bg-surface/95 py-0.5 pl-0.5 pr-2.5 text-left shadow-md'
        }
      >
        <button
          type="button"
          data-edit-pencil={item.id}
          aria-label={together ? `Edit the ${together} selected` : `Edit ${name}${code ? `, ${code}` : ''}`}
          title={together ? `Edit the ${together} selected` : 'Edit this set'}
          onPointerEnter={() => hover(item.id, { hold: true })}
          onPointerLeave={() => unhover(item.id, { release: true })}
          onPointerDown={stop}
          onPointerMove={stop}
          onPointerUp={stop}
          onDoubleClick={stop}
          onClick={(e) => {
            e.stopPropagation()
            // Where it was clicked, so the editor can open beside the set rather
            // than on top of the thing it is changing.
            openEditor(item.id, { x: e.clientX, y: e.clientY })
          }}
          className={
            'pointer-events-auto flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full ' +
            'bg-accent text-on-accent transition-transform hover:scale-110 hover:bg-accent-600 ' +
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1'
          }
        >
          <PencilIcon className="h-3 w-3" />
        </button>
        <span className="min-w-0 leading-[1.15]">
          <span className="block truncate text-[10px] font-semibold text-txt">{name}</span>
          {(code || together > 0) && (
            <span className="block truncate text-[9px] tabular-nums text-txt-3">
              {code}{code && more > 0 && ` +${more}`}
              {together > 0 && `${code ? ' · ' : ''}${together} selected`}
            </span>
          )}
        </span>
      </div>
    </Html>
  )
}
