// A bar over the canvas, top right, beside the view cube, whenever anything is
// selected — the verbs for the selection, where the selection is made.
//
// Asked for first: "when we shift select multiple models, have a group option
// appear on the right top". Grouping was already there — in the editor's group
// panel, two clicks away behind the pencil — and this put the one verb where
// the selection is made.
//
// Then: "when i select some entity in 3d space in our app, i want it to be
// easily duplicable — there is already an option to duplicate but that is
// inside the edit panel". So the bar shows for ONE set too, and Duplicate is
// its main button in every state. Decided with the user: the bar, rather than
// a button on the hover chip (small, hover-only, beside the pencil) or Alt-drag.
//
// Three states:
//   - one set:                     its name · Duplicate · Rotate · Delete
//   - several, not one whole group: "N selected" · Duplicate · Rotate · Group · Delete
//   - a selection that IS a group:  its name · Duplicate · Rotate · Ungroup · Delete
// Rotate in every state: "we should be able to rotate while multiselected
// too". Several turn each on its own centre, decided with the user — see
// rotateSelected.
// Every verb goes through the store's own action — duplicateSelected,
// rotateSelected, groupSelected, ungroup, removeMany — so undo, the
// one-item-one-group rule and the schedule's zones all come with them, and
// each does what its key (D, R, ⌫) does.
//
// Gone while the editor, Isolate or Preview is open: the same rule the keys
// follow, or Delete here would take the set out from under its own editor.
//
// THE FLY'S TURN TIP lives here too: "add a disclaimer saying u can double
// click on individual fly and rotate it", then "the tip is on sidebar, very
// few people could see it, put it somewhere else". Under the bar, over the
// ceiling, whenever a Fly is among the selection — straight after one is
// placed, since what is placed is selected — and gone while a wing has the
// turn handles on it, which is the tip done (TurnPanel shows then).

import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store.js'
import { itemLabel } from '../lib/itemLabel.js'
import { alignSaid } from '../lib/align.js'
import { TurnPanel, TurnIcon } from './PieceTurnFields.jsx'

const pill = 'pointer-events-auto flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface/95 py-1 pl-3 pr-1 text-[11px] text-txt-2 shadow-md'
const button = 'rounded-full px-3 py-1 text-[11px] font-semibold transition-colors'
const primary = `${button} bg-accent text-on-accent hover:bg-accent-600`
const secondary = `${button} border border-line bg-surface text-txt-2 hover:border-accent hover:text-accent`
const ROOM_MS = 3000

function TrashIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5" />
    </svg>
  )
}

