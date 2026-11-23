import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useStore, canRedo } from '../lib/store.js'
import { Button, PencilIcon, UndoIcon } from './bits.jsx'
import { toMm } from '../lib/units.js'
import { downloadSheet } from '../lib/sheet.js'
import { downloadDxf } from '../lib/dxf.js'
import { downloadSketchup } from '../lib/sketchup.js'
import { MEASURE_RANGE_M, measuresOn } from '../lib/measure.js'
import { auth, logOut, subscribe as subscribeAuth, authVersion } from '../lib/auth.js'
import { encodeConfig, linkFor, URL_BUDGET, readLink, decodeConfig } from '../lib/share.js'
import { defaultName, draftPicture, draftsState, loadDrafts, saveDraft } from '../lib/drafts.js'

// The wall configurator is a separate bundle, so this is a normal link
// (full page load), not a route change — BRIEF §3.4.
const WALL_APP_URL = 'https://configurator.univicoustic.com'

// Hidden, not deleted — the same bargain LeftPanel makes with SHOW_ROOM and
// friends. Both are one word from coming back, and both take something with
// them, which is worth knowing before anyone flips them:
//
//   SHOW_FABRICS  the Fabrics button is the ONLY way into FabricManager. With
//                 it off, that whole screen is unreachable; the component still
//                 builds and App still mounts it behind `fabricsOpen`.
//
//   SHOW_LOAD     used to be the only way to read a saved layout back in, and
//                 with it off the app could write a file it could not open.
//                 Copy link closes that: a configuration now travels in a URL
//                 and comes back through the same fromJSON.
//
//   SHOW_EXPORT   Export JSON — asked for as "remove the export json button".
//                 It wrote a .json that nothing in the bar read back (Load is
//                 off too), so with both off a ceiling leaves the app as a
//                 link: Copy link, which reopens it. The download handler is
//                 still here; flipping the word brings the button back.
const SHOW_FABRICS = false
const SHOW_LOAD = false
const SHOW_EXPORT = false

/**
 * WHO YOU ARE, IN ONE BUTTON.
 *
 * It was the address spelled out with a role badge and a Sign out beside it,
 * which read well and cost about 260px of a bar that had already started
 * scrolling sideways — measured at 1500px wide, with the header's own
 * `overflow-x-auto` showing a scrollbar under a ceiling. Everything else up
 * there is a verb you press while working; this is the one thing you look at
 * once a session, so it is the one thing that folds away.
 *
 * The email is still reachable without a click, in the button's title, and
 * still shown in full when the menu is open — an initial alone is not an
 * identity, and "am I signed in as the right person" is the whole reason
 * anybody looks.
 *
 * ADMIN IS STILL VISIBLE AT A GLANCE, as the ring and tint on the button
 * rather than a word beside it. Something is gated on it now (saved layouts),
 * so which account you are on decides what the left panel offers, and finding
 * that out should not need a click.
 *
 * PORTALLED, for the reason Select documents at length: the header is
 * `overflow-x-auto`, which makes it a scroll container on BOTH axes, so a menu
 * positioned inside it would be clipped the moment it hung below the bar.
 * Measured before it was portalled: cut off at the header's bottom edge.
 *
 * DRAFTS LIVE HERE TOO — asked for as "the drafts button will be under the
 * same container when you click your profile": Drafts opens the drafts
 * screen. Save draft was here as well, and then asked for in the bar — "save
 * draft button to be in top bar" — so it is SaveDraft now, beside Copy link.
 *
 * AND ON THE PRODUCT SCREEN, top right as here — "landing page should have the
 * user icon on the top right too, so that they can access their drafts from
 * there" — and on the drafts screen, which is the same screen. Those cover the
 * whole window at z-60, so the menu is portalled ABOVE them, at z-70.
 */
