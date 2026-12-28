// The editor, as a modal — the only one there is. Opened from the pencil chip
// that appears over a set on hover.
//
// THERE IS NO RIGHT PANEL. Everything it held is here, in two tabs:
//
//   Edit      one set: its name, Focus, Rotate / Duplicate / Delete, and the
//             product's own fields — the same components the left sidebar
//             builds with, so a set is edited with the same questions in the
//             same order it was specified with.
//             SEVERAL selected, when the pencil is on one of them: the group
//             tools — group, rename, ungroup, and the fields applied to all of
//             them at once (GroupPanel).
//   Schedule  the bill of materials for what is being edited — this set, or
//             the several together — not the whole ceiling: "bom should only
//             show the bom of the module in the edit modal".
//
// IT OPENS AT THE FAR RIGHT. Every change here is live on the model, and an
// editor centred over the ceiling would hide the thing it is changing. It
// stood beside the set, on whichever side of the click had more room; then
// "when opening the edit modal, the edit modal will open on the far right by
// default" — so it opens against the workspace's right edge, centred top to
// bottom, wherever the set is. The scrim is light for the same reason — the
// ceiling stays visible.
//
// AND THE SET IS NOT UNDER IT. "That model shouldn't be faded like the rest,
// it should be spotlit": the 3D view dims itself everywhere but on the sets
// being edited (three/Spotlight.jsx), so the scrim here covers only the
// sidebar, and what floats over the view is dimmed by a colour filter that is
// the same tint. See lib/spotlight.js.
//
// AND IT MOVES. Wherever it opens may still be over the part you want to see,
// so its header is a handle: drag it anywhere in the workspace, the way a
// floating panel in Photoshop goes. It stays whole on screen — a dialog dragged
// half out of the window is a close button nobody can reach. Each opening
// starts at the far right again; where the last one was left means nothing for
// a set somewhere else.
//
// THE VIEW BEHIND IT STAYS LIVE. Asked for: "in the edit modal, keep the
// background things interactable too (plus fade)". Everything behind is still
// dimmed (the scrim, the Spotlight, the filter), but only the dialog takes the
// pointer: the camera turns, zooms and pans; a click on another set edits that
// one (select, in the store); a set can be dragged; the sidebar and the
// controls over the view all work.
//
// Closed by Escape (App's key handler, in its place in the stack), by the close
// button, by a plain click on bare ceiling (CeilingGrid — a drag there turns
// the camera and leaves it open), and on its own when its set stops existing —
// a delete, an undo, a preset, a loaded layout.
//
// z-20 like the fabric manager, under the focus chooser and focus view (z-30):
// Focus closes this and opens one of those, so the two are never both up.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore, ISOLATE_OFFERED, tileSetOf } from '../lib/store.js'
import { itemLabel, footprintLabel } from '../lib/itemLabel.js'
import { gridOf } from '../lib/grid.js'
import SetEditor from './SetEditor.jsx'
import TileEditor from './TileEditor.jsx'
import CloudFields from './CloudFields.jsx'
import FlyFields from './FlyFields.jsx'
import PebbleFields from './PebbleFields.jsx'
import { shownType } from '../lib/pebblePresets.js'
import PebblePicker from './PebblePicker.jsx'
import FlyPicker from './FlyPicker.jsx'
import GroupPanel, { describe } from './GroupPanel.jsx'
import Schedule from './Schedule.jsx'
import { Panel, Button, PencilIcon } from './bits.jsx'
import { readScrim, tintMatrix } from '../lib/spotlight.js'

// Wide enough for the editors, which were laid out for a 312 px column.
const WIDTH = 344
const PAD = 16

/**
 * The group a singled-out member belongs to, and the way back out of it.
 *
 * Shown only when ONE item is selected and it is in a group — which happens
 * when you alt-click a member, or open one member's editor from its pencil.
 * The whole group selected goes to GroupPanel instead.
 */