export default function SelectionBar() {
  const count = useStore((s) => s.selectedIds.length)
  // A reference out of the store or null — safe in a selector.
  const group = useStore((s) => s.selectedGroup())
  const one = useStore((s) => (s.selectedIds.length === 1 ? s.items.find((i) => i.id === s.selectedIds[0]) ?? null : null))
  const quiet = useStore((s) => s.editId != null || s.focusId != null || s.focusAsk != null || s.preview)
  // a Fly selected, and no wing of it turning yet: the tip — see the top
  const flyTip = useStore((s) => s.turnPick == null
    && s.selectedIds.some((id) => s.items.find((i) => i.id === id)?.type === 'fly'))
  const groupSelected = useStore((s) => s.groupSelected)
  const ungroup = useStore((s) => s.ungroup)
  const duplicateSelected = useStore((s) => s.duplicateSelected)
  const rotateSelected = useStore((s) => s.rotateSelected)
  const removeMany = useStore((s) => s.removeMany)
  // What a delete takes once tile SETS are whole: the selection, and every
  // tile of a set it touches (removeMany). A number, so the selector is stable.
  const setTotal = useStore((s) => {
    const sets = new Set(s.items.filter((i) => s.selectedIds.includes(i.id) && i.tileSet).map((i) => i.tileSet))
    return sets.size ? s.items.filter((i) => s.selectedIds.includes(i.id) || sets.has(i.tileSet)).length : 0
  })
  const alignSelected = useStore((s) => s.alignSelected)
  // "No room for a copy" or "No room to turn", for a moment, when the verb
  // was refused: nothing near the selection fits, or a turned set would hit
  // a neighbour or the wall. Which one, or null.
  const [full, setFull] = useState(null)
  // What Auto align did, or why it did nothing, for a moment under the bar.
  const [said, setSaid] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  // EVERY HOOK ABOVE THIS LINE: the bar comes and goes with the selection.
  if (!count || quiet) return null

  const refused = (what) => {
    setSaid(null)
    setFull(what)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setFull(null), ROOM_MS)
  }
  const duplicate = () => (duplicateSelected().length ? setFull(null) : refused('copy'))
  const turn = () => (rotateSelected() ? setFull(null) : refused('turn'))
  const align = () => {
    setFull(null)
    setSaid(alignSaid(alignSelected('auto')))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setSaid(null), ROOM_MS)
  }
  const label = one ? itemLabel(one) : null
  const rotateButton = (
    <button
      type="button"
      data-rotate
      onClick={turn}
      title={count > 1 ? `Turn each of the ${count} selected on its own centre (R)` : 'Turn it (R)'}
      className={secondary}
    >
      Rotate
    </button>
  )

  return (
    <div
      data-selection-bar={group ? 'group' : one ? 'one' : 'selection'}
      // Left of the view cube, which drei draws 76 px in from the corner.
      className="pointer-events-none absolute right-[140px] top-3 z-[15] flex flex-col items-end gap-1"
    >
      <div className={pill}>
        {group ? (
          <>
            <span className="max-w-[160px] truncate font-semibold text-txt">{group.name}</span>
            <span className="mr-1 tabular-nums text-txt-3">{count} sets</span>
          </>
        ) : one ? (
          <span className="mr-1 max-w-[180px] truncate font-semibold text-txt" title={label.code || undefined}>{label.name}</span>
        ) : (
          <span className="mr-1 tabular-nums">{count} selected</span>
        )}
        <button
          type="button"
          data-duplicate
          onClick={duplicate}
          title={count > 1 ? `Copy the ${count} selected beside them, laid out as they are (D)` : 'Copy this set beside it (D)'}
          className={primary}
        >
          Duplicate
        </button>
        {rotateButton}
        {/* AUTO ALIGN — "when we have selected multiple models and click on
            auto align, they align in a line, like one of the edges would be
            on the same line". With two or more selected, here where the
            selection is: it picks the way they run and the edge that moves
            them least. The six edges by name are in the selection's editor.
            See lib/align.js. */}
        {count > 1 && (
          <button
            type="button"
            data-auto-align
            onClick={align}
            title="Put one edge of every selected set on one line — back, front or middle for a row; left, right or centre for a column — whichever moves them least. Undo puts it back."
            className={secondary}
          >
            Auto align
          </button>
        )}
        {/* a tile group ungroups too; its tiles still go as a set (isTileGroup) */}
        {group ? (
          <button
            type="button"
            data-ungroup
            onClick={() => ungroup(group.id)}
            title="Take the group apart — the sets stay where they are"
            className={secondary}
          >
            Ungroup
          </button>
        ) : one ? null : (
          <button
            type="button"
            data-group
            onClick={() => groupSelected()}
            title="Make these one group: it moves, turns and is deleted as one, and shows as its own section on the schedule"
            className={secondary}
          >
            Group
          </button>
        )}
        <button
          type="button"
          data-delete-selected
          onClick={() => removeMany(useStore.getState().selectedIds)}
          data-delete-set={setTotal > count ? setTotal : undefined}
          aria-label={setTotal > count ? `Delete the whole set of ${setTotal} tiles` : count > 1 ? `Delete the ${count} selected` : 'Delete this set'}
          title={setTotal > count
            ? `Delete the whole set of ${setTotal} tiles (⌫) — tiles placed together are deleted together`
            : count > 1 ? `Delete the ${count} selected (⌫)` : 'Delete (⌫)'}
          className="flex h-6 w-6 items-center justify-center rounded-full text-txt-3 transition-colors hover:bg-danger/10 hover:text-danger"
        >
          <TrashIcon />
        </button>
      </div>
      {said && (
        <span data-align-said className="pointer-events-none rounded-full bg-surface/95 px-2.5 py-0.5 text-[10px] text-txt-2 shadow-sm">
          {said}
        </span>
      )}
      {/* A WHOLE GROUP SELECTED — a placed preset, most often: how to reach
          one of it. "make users be able to edit individual clouds in presets
          too (or move them too)": a second click on one picks it alone (see
          select in the store). */}
      {group && !said && (
        <span data-group-hint className="pointer-events-none rounded-full bg-surface/95 px-2.5 py-0.5 text-[10px] text-txt-2 shadow-sm">
          Click one again to edit or move it on its own
        </span>
      )}
      {flyTip && !said && (
        <span data-fly-turn-hint className="pointer-events-none flex items-center gap-1.5 rounded-full border border-accent/30 bg-surface/95 px-3 py-1 text-[11px] text-txt-2 shadow-sm">
          <span className="text-accent"><TurnIcon /></span>
          <span><b className="font-semibold text-txt">Tip:</b> double-click any single fly to rotate it on its own</span>
        </span>
      )}
      {full === 'copy' && (
        <span data-duplicate-full className="pointer-events-none rounded-full bg-surface/95 px-2.5 py-0.5 text-[10px] text-txt-2 shadow-sm">
          No room for a copy beside {count > 1 ? 'them' : 'it'}
        </span>
      )}
      {/* The turn handles' dialog, while a pebble or wing has them on it —
          see PieceTurnFields' TurnPanel and three/TurnHandles. */}
      <TurnPanel />
      {full === 'turn' && (
        <span data-rotate-full className="pointer-events-none rounded-full bg-surface/95 px-2.5 py-0.5 text-[10px] text-txt-2 shadow-sm">
          No room to turn {count > 1 ? 'them — one would hit a neighbour or the wall' : 'it here'}
        </span>
      )}
    </div>
  )
}