export function Account({ me }) {
  const [open, setOpen] = useState(false)
  const [box, setBox] = useState(null)
  const btn = useRef(null)
  const menu = useRef(null)

  const admin = me.role === 'admin'
  const initial = (me.email.trim()[0] ?? '?').toUpperCase()

  const place = () => {
    const b = btn.current?.getBoundingClientRect()
    if (!b) return
    // Hung off the BAR, not off the button. The button is 32px inside a 56px
    // header, so its own bottom is six pixels above the bar's and the menu
    // would start inside it — overlapping the border it should be hanging
    // from. Nothing is clipped either way, because it is portalled.
    const bar = btn.current.closest('header')?.getBoundingClientRect()
    // Right-aligned to the button, because it is the last thing in the bar and
    // a left-aligned menu would hang off the window.
    setBox({ right: Math.max(8, window.innerWidth - b.right), top: (bar?.bottom ?? b.bottom) + 6 })
  }

  useLayoutEffect(() => { if (open) place() }, [open])

  useEffect(() => {
    if (!open) return undefined
    const follow = () => place()
    const away = (e) => {
      if (btn.current?.contains(e.target) || menu.current?.contains(e.target)) return
      setOpen(false)
    }
    // Spent here: on the drafts screen, Escape with the menu open shuts the
    // menu, not the screen as well (DraftsScreen skips a handled key).
    const key = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
      btn.current?.focus()
    }
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, true)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, true)
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div className="relative ml-1 shrink-0">
      <button
        ref={btn}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Signed in as ${me.email}${admin ? ', administrator' : ''}`}
        title={`${me.email}${admin ? ' · admin' : ''}`}
        className={`flex h-8 w-8 items-center justify-center rounded-full border text-[12px]
                    font-semibold transition-colors
                    ${admin
                      ? 'border-accent/50 bg-accent/15 text-accent hover:bg-accent/25'
                      : 'border-line bg-fill text-txt-2 hover:border-accent/60 hover:text-txt'}
                    ${open ? 'border-accent' : ''}`}
      >
        {initial}
      </button>

      {open && box && createPortal(
        <div
          ref={menu}
          role="menu"
          style={{ position: 'fixed', top: box.top, right: box.right }}
          data-account-menu
          className="z-[70] w-60 rounded-lg border border-line bg-surface-2 p-1.5
                     shadow-[0_12px_28px_-8px_rgba(0,0,0,0.75)]"
        >
          <div className="px-2 pt-1">
            <div className="truncate text-[12px] text-txt" title={me.email}>{me.email}</div>
            <div className="pt-0.5 text-[11px] text-txt-3">
              {admin ? 'Administrator' : 'Standard user'}
            </div>
          </div>
          <div className="my-1.5 border-t border-line-soft" />
          <button
            type="button"
            role="menuitem"
            data-menu-drafts
            onClick={() => { setOpen(false); useStore.getState().openDrafts() }}
            title="Your saved drafts"
            className={menuItem}
          >
            Drafts
          </button>
          <div className="my-1.5 border-t border-line-soft" />
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); logOut() }}
            className="w-full rounded-md px-2 py-1.5 text-left text-[12px] text-txt-2
                       transition-colors hover:bg-fill hover:text-accent"
          >
            Sign out
          </button>
        </div>,
        document.body,
      )}
    </div>
  )
}

const menuItem = `w-full rounded-md px-2 py-1.5 text-left text-[12px] text-txt-2 transition-colors
  hover:bg-fill hover:text-accent disabled:cursor-not-allowed disabled:opacity-40
  disabled:hover:bg-transparent disabled:hover:text-txt-2`

/**
 * SAVE DRAFT, IN THE BAR — asked for as "save draft button to be in top
 * bar". It was in the account menu; it is a thing done while working, like
 * Copy link beside it, so it stands with them.
 *
 * A press opens a small box under it to name the draft — offered a name from
 * what is on the ceiling, "(2)" when that is taken — and Save sends it to the
 * account (lib/drafts.js) with its picture from below. The bar says when it
 * has gone; a failure stays in the box, with the name, to try again.
 *
 * Off with nothing on the ceiling. Portalled for the reason Account is: the
 * header scrolls, and a box inside it would be clipped at its bottom edge.
 */
function SaveDraft() {
  const empty = useStore((s) => s.items.length === 0)
  // The form while it is open: { name, typed, busy, error }.
  const [form, setForm] = useState(null)
  const [box, setBox] = useState(null)
  const btn = useRef(null)
  const panel = useRef(null)
  const open = form != null

  const place = () => {
    const b = btn.current?.getBoundingClientRect()
    if (!b) return
    const bar = btn.current.closest('header')?.getBoundingClientRect()
    // Right-aligned to the button, as Download's menu is.
    setBox({ right: Math.max(8, window.innerWidth - b.right), top: (bar?.bottom ?? b.bottom) + 6 })
  }
  useLayoutEffect(() => { if (open) place() }, [open])

  // A press elsewhere or Escape drops a half-typed name — but not a save
  // under way, which finishes and says so in the bar.
  useEffect(() => {
    if (!open) return undefined
    const close = () => setForm((f) => (f?.busy ? f : null))
    const away = (e) => {
      if (btn.current?.contains(e.target) || panel.current?.contains(e.target)) return
      close()
    }
    const key = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      close()
      btn.current?.focus()
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', place)
    }
  }, [open])

  const start = async () => {
    setForm({ name: defaultName(useStore.getState().toJSON()), typed: false, busy: false, error: null })
    // The names already taken, so a second "Clouds, 27 Oct" is offered as (2).
    if (draftsState().status === 'idle') {
      await loadDrafts()
      setForm((f) => (f && !f.typed && !f.busy ? { ...f, name: defaultName(useStore.getState().toJSON()) } : f))
    }
  }

  const commit = async () => {
    if (!form || form.busy || !form.name.trim()) return
    const s = useStore.getState()
    const doc = s.toJSON()
    if (!doc.items.length) return
    const name = form.name
    setForm({ ...form, busy: true, error: null })
    const thumb = await draftPicture(s.items, s.room())
    const out = await saveDraft(name, { doc, brush: s.brush, background: s.background }, thumb)
    if (!out.ok) {
      setForm((f) => ({ ...(f ?? { name, typed: true }), busy: false, error: out.error }))
      return
    }
    setForm(null)
    useStore.getState().sayInBar(`Saved “${out.draft.name}” to your drafts`)
  }

  return (
    <div className="relative shrink-0">
      <Button
        ref={btn}
        variant="outline"
        className="h-8 px-3"
        data-save-draft
        disabled={empty || form?.busy}
        onClick={() => (open ? setForm(form.busy ? form : null) : start())}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={empty ? 'Nothing on the ceiling to save yet' : 'Save this ceiling to your drafts'}
      >
        {form?.busy ? 'Saving…' : 'Save draft'}
      </Button>
      {open && box && createPortal(
        <form
          ref={panel}
          role="dialog"
          aria-label="Save this ceiling as a draft"
          data-draft-form
          onSubmit={(e) => { e.preventDefault(); commit() }}
          style={{ position: 'fixed', top: box.top, right: box.right }}
          className="z-50 w-64 rounded-lg border border-line bg-surface-2 p-2.5 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.45)]"
        >
          <label htmlFor="draft-name" className="block text-[11px] text-txt-3">Save this ceiling as a draft</label>
          <input
            id="draft-name"
            data-draft-name
            autoFocus
            onFocus={(e) => e.target.select()}
            value={form.name}
            maxLength={80}
            disabled={form.busy}
            onChange={(e) => setForm({ ...form, name: e.target.value, typed: true, error: null })}
            className="mt-1 h-7 w-full rounded-md border border-line bg-surface px-2 text-[12px] text-txt outline-none focus:border-accent/60 disabled:opacity-60"
          />
          {form.error && <div role="alert" data-draft-error className="pt-1 text-[11px] text-danger">{form.error}</div>}
          <div className="flex justify-end gap-1.5 pt-2">
            <button
              type="button"
              onClick={() => setForm(null)}
              disabled={form.busy}
              className="h-7 rounded-md border border-line px-2.5 text-[12px] text-txt-2 transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-draft-save
              disabled={form.busy || !form.name.trim()}
              className="h-7 rounded-md border border-accent bg-accent px-3 text-[12px] font-medium text-on-accent transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {form.busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>,
        document.body,
      )}
    </div>
  )
}


/**
 * DOWNLOAD: the ceiling from below, to scale, with its bill of materials beside
 * it, as one image to send — see lib/sheet.js. PNG for sharp text, JPEG for a
 * smaller file; the choice was asked for.
 *
 * And the plan as a DXF for AutoCAD — see lib/dxf.js. Asked for as "a dxf
 * export button for autocad"; in this menu because it is the same thing, the
 * ceiling's plan, in the form a drafter can work on.
 *
 * And the ceiling in 3D for SketchUp — see lib/sketchup.js. Asked for as "add
 * export option to .skp too"; a .skp needs SketchUp's own SDK, so it is a
 * COLLADA .dae, zipped with its textures, which SketchUp imports as it is.
 *
 * Portalled for the reason Account is: the header scrolls, and a menu inside
 * it would be clipped at its bottom edge.
 */
function Download({ disabled, onDone }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [box, setBox] = useState(null)
  const btn = useRef(null)
  const menu = useRef(null)

  const place = () => {
    const b = btn.current?.getBoundingClientRect()
    if (!b) return
    const bar = btn.current.closest('header')?.getBoundingClientRect()
    setBox({ right: Math.max(8, window.innerWidth - b.right), top: (bar?.bottom ?? b.bottom) + 6 })
  }
  useLayoutEffect(() => { if (open) place() }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => {
      if (btn.current?.contains(e.target) || menu.current?.contains(e.target)) return
      setOpen(false)
    }
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', place)
    }
  }, [open])

  const go = async (format) => {
    setOpen(false)
    setBusy(true)
    try {
      if (format === 'skp') {
        const { name, left } = await downloadSketchup()
        // A set whose model had not loaded is not in the file — said, as the
        // DXF says what it drew as a box.
        onDone(left
          ? `Downloaded ${name} — ${left} set${left === 1 ? '' : 's'} left out, still loading`
          : `Downloaded ${name}`)
        setBusy(false)
        return
      }
      if (format === 'dxf') {
        const { name, boxed } = await downloadDxf()
        // A set whose model had not loaded went in as its footprint — said, so
        // nobody finds a box in AutoCAD where a cloud should be and wonders why.
        onDone(boxed
          ? `Downloaded ${name} — ${boxed} set${boxed === 1 ? '' : 's'} drawn as a box, still loading`
          : `Downloaded ${name}`)
        setBusy(false)
        return
      }
      // The wordmark on the sheet is the light-theme one whatever the app is
      // in: the sheet is white, like the paper it stands in for.
      const name = await downloadSheet(format, { logoSrc: `${import.meta.env.BASE_URL}brand/wordmark.png` })
      onDone(`Downloaded ${name}`)
    } catch (err) {
      onDone(`Could not make the ${format === 'dxf' ? 'DXF' : format === 'skp' ? 'SketchUp model' : 'image'}: ${err.message}`)
    }
    setBusy(false)
  }

  const item = 'flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors hover:bg-fill'
  return (
    <div className="relative shrink-0">
      <Button
        ref={btn}
        variant="solid"
        className="h-8 px-3"
        disabled={disabled || busy}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="The ceiling's plan, to scale — as an image with its bill of materials, a DXF for AutoCAD, or a 3D model for SketchUp"
        data-download
      >
        {busy ? 'Preparing…' : 'Download'}
        {!busy && <span aria-hidden="true" className="text-[10px] opacity-80">▾</span>}
      </Button>
      {open && box && createPortal(
        <div
          ref={menu}
          role="menu"
          data-download-menu
          style={{ position: 'fixed', top: box.top, right: box.right }}
          className={`z-50 w-64 rounded-lg border border-line bg-surface-2 p-1.5 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.45)]`}
        >
          <div className="px-2 pb-1 pt-0.5 text-[11px] text-txt-3">Plan from below, with the bill of materials</div>
          <button type="button" role="menuitem" data-format="png" className={item} onClick={() => go('png')}>
            <span className="text-[12px] font-medium text-txt">PNG image</span>
            <span className="text-[11px] text-txt-3">Sharpest text, larger file</span>
          </button>
          <button type="button" role="menuitem" data-format="jpeg" className={item} onClick={() => go('jpeg')}>
            <span className="text-[12px] font-medium text-txt">JPEG image</span>
            <span className="text-[11px] text-txt-3">Smaller — for WhatsApp and email</span>
          </button>
          <div className="mx-2 my-1 h-px bg-line" aria-hidden="true" />
          <div className="px-2 pb-1 pt-0.5 text-[11px] text-txt-3">For CAD</div>
          <button type="button" role="menuitem" data-format="dxf" className={item} onClick={() => go('dxf')}>
            <span className="text-[12px] font-medium text-txt">DXF for AutoCAD</span>
            <span className="text-[11px] text-txt-3">2D plan, to scale, in millimetres</span>
          </button>
          <button type="button" role="menuitem" data-format="skp" className={item} onClick={() => go('skp')}>
            <span className="text-[12px] font-medium text-txt">SketchUp (.dae)</span>
            <span className="text-[11px] text-txt-3">3D model, in millimetres, with textures</span>
          </button>
        </div>,
        document.body,
      )}
    </div>
  )
}

// TEMPORARY — the floor colour picker beside Walls. See the note where it is drawn.
const SHOW_FLOOR_PICKER = true
// TEMPORARY — the wall colour picker beside it.
const SHOW_WALL_PICKER = true

/**
 * WALLS, WITH THE ROOM'S SETTINGS BEHIND A PENCIL.
 *
 * Outline, the floor's colour and the walls' colour used to stand in the bar
 * beside Walls whenever the walls were on — three more controls in a bar that
 * already scrolls sideways, for settings changed once and then left. Asked
 * for: "make a pencil icon on the wall button when its toggled ON, and
 * clicking on that pencil will open something where we will have all these
 * options".
 *
 * So Walls is one control in two parts while it is on: the label still
 * toggles the room, and the pencil on its end opens a small panel under it.
 * Two buttons side by side rather than a pencil inside the label, because a
 * button inside a button is not HTML a browser or a screen reader will agree
 * on. Off, there is no room to set anything on, so there is no pencil — and
 * turning the walls off closes the panel with it.
 *
 * A dialog rather than a menu: it holds a toggle and colour inputs, not a list
 * of commands. Portalled for the reason Account is — the header scrolls, and
 * anything hanging inside it is clipped at its bottom edge. Escape closes it
 * and is spent there, so it does not go on to clear the selection as well.
 */
function Walls() {
  const showWalls = useStore((s) => s.showWalls)
  const roomOutline = useStore((s) => s.roomOutline)
  const floorColour = useStore((s) => s.floorColour)
  const setFloorColour = useStore((s) => s.setFloorColour)
  const wallColour = useStore((s) => s.wallColour)
  const setWallColour = useStore((s) => s.setWallColour)
  const toggle = useStore((s) => s.toggle)

  const [open, setOpen] = useState(false)
  const [box, setBox] = useState(null)
  const group = useRef(null)
  const pen = useRef(null)
  const panel = useRef(null)

  // No walls, no pencil — and nothing left open that it opened.
  useEffect(() => { if (!showWalls) setOpen(false) }, [showWalls])

  const place = () => {
    const g = group.current?.getBoundingClientRect()
    if (!g) return
    const bar = group.current.closest('header')?.getBoundingClientRect()
    // Under Walls, left-aligned to it; pulled in from the right edge on a
    // narrow window rather than hanging off it.
    const width = panel.current?.offsetWidth ?? 256
    setBox({ left: Math.max(8, Math.min(g.left, window.innerWidth - width - 8)), top: (bar?.bottom ?? g.bottom) + 6 })
  }
  useLayoutEffect(() => { if (open) place() }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => {
      if (pen.current?.contains(e.target) || panel.current?.contains(e.target)) return
      setOpen(false)
    }
    const key = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
      pen.current?.focus()
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  return (
    <div ref={group} className="flex shrink-0 items-center">
      {/* The room around the ceiling, cut away: the floor, and the walls
          that face you. Off to start, so the app still opens on the ceiling
          alone. See three/CutawayRoom.jsx. */}
      <Button
        active={showWalls}
        onClick={() => toggle('showWalls')}
        className={`h-7 px-2.5 ${showWalls ? 'rounded-r-none' : ''}`}
        aria-pressed={showWalls}
        data-walls-toggle
        title="Show the floor and the walls around the ceiling. The walls facing you stand; the ones between you and the ceiling fade to a ghost."
      >
        <span aria-hidden="true">◧</span>
        Walls
      </Button>
      {showWalls && (
        <Button
          ref={pen}
          active
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label="Room settings — outline, floor and wall colours"
          title="Room settings — outline, floor and wall colours"
          data-walls-edit
          className="h-7 rounded-l-none px-2 shadow-[inset_1px_0_0_rgba(255,255,255,0.35)]"
        >
          <PencilIcon className="h-3 w-3" />
        </Button>
      )}

      {showWalls && open && createPortal(
        <div
          ref={panel}
          role="dialog"
          aria-label="Room settings"
          data-walls-panel
          style={box ? { position: 'fixed', top: box.top, left: box.left } : { position: 'fixed', visibility: 'hidden' }}
          className="z-50 w-64 space-y-1.5 rounded-lg border border-line bg-surface-2 p-2
                     shadow-[0_12px_28px_-8px_rgba(0,0,0,0.45)]"
        >
          <div className="px-0.5 pb-0.5 text-[11px] text-txt-3">Room</div>

          {/* The room's edges — asked for as "a button to toggle outline in
              the room walls/floor". */}
          <Button
            active={roomOutline}
            onClick={() => toggle('roomOutline')}
            className="h-7 w-full !justify-start px-2.5"
            aria-pressed={roomOutline}
            data-outline-toggle
            title="Outline the floor and the standing walls"
          >
            <span aria-hidden="true">▢</span>
            Outline
          </Button>

          {/* TEMPORARY: a free colour picker for the floor, so the client can
              try colours and name the one to keep — asked for as "have me pick
              myself through a temporary picker". Dashed so it reads as a
              stand-in. Once a colour is chosen it becomes DEFAULT_FLOOR_COLOUR
              and this goes: set SHOW_FLOOR_PICKER to false. */}
          {SHOW_FLOOR_PICKER && (
            <label
              data-floor-picker
              title="Floor colour — temporary, while one is chosen"
              className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-dashed border-line px-2.5 text-[12px] text-txt-2"
            >
              <span className="flex-1">Floor</span>
              <span className="font-mono text-[11px] tabular-nums text-txt-3">{floorColour}</span>
              <input
                type="color"
                aria-label="Floor colour (temporary)"
                value={floorColour}
                onChange={(e) => setFloorColour(e.target.value)}
                className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
          )}

          {/* TEMPORARY, the same way: the walls' colour, asked for as "give
              me a picker for wall colors too". Once chosen it becomes
              DEFAULT_WALL_COLOUR and this goes: SHOW_WALL_PICKER to false. */}
          {SHOW_WALL_PICKER && (
            <label
              data-wall-picker
              title="Wall colour — temporary, while one is chosen"
              className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-dashed border-line px-2.5 text-[12px] text-txt-2"
            >
              <span className="flex-1">Wall</span>
              <span className="font-mono text-[11px] tabular-nums text-txt-3">{wallColour}</span>
              <input
                type="color"
                aria-label="Wall colour (temporary)"
                value={wallColour}
                onChange={(e) => setWallColour(e.target.value)}
                className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}

export default function TopBar({ spin, setSpin, onOpenFabrics, startup = null }) {
  const items = useStore((s) => s.items)
  const toJSON = useStore((s) => s.toJSON)
  const fromJSON = useStore((s) => s.fromJSON)
  const openDoc = useStore((s) => s.openDoc)
  const clear = useStore((s) => s.clear)
  const cleanUp = useStore((s) => s.cleanUp)
  const theme = useStore((s) => s.theme)
  const toggleTheme = useStore((s) => s.toggleTheme)
  const undo = useStore((s) => s.undo)
  const canUndo = useStore((s) => s.undoStack.length > 0)
  const redo = useStore((s) => s.redo)
  const redoable = useStore(canRedo)
  const preview = useStore((s) => s.preview)
  const setPreview = useStore((s) => s.setPreview)
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const me = auth().user
  const showMeasures = useStore((s) => s.showMeasures)
  const toggle = useStore((s) => s.toggle)
  const measureOffered = useStore((s) => measuresOn(s.brush.type))

  // Clearing is destructive and easy to hit by accident, so the button becomes
  // its own confirmation rather than firing straight away.
  const [confirmClear, setConfirmClear] = useState(false)
  // Seeded with whatever happened to a configuration in the address bar, so
  // "opened a shared layout" and "that link is damaged" both land in the same
  // place as every other message rather than needing somewhere of their own.
  const [msg, setMsg] = useState(startup)
  const fileRef = useRef()

  // Longer than the six seconds a message you asked for gets: this one is
  // waiting for somebody who has just arrived and is still looking at the
  // ceiling.
  useEffect(() => {
    if (!startup) return undefined
    const t = setTimeout(() => setMsg((m) => (m === startup ? null : m)), 10000)
    return () => clearTimeout(t)
  }, [startup])

  // A line from outside the bar — a draft saved, or opened from the drafts
  // screen — in the same place as every other.
  const barNote = useStore((s) => s.barNote)
  useEffect(() => {
    if (!barNote) return undefined
    setMsg(barNote.text)
    const t = setTimeout(() => setMsg((m) => (m === barNote.text ? null : m)), 8000)
    return () => clearTimeout(t)
  }, [barNote])

  const download = () => {
    const doc = toJSON()
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${doc.sceneId.replace(/^sc:/, '')}-ceiling.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  /**
   * A LINK PASTED INTO A TAB THAT IS ALREADY OPEN.
   *
   * Changing only the fragment is a SAME-DOCUMENT navigation: the browser swaps
   * the hash and does not reload, so boot never runs and the link is ignored
   * without a word. Opening one in a new tab worked; pasting it into this one
   * did nothing at all.
   *
   * `history.replaceState` — what Copy link uses — does NOT fire hashchange, so
   * the app cannot set this off by writing its own link.
   *
   * The undo step that openDoc pushes is KEPT here, unlike at boot: there is a
   * ceiling to go back to, so Ctrl+Z is a real answer and the question says so.
   */
  useEffect(() => {
    const onHash = async () => {
      const encoded = readLink()
      // The hash cleared, or changed to something that is not a
      // configuration. Nothing to do and nothing to say.
      if (!encoded) return
      const say = (m) => { setMsg(m); setTimeout(() => setMsg(null), 8000) }
      let doc
      try {
        doc = await decodeConfig(encoded, useStore.getState().roomId)
      } catch (err) {
        say(`Could not open that link: ${err.message}`)
        return
      }
      // Only asked when there is something to lose. A dialog about an empty
      // ceiling has one sensible answer and is just a click in the way.
      const mine = useStore.getState().items.length
      if (mine && !window.confirm(
        `Open the shared layout? It replaces the ${mine} set(s) on this ceiling. `
        + 'Ctrl+Z puts them back.'
      )) {
        say('Kept your ceiling — reload to open the link instead')
        return
      }
      const { loaded, dropped } = openDoc(doc)
      say(dropped
        ? `Opened a shared layout: ${loaded} set(s); ${dropped} did not fit this ceiling`
        : `Opened a shared layout: ${loaded} set(s)`)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [openDoc])

  /**
   * The current ceiling, as a link.
   *
   * Into the address bar with replaceState rather than pushState: copying a
   * link is not navigation, and leaving a history entry behind would mean Back
   * appeared to undo it.
   *
   * The clipboard can refuse — it needs a secure context and, in some browsers,
   * a permission — so the URL goes into the address bar FIRST. Then even a
   * refusal leaves the link somewhere the user can get at it, and the message
   * says which of the two happened instead of claiming a copy that did not
   * take place.
   */
  const copyLink = async () => {
    try {
      const url = linkFor(await encodeConfig(toJSON()))
      history.replaceState(null, '', url)
      let copied = true
      try { await navigator.clipboard.writeText(url) } catch { copied = false }
      setMsg([
        copied ? 'Link copied' : 'Link is in the address bar — copying was blocked',
        `${items.length} set(s), ${url.length} characters`,
        // Said rather than left to be discovered by a link that arrives cut in
        // half. It is not a browser limit; it is what survives being pasted
        // into a chat window or an email.
        url.length > URL_BUDGET ? 'long enough that some apps may truncate it' : '',
      ].filter(Boolean).join(' · '))
    } catch (err) {
      setMsg(`Could not make a link: ${err.message}`)
    }
    setTimeout(() => setMsg(null), 8000)
  }

  const onFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const { loaded, dropped } = fromJSON(JSON.parse(await f.text()))
      setMsg(dropped
        ? `Loaded ${loaded} set(s); ${dropped} did not fit this ceiling`
        : `Loaded ${loaded} set(s)`)
    } catch (err) {
      setMsg(`Could not load: ${err.message}`)
    }
    setTimeout(() => setMsg(null), 6000)
  }

  return (
    /* The bar scrolls rather than reflows. Every child is shrink-0, so a narrow
       window pushes the tail out of view instead of wrapping each label onto
       two lines — which is what a shrinking flex row does by default, and what
       made this bar look broken at ~1000 px. */
    <header className="flex h-14 shrink-0 items-center gap-3 overflow-x-auto border-b border-line-soft bg-bg px-4">
      <div className="flex shrink-0 items-center gap-2.5">
        {/* THE LOGO OPENS THE PRODUCT SCREEN again — decided with the user as
            the way back to it. Picking a card there switches the product and
            leaves the ceiling as it is. */}
        <button
          type="button"
          data-logo-home
          onClick={() => useStore.getState().openLanding('logo')}
          title="Choose a product"
          aria-label="UniVicoustic Ceiling Configurator — choose a product"
          className="flex shrink-0 flex-col justify-center gap-[3px] rounded-md text-left outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
        {/* The real wordmark, not a gradient square and a typeset name.
            TWO ASSETS, not one with a filter. The logo is two colours — a near
            black and the brand orange #ef4935 — and the black disappears on the
            dark theme. `invert(1) hue-rotate(180deg)` lifts it, but it also
            drags the orange to #ff725e, which is a brand colour being altered
            to solve a legibility problem. So public/brand/ carries a reversed
            variant where only the dark ink is lifted and the orange is left
            bit-for-bit. Both are derived from the supplied files, which are
            untouched.

            The strapline is deliberately not here: the supplied lockup sets it
            at about a third the wordmark's height, which at a 56 px bar is
            around 8 px and unreadable. A logo too small to read is worse than
            one that stops at the wordmark. */}
        <img
          src={`${import.meta.env.BASE_URL}brand/wordmark${theme === 'dark' ? '-reversed' : ''}.png`}
          alt="UniVicoustic"
          className="h-[16px] w-auto shrink-0 select-none"
          draggable={false}
        />
        {/* The product name UNDER the wordmark, the way the wall app labels
            itself. It used to sit beside the logo behind `2xl:inline`, so below
            about 1536 px — most windows, and the screenshot this came from —
            the header said only "UNIV/COUSTIC" and never which of the two
            configurators you were in. Stacked it is always on, and costs no
            width: at 16 px the wordmark is ~171 px, and the descriptor sets to
            about 146. */}
        <span className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.15em] text-txt-3">
          Ceiling Configurator
        </span>
        </button>
      </div>

      <nav className="flex shrink-0 items-center gap-1.5">
        {/* The four view buttons that were here are the view cube now, in the
            corner of the 3D view — see ViewCube in three/Scene.jsx. */}
        <Button
          active={spin}
          onClick={() => setSpin(!spin)}
          className="h-7 px-2.5"
          aria-pressed={spin}
          title="Orbit the camera horizontally around the room, keeping the current height and distance. Picking a view or dragging a set pauses it."
        >
          <span aria-hidden="true" className={spin ? 'animate-spin [animation-duration:3s]' : ''}>↻</span>
          Spin
        </Button>

        {/* Dimensions are ON to start with, so this button is a way to get
            them OUT OF THE WAY rather than a feature to discover. It sits
            before Preview because Preview already implies it: a client-facing
            view has no dimensions in it whatever this says, and the disabled
            state says so rather than leaving a live-looking button that does
            nothing. */}
        {/* For every product now ("we have to put distance thing between
            models for every product type not just baffles") — see
            MEASURE_PRODUCTS, which still leaves out a product Measure has
            not been taught the size of. */}
        {measureOffered && (
          <Button
            active={showMeasures && !preview}
            disabled={preview}
            onClick={() => toggle('showMeasures')}
            className="h-7 px-2.5"
            aria-pressed={showMeasures && !preview}
            data-measure
            title={preview
              ? 'Preview hides dimensions — turn Preview off to measure.'
              : `Show the clear distance from the selected set to its neighbours within ${toMm(MEASURE_RANGE_M)} mm. Select a set to see them.`}
          >
            <span aria-hidden="true">↔</span>
            Measure
          </Button>
        )}

        <Button
          active={preview}
          onClick={() => setPreview(!preview)}
          className="h-7 px-2.5"
          aria-pressed={preview}
          title="Stop placed sets taking clicks, so dragging one orbits the camera instead of moving it. Everything else stays as it is."
        >
          <span aria-hidden="true">◉</span>
          Preview
        </Button>

        {/* Walls, and behind its pencil while they are on, the room's
            outline and colours — see Walls above. */}
        <Walls />
      </nav>

      {msg && <span className="min-w-0 truncate text-[11px] text-accent">{msg}</span>}

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <span className="mr-1 shrink-0 whitespace-nowrap text-[11px] tabular-nums text-txt-3">
          {items.length} placed
        </span>

        {/* UNDO AND REDO, AS ICONS — asked for as "make redo button visible
            too, use icons instead of names on the buttons". Redo had only its
            keys. Each is named in its tooltip, with its keys, and to a screen
            reader; Redo is off whenever redo() would do nothing (canRedo). */}
        <Button variant="outline" className="h-8 w-8 px-0" data-undo onClick={undo} disabled={!canUndo}
          aria-label="Undo" title="Undo — Ctrl+Z">
          <UndoIcon className="h-4 w-4" />
        </Button>
        <Button variant="outline" className="h-8 w-8 px-0" data-redo onClick={redo} disabled={!redoable}
          aria-label="Redo" title="Redo — Ctrl+R or Ctrl+Shift+Z">
          <UndoIcon redo className="h-4 w-4" />
        </Button>

        {/* CLEAN UP — "please add a cleanup button , on clicking which , the
            models on the ceiling auto aligns in a good way". Neat rows and
            columns, evenly spaced and centred, in the order they are in; see
            lib/cleanup.js. One undo step, so it is safe to try. What it did,
            or why it did nothing, is said here. */}
        <Button
          variant="outline"
          className="h-8 px-3"
          data-cleanup
          disabled={!items.length}
          title="Line the sets up in neat rows and columns, evenly spaced and centred on the ceiling, keeping their order. Groups move whole; tiles stay. Undo puts it back."
          onClick={() => {
            const r = cleanUp()
            const each = (n, one, many) => `${n} ${n === 1 ? one : many}`
            setMsg(r.why ? `Nothing moved: ${r.why}`
              : r.tidy ? 'Already tidy — nothing to move'
                : [
                  `Cleaned up ${each(r.moved, 'set', 'sets')} into ${each(r.rows, 'row', 'rows')}`,
                  r.cols > 1 ? `${r.gapMm[0]} mm apart` : '',
                  r.rows > 1 ? `rows ${r.gapMm[1]} mm apart` : '',
                ].filter(Boolean).join(' · '))
            setTimeout(() => setMsg(null), 6000)
          }}
        >
          Clean up
        </Button>

        {confirmClear ? (
          <>
            <span className="text-[11px] text-txt-2">Remove all {items.length}?</span>
            <Button variant="danger" className="h-8 px-3" onClick={() => { clear(); setConfirmClear(false) }}>
              Yes, clear
            </Button>
            <Button variant="outline" className="h-8 px-3" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="outline" className="h-8 px-3" disabled={!items.length} onClick={() => setConfirmClear(true)}>
            Clear all
          </Button>
        )}

        {/* TEMPORARY while the house theme is being judged. The app ships one
            theme; this is here so the two can be compared on the same layout
            rather than from screenshots. Not persisted — a reload gives the
            house theme back, so a fresh load always shows what ships. */}
        <Button
          variant="outline"
          className="h-8 px-3"
          title={theme === 'dark' ? 'Switch to the house theme' : 'Switch to the old dark theme'}
          onClick={toggleTheme}
        >
          {theme === 'dark' ? 'Light' : 'Dark'}
        </Button>

        {SHOW_FABRICS && (
          <Button variant="outline" className="h-8 px-3" onClick={onOpenFabrics}>Fabrics</Button>
        )}

        {SHOW_LOAD && (
          <>
            <input ref={fileRef} type="file" accept="application/json" onChange={onFile} className="hidden" />
            <Button variant="outline" className="h-8 px-3" onClick={() => fileRef.current?.click()}>Load</Button>
          </>
        )}
        {/* Save draft, to the account — see SaveDraft. Before Copy link:
            keeping the ceiling, then sending it. */}
        {me && <SaveDraft />}
        {/* Enabled with an empty ceiling: a link to a bare room is a
            reasonable thing to send somebody as a starting point. */}
        <Button variant="outline" className="h-8 px-3" onClick={copyLink}
          title="A link that reopens this ceiling">
          Copy link
        </Button>
        {SHOW_EXPORT && (
          <Button variant="solid" className="h-8 px-3" onClick={download} disabled={!items.length}>
            Export JSON
          </Button>
        )}
        {/* Not with an empty ceiling: a plan of nothing is not a thing to send. */}
        <Download
          disabled={!items.length}
          onDone={(text) => { setMsg(text); setTimeout(() => setMsg(null), 8000) }}
        />

        <a
          href={WALL_APP_URL}
          title="Open the wall configurator"
          className="ml-1.5 shrink-0 whitespace-nowrap rounded-md border border-line px-3 py-1.5 text-[12px] text-txt-2 transition-colors hover:bg-fill hover:text-txt"
        >
          {/* A MEASURED BREAKPOINT, not a guessed one. `xl:` is 1280px, and at
              1280 this label turns on 73px before the bar has room for it —
              measured: 23px of sideways scroll from 1280 to 1302, and none
              either side. So it waits for a width where it fits. */}
          Wall<span className="hidden min-[1320px]:inline"> configurator</span> ↗
        </a>

        {me && <Account me={me} />}
      </div>
    </header>
  )
}