export function GroupTag({ item }) {
  const groups = useStore((s) => s.groups)
  const selectGroup = useStore((s) => s.selectGroup)
  const removeFromGroup = useStore((s) => s.removeFromGroup)
  const group = groups.find((gr) => gr.id === item.groupId)
  if (!group) return null
  // A TILE GROUP is a group like any other now — "we need to be able to
  // ungroup tiles, move them around" — and its tiles are still deleted only
  // with their set (SetTag, below the actions).
  return (
    <div className="rounded-md border border-line bg-fill p-2">
      <div className="text-[11px] text-txt-3">
        One of <button
          type="button"
          onClick={() => selectGroup(group.id)}
          className="font-medium text-accent hover:underline"
        >{group.name}</button>. Dragging it moves this one alone.
      </div>
      <Button
        variant="outline"
        className="mt-1.5 h-7 w-full"
        onClick={() => removeFromGroup([item.id])}
      >
        Take out of {group.name}
      </Button>
    </div>
  )
}

/**
 * Where the dialog goes across the workspace: at the FAR RIGHT, PAD in from
 * the edge, wherever it was opened from — "the edit modal will open on the far
 * right by default". Dragged, it goes anywhere (keepInside); each opening
 * starts here again.
 *
 * Vertically it is centred, not level with the click: opened low it was cut
 * to half the height the editor has, which is most of a tile's fields behind a
 * scrollbar for no reason. As tall as its fields or the workspace, whichever
 * is less.
 */
function placement(box) {
  const maxHeight = Math.max(0, box.height - 2 * PAD)
  return { left: Math.max(PAD, box.width - WIDTH - PAD), maxHeight }
}

/**
 * Where a dragged dialog may be: all of it inside the workspace, PAD clear of
 * every edge. Too tall to move up or down and it simply only moves across.
 */
function keepInside(box, height, left, top) {
  return {
    left: Math.round(Math.min(Math.max(PAD, left), Math.max(PAD, box.width - WIDTH - PAD))),
    top: Math.round(Math.min(Math.max(PAD, top), Math.max(PAD, box.height - height - PAD))),
  }
}

// A press on the header that moves less than this is a click, not a drag — it
// should not pin a dialog that was centred where it was.
const SLOP = 3

// EDIT OR BOM, PLAIN TO SEE — "improve UI so as to users can determine better
// if they are in edit mode or BOM". The two were small grey tabs, the chosen
// one only a shade darker, under a header that named the set either way. Now:
//   - a two-part switch across the editor, the chosen half in the accent with
//     its icon (a pencil, a list);
//   - the header's eyebrow says which: EDITING, or BILL OF MATERIALS — of
//     what is being edited — over the set's name either way;
//   - a line under the switch says what the tab does: changes live on the
//     ceiling, or a read-only count of this set (or of the several).
const TABS = [['edit', 'Edit'], ['schedule', 'Schedule / BOM']]

export default function EditModal() {
  const editId = useStore((s) => s.editId)
  const item = useStore((s) => (s.editId ? s.items.find((i) => i.id === s.editId) ?? null : null))
  const closeEditor = useStore((s) => s.closeEditor)

  // The set went away underneath the editor.
  useEffect(() => {
    if (editId && !item) closeEditor()
  }, [editId, item, closeEditor])

  // Mounted only while open, so every opening starts on Edit rather than on
  // whichever tab the last one was left on.
  return item ? <EditDialog item={item} /> : null
}

function EditDialog({ item }) {
  const editId = item.id
  const anchor = useStore((s) => s.editAnchor)
  const closeEditor = useStore((s) => s.closeEditor)
  const openEditor = useStore((s) => s.openEditor)
  const frameSets = useStore((s) => s.frameSets)
  const rotate = useStore((s) => s.rotate)
  const update = useStore((s) => s.update)
  const duplicate = useStore((s) => s.duplicate)
  const remove = useStore((s) => s.remove)
  // How many tiles go if this one is deleted: its whole SET, grouped or not —
  // "the whole set can be deleted not individual" (isTileGroup in the store).
  // A number, so the selector is stable.
  const setSize = useStore((s) => tileSetOf(s.items, s.items.find((i) => i.id === s.editId)?.tileSet).length)
  const askFocus = useStore((s) => s.askFocus)
  // The room, not grid(): room() is cached and grid() is a fresh object every
  // call, which a selector would take for a change on every store write.
  const room = useStore((s) => s.room())
  // The scrim's tint as a colour matrix, for what floats over the view — the
  // theme's, and Dark is still in reach with the editor open.
  const theme = useStore((s) => s.theme)
  const scrimMatrix = useMemo(() => tintMatrix(readScrim()), [theme]) // eslint-disable-line react-hooks/exhaustive-deps

  // SEVERAL selected and the pencil on one of them: the modal edits all of
  // them. Read off the ids and derived here — a selector that rebuilt the
  // array would re-render on every store write.
  const allItems = useStore((s) => s.items)
  const selectedIds = useStore((s) => s.selectedIds)
  const group = useStore((s) => s.selectedGroup())
  const multi = selectedIds.length > 1 && selectedIds.includes(editId)
  const picked = useMemo(
    () => (multi ? allItems.filter((i) => selectedIds.includes(i.id)) : []),
    [multi, allItems, selectedIds],
  )

  const [tab, setTab] = useState('edit')
  // A turn refused by Rotate, said under the buttons until the next press —
  // "some presets are not rotating": it did nothing, and said nothing.
  const [turnRefused, setTurnRefused] = useState(false)
  useEffect(() => { setTurnRefused(false) }, [editId])
  const overlay = useRef(null)
  const dialog = useRef(null)
  const [pos, setPos] = useState(null)
  // How much of the workspace, from its left, is NOT the 3D view — the
  // sidebar — which is all the scrim itself still covers.
  const [side, setSide] = useState(0)
  // null while it stands where placement() put it; once dragged, the
  // workspace pixels it was dragged to.
  const [moved, setMoved] = useState(null)
  const grab = useRef(null)

  // Pull a dragged dialog back inside, keeping the same object when nothing
  // changed so a no-op does not re-render.
  const refit = () => {
    const box = overlay.current?.getBoundingClientRect()
    const height = dialog.current?.offsetHeight
    if (!box || height == null) return
    setMoved((m) => {
      if (!m) return m
      const next = keepInside(box, height, m.left, m.top)
      return next.left === m.left && next.top === m.top ? m : next
    })
  }

  useLayoutEffect(() => {
    const place = () => {
      const box = overlay.current?.getBoundingClientRect()
      if (box) setPos(placement(box))
      const view = overlay.current?.parentElement?.querySelector(':scope > main')?.getBoundingClientRect()
      if (box && view) setSide(Math.max(0, Math.round(view.left - box.left)))
      refit()
    }
    // A new anchor is a new opening: at the far right again.
    setMoved(null)
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor])

  // It grows — another tab, a field that opens more — and a dialog dragged
  // low would grow out of the bottom of the window. Slide it up instead.
  useEffect(() => {
    const el = dialog.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(refit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  // The header is the handle. Not its close button: that is a click.
  const onGrab = (e) => {
    if (e.button !== 0 || e.target.closest('button')) return
    const r = dialog.current.getBoundingClientRect()
    grab.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, live: false }
    e.currentTarget.setPointerCapture(e.pointerId)
    // No text selection starting in the title while it is dragged.
    e.preventDefault()
  }
  const onDrag = (e) => {
    const g = grab.current
    if (!g || g.id !== e.pointerId) return
    if (!g.live && Math.hypot(e.clientX - g.x, e.clientY - g.y) < SLOP) return
    g.live = true
    const box = overlay.current.getBoundingClientRect()
    setMoved(keepInside(box, dialog.current.offsetHeight, e.clientX - box.left - g.dx, e.clientY - box.top - g.dy))
  }
  const onDrop = (e) => {
    if (grab.current?.id === e.pointerId) grab.current = null
  }

  // The rest of the spotlight: while this is open, what floats over the view
  // takes the scrim's filter (index.css).
  useEffect(() => {
    const root = document.documentElement
    root.dataset.spotlit = ''
    return () => { delete root.dataset.spotlit }
  }, [])

  // Focus into the dialog, so a screen reader lands in it and Tab starts there.
  useEffect(() => {
    dialog.current?.focus({ preventScroll: true })
  }, [editId])

  // ZOOM INTO VIEW, PRESSED FOR YOU when the hover's Edit opened this:
  // "when i click on edit on hovering them, it should automatically zoom into
  // the view". The same request the header's button makes, for the same sets,
  // and only once the dialog stands where it will (`pos`): the camera frames
  // them in the part of the view this leaves free, measured off it.
  const zoomAsked = useStore((s) => s.editZoom)
  useEffect(() => {
    if (!zoomAsked || !pos) return
    useStore.setState({ editZoom: false })
    frameSets(multi ? picked.map((i) => i.id) : [item.id])
  }, [zoomAsked, pos]) // eslint-disable-line react-hooks/exhaustive-deps

  const { name, code, more } = itemLabel(item)
  const isTile = item.type === 'tiles'
  const isCloud = item.type === 'clouds'
  const isFly = item.type === 'fly'
  const isPebble = item.type === 'pebble'
  const overrides = Object.keys(item.params.finOverrides ?? {}).length

  return (
    <div
      ref={overlay}
      // Clear, and NOT in the way: every press goes through it to whatever is
      // behind — the view, the sidebar, the controls over the view. Only the
      // dialog takes the pointer. The dimming is the three pieces below and
      // the view's own.
      data-edit-overlay
      className="pointer-events-none absolute inset-0 z-20"
    >
      {/* The scrim, over the sidebar only — up to where the view starts. */}
      <div
        aria-hidden="true"
        data-edit-scrim
        className="pointer-events-none absolute inset-y-0 left-0 bg-scrim/30"
        style={{ width: side }}
      />
      {/* The same tint as a filter, for what floats over the view — see
          index.css. In sRGB, as the scrim blends. */}
      <svg aria-hidden="true" width="0" height="0" className="pointer-events-none absolute">
        <filter id="edit-scrim" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={scrimMatrix} />
        </filter>
      </svg>
      <div
        ref={dialog}
        role="dialog"
        // Not modal any more: what is behind it can be used while it is open.
        aria-modal="false"
        aria-labelledby="edit-modal-title"
        tabIndex={-1}
        data-edit-modal={item.id}
        className="pointer-events-auto absolute flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl outline-none"
        data-moved={moved ? '' : undefined}
        style={!pos ? { visibility: 'hidden', width: WIDTH }
          : moved ? { left: moved.left, top: moved.top, width: WIDTH, maxHeight: pos.maxHeight }
            : { left: pos.left, top: '50%', transform: 'translateY(-50%)', width: WIDTH, maxHeight: pos.maxHeight }}
      >
        <header
          // the walkthrough review's words for the editor ("Edit the selected set")
          title="Change this set’s finish, dimensions or layout and see updates instantly. Changes that will not fit are blocked; Undo reverses changes. Drag here to move the panel."
          className="flex cursor-grab touch-none select-none items-start gap-3 border-b border-line-soft px-4 py-3 active:cursor-grabbing"
          onPointerDown={onGrab}
          onPointerMove={onDrag}
          onPointerUp={onDrop}
          onPointerCancel={onDrop}
          onLostPointerCapture={onDrop}
        >
          <div className="min-w-0 flex-1">
            <div data-edit-mode={tab} className={`text-[9.5px] font-semibold uppercase tracking-[0.12em] ${tab === 'edit' ? 'text-accent' : 'text-txt-3'}`}>
              {tab === 'edit' ? (multi ? `Editing ${picked.length} together` : 'Editing') : 'Bill of materials'}
            </div>
            <h2 id="edit-modal-title" className="truncate font-display text-[14px] font-semibold text-txt">
              {multi ? group?.name ?? describe(picked) : name}
            </h2>
            {tab === 'schedule' ? (
              <p className="mt-0.5 truncate text-[11px] text-txt-3">Counted for ordering</p>
            ) : multi ? (
              <p className="mt-0.5 truncate text-[11px] text-txt-3">
                {group ? describe(picked) : `${picked.length} selected, not grouped`}
              </p>
            ) : (
              <p className="mt-0.5 truncate text-[11px] text-txt-3">
                {code ?? 'No finish chosen yet'}
                {more > 0 && ` +${more} more`}
                {' · '}
                {isTile ? `${item.params.cols} × ${item.params.rows} tiles` : footprintLabel(item, gridOf(room).pitch)}
                {!isTile && overrides > 0 && ` · ${overrides} fin override${overrides === 1 ? '' : 's'}`}
              </p>
            )}
          </div>
          {/* ZOOM INTO VIEW — asked for as "while we are in the editing modal,
              add a button that says zoom into view, which zooms into the model
              we are editing". What is being edited: this set, or every set of
              the selection or group. The camera comes in from where it looks,
              and frames them beside this editor rather than under it — see
              frameView. In the header, so it is there on either tab. */}
          <button
            type="button"
            data-zoom-to-view
            onClick={() => frameSets(multi ? picked.map((i) => i.id) : [item.id])}
            title={multi ? `Bring the camera in on the ${picked.length} being edited` : 'Bring the camera in on this set'}
            className="-mr-1 flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-txt-2 transition-colors hover:bg-fill-2 hover:text-txt"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor"
              strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.4 10.4 14 14M7 5v4M5 7h4" />
            </svg>
            Zoom into view
          </button>
          {/* DONE, as Isolate's header has it — "make the edit view ui mimic
              to the isolate view ui … like buttons and all wherever
              applicable". It was a ×. Escape still closes it. */}
          <Button variant="solid" className="h-7 shrink-0 px-3" data-edit-done onClick={closeEditor} title="Close (Esc)">
            Done
          </Button>
        </header>

        <div className="border-b border-line-soft px-3 py-2">
          <div role="tablist" aria-label="Editor" className="grid grid-cols-2 gap-1 rounded-lg bg-fill p-1">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`edit-tab-${key}`}
                aria-selected={tab === key}
                aria-controls="edit-tab-panel"
                onClick={() => setTab(key)}
                className={
                  'flex h-8 items-center justify-center gap-1.5 rounded-md text-[12px] font-semibold transition-colors ' +
                  (tab === key ? 'bg-accent text-on-accent shadow-sm' : 'text-txt-3 hover:bg-surface hover:text-txt')
                }
              >
                {key === 'edit' ? <PencilIcon className="h-3.5 w-3.5" /> : <ListIcon />}
                {label}
              </button>
            ))}
          </div>
          <p data-edit-mode-note className="mt-1.5 px-0.5 text-[11px] text-txt-3">
            {tab === 'edit'
              ? (multi ? `Changes apply to all ${picked.length} and show on the ceiling as you make them.` : 'Changes show on the ceiling as you make them.')
              : (multi ? `Read only: these ${picked.length}, counted. Switch to Edit to change them.` : 'Read only: this set, counted. Switch to Edit to change it.')}
          </p>
        </div>

        <div
          id="edit-tab-panel"
          role="tabpanel"
          aria-labelledby={`edit-tab-${tab}`}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {/* AS ISOLATE SHOWS THEM: "make the edit view ui mimic to the isolate
              view ui (if there are some fields present in edit view and not
              isolate view, keep them too, we are just focused on UI here),
              like buttons and all wherever applicable". Every field open, its
              options as buttons, its help under it — Isolate's panel, field
              for field. It had been every choice a dropdown ("if there are
              multiple options to choose, just use dropdown", DropdownChoices)
              in folded sections (Folds); neither is used here now. The
              editor's own fields Isolate lacks — a baffle's type, shape,
              direction and pattern, the actions above — stay. */}
          {/* THE MODULE'S OWN BOM: "bom should only show the bom of the module
              in the edit modal" — what is being edited, not the ceiling. */}
          {tab === 'schedule' ? <Schedule only={multi ? picked : [item]} />
            : multi ? <GroupPanel />
              : <>
          {/* A PEBBLE'S PLAN FIRST, and small — asked for on a screenshot of it
              under the Pebble's fields: "this section needs to be at the top
              of the modal and smaller". Picking a pebble is what this editor
              is most often opened for, so it is the first thing in it; the
              chosen pebble's colours come straight under it. */}
          {isPebble && (
            <Panel dense>
              <div className="pt-3"><PebblePicker item={item} /></div>
            </Panel>
          )}
          {/* And a Fly's plan of its wings, the same — "same like pebble". */}
          {isFly && (
            <Panel dense>
              <div className="pt-3"><FlyPicker item={item} /></div>
            </Panel>
          )}
          <Panel>
            <div className="space-y-3 pt-3">
              {item.groupId && <GroupTag item={item} />}

              {/* A cloud has no part to reach into, but it gets a focus view all
                  the same — for the FINISH. So does a Fly, asked for as "we
                  want isolate option for fly too": its Designer Textile cannot
                  be judged from across the room either. A Pebble still does
                  not: eight pebbles in one flat colour, nothing up close that
                  this editor does not already show.

                  It is ISOLATE, on every product. Asked for first on the
                  cloud ("Rename 'Focus this cloud' to 'Isolate'") and then
                  everywhere: "put isolate in every focus this <product>".

                  HIDDEN FOR NOW (ISOLATE_OFFERED): asked to hide Isolate
                  everywhere. Zoom into view, which Edit now presses for you,
                  brings the camera in instead. */}
              {ISOLATE_OFFERED && !isPebble && (
                <Button
                  variant="highlight"
                  className="h-9 w-full"
                  onClick={() => { closeEditor(); askFocus(item.id) }}
                >
                  Isolate
                </Button>
              )}

              <div className="grid grid-cols-3 gap-1.5" data-tour="edit-actions">
                <Button variant="outline" className="h-8" data-edit-rotate onClick={() => setTurnRefused(!rotate(item.id))}>Rotate</Button>
                {/* The copy is selected once it is made, so the editor goes
                    with it — the same as the panel did. */}
                <Button
                  variant="outline"
                  className="h-8"
                  onClick={() => { const id = duplicate(item.id); if (id) openEditor(id, anchor) }}
                >
                  Duplicate
                </Button>
                {/* one tile of a set is not deleted alone: the button says
                    it takes the set, and does (remove → removeMany) */}
                <Button
                  variant="danger" className="h-8"
                  data-edit-delete
                  data-delete-set={setSize > 1 ? setSize : undefined}
                  title={setSize > 1 ? `Deletes all ${setSize} tiles placed together — tiles are deleted as a set. Undo brings them back.` : undefined}
                  onClick={() => remove(item.id)}
                >
                  {setSize > 1 ? 'Delete set' : 'Delete'}
                </Button>
              </div>
              {turnRefused && (
                <p data-edit-turn-refused className="text-[11px] leading-snug text-red-500">
                  {useStore.getState().turnRefusedText(1)}.
                </p>
              )}
            </div>
          </Panel>

          {/* The same fields the left sidebar builds with, so changing a placed
              set asks the same questions in the same order as specifying a new
              one. Baffles get the editor the focus view uses. Open, as in
              Isolate — they were folded. */}
          {/* a tile: its print and nothing else — "users should only be able
              to edit the print in a ceiling tile, nothing else, in editing
              modal" */}
          {isTile ? <TileEditor item={item} printOnly />
            : isCloud ? (
              <Panel title="Cloud">
                <CloudFields params={item.params} onChange={(patch) => update(item.id, { params: patch })} />
              </Panel>
            )
              : isFly ? (
                <Panel title="Fly">
                  <FlyFields placed params={item.params} onChange={(patch) => update(item.id, { params: patch })} />
                </Panel>
              )
              : isPebble ? (
                // A Fly design (the Flower, the Formations) is the Fly's, though
                // drawn by the Pebble's code — see shownType.
                <Panel title={shownType(item) === 'fly' ? 'Fly' : 'Pebble'}>
                  <PebbleFields placed params={item.params} onChange={(patch) => update(item.id, { params: patch })} />
                </Panel>
              )
                : <SetEditor item={item} />}
              </>}
        </div>
      </div>
    </div>
  )
}

/** The BOM tab's icon: a list. */
function ListIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" aria-hidden="true">
      <path d="M6 4h7.5M6 8h7.5M6 12h7.5" />
      <circle cx="2.75" cy="4" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="2.75" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="2.75" cy="12" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}
