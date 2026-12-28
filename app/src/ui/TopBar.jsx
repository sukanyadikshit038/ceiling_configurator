import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useStore, canRedo } from '../lib/store.js'
import { Button, UndoIcon } from './bits.jsx'
import { useWalkthrough } from '../lib/walkthrough.js'
import { useTips } from '../lib/tips.js'
import { techSheetsFor } from '../lib/techSheets.js'
import { downloadSheet } from '../lib/sheet.js'
import { downloadDxf } from '../lib/dxf.js'
import { downloadSketchup, SHOW_SKETCHUP } from '../lib/sketchup.js'
import { downloadMaxFbx } from '../lib/fbx.js'
import { auth, logOut, subscribe as subscribeAuth, authVersion } from '../lib/auth.js'
import { encodeConfig, linkFor, URL_BUDGET, readLink, decodeConfig } from '../lib/share.js'
import { defaultName, draftPicture, draftsState, loadDrafts, saveDraft } from '../lib/drafts.js'
import { trackDownload, trackEvent, trackLinkCopied, trackWithSnapshot } from '../lib/tracking.js'

// The wall configurator is a separate bundle, so this is a normal link
// (full page load), not a route change — BRIEF §3.4. At /wall/ on the same
// domain, as the ceiling is at /ceiling/ — asked for as "can we have the wall
// configurator route be /wall and ceiling be the usual /ceiling". It was the
// domain's root, which is now the chooser between the two (home/index.html;
// DEPLOY-CEILING.md, 14). Relative, so it stays on whichever host serves this.
//
// It was `/` for the first release ("for now, just launch /ceiling/ alone, we
// will do the wall thing later"); the wall app moved to /wall/ on 21 December.
const WALL_APP_URL = '/wall/'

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
            // Signed out, the app stays open — there is no door to go back to
            // — but the drafts screen is the account's, so it goes.
            onClick={() => {
              setOpen(false)
              if (useStore.getState().landing === 'drafts') useStore.getState().closeDrafts()
              logOut()
            }}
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

/**
 * SIGNED OUT, Account's place holds this: the way to an account, which is
 * needed only to save drafts — see ui/SignIn. On the product screen too.
 */
export function SignInButton() {
  return (
    <Button
      variant="outline"
      className="ml-1 h-8 shrink-0 px-3"
      data-sign-in
      onClick={() => useStore.getState().askSignIn('menu')}
      title="Sign in or create an account to save your ceilings as drafts"
    >
      Sign in
    </Button>
  )
}

/** Account when signed in, Sign in when not, nothing while /me is still out. */
export function Who({ session }) {
  if (session.user) return <Account me={session.user} />
  return session.status === 'out' ? <SignInButton /> : null
}

const menuItem = `w-full rounded-md px-2 py-1.5 text-left text-[12px] text-txt-2 transition-colors
  hover:bg-fill hover:text-accent disabled:cursor-not-allowed disabled:opacity-40
  disabled:hover:bg-transparent disabled:hover:text-txt-2`

// LABELS THAT FOLD on a narrow bar, so it fits the window rather than
// scrolling sideways — see the note on the view buttons. MID_LABEL: words and
// the count shown from 1200 px; MID_ONLY: their short stand-ins below it. (The
// view buttons' words no longer fold: see VIEW_STACK.)
// THE VIEW BUTTONS' WORDS, AT EVERY WIDTH: "have text too with these icons".
// Folded away below 1440 px they left three bare symbols nobody could read.
// Beside the icon they cost about 150 px, which set a 1366 bar scrolling
// again, so below 1440 the word sits UNDER the icon in small type — a few
// pixels a button — and from 1440 beside it, as before. VIEW_STACK holds the
// two; VIEW_PAD is the button's own padding, tighter while stacked.
const VIEW_STACK = 'flex flex-col items-center gap-0.5 leading-none min-[1440px]:flex-row min-[1440px]:gap-1.5'
const VIEW_WORD = 'text-[9px] leading-none min-[1440px]:text-[12px]'
// (tighter again under 1200, with Clear all's short stand-in, to keep 1024 whole)
const VIEW_PAD = 'h-7 px-1 min-[1200px]:px-1.5 min-[1440px]:px-2.5'
const MID_LABEL = 'hidden min-[1200px]:inline'
const MID_ONLY = 'min-[1200px]:hidden'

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
 *
 * SIGNED OUT, IT IS STILL HERE: a draft needs an account, so a press asks for
 * one (ui/SignIn) and, once signed in, carries on into the name box as if
 * pressed again. Hiding it would leave nobody knowing drafts exist.
 */

function SaveDraft({ signedIn }) {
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
    // Analytics: the save itself, as the wall app counts it (lib/tracking).
    trackWithSnapshot('save_clicked', { result: out.ok ? 'saved' : 'failed' })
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
        onClick={() => {
          if (open) return setForm(form.busy ? form : null)
          if (!signedIn) {
            trackWithSnapshot('save_clicked', { result: 'sign_in_needed' })
            return useStore.getState().askSignIn('save', start)
          }
          return start()
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={empty ? 'Nothing on the ceiling to save yet'
          : signedIn ? 'Save draft stores your design in your account.'
            : 'Sign in to save this ceiling to your drafts'}
      >
        {form?.busy ? 'Saving…' : <>Save<span className={MID_LABEL}> draft</span></>}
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
 * Hidden for now ("remove the sketchup thing for now"): SHOW_SKETCHUP.
 *
 * And the ceiling in 3D for 3ds Max — see lib/fbx.js. Asked for as "can u
 * also have a 3ds max file there"; a .max only 3ds Max can save, so it is an
 * FBX, one file with its pictures inside, which 3ds Max imports.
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
    trackDownload(format)
    try {
      if (format === 'fbx') {
        const { name, left } = await downloadMaxFbx()
        // 3ds Max's File › Open takes only .max: an FBX comes in by Import,
        // said here so nobody is told "not a 3ds Max file" and gives up.
        onDone(`Downloaded ${name} — in 3ds Max, bring it in with File › Import${left
          ? ` (${left} set${left === 1 ? '' : 's'} left out, still loading)` : ''}`)
        setBusy(false)
        return
      }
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
      onDone(`Could not make the ${format === 'dxf' ? 'DXF' : format === 'skp' ? 'SketchUp model' : format === 'fbx' ? '3ds Max model' : 'image'}: ${err.message}`)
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
        title="Download a to-scale plan with its materials list in multiple formats"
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
          <button type="button" role="menuitem" data-format="fbx" className={item} onClick={() => go('fbx')}>
            <span className="text-[12px] font-medium text-txt">3ds Max (.fbx)</span>
            <span className="text-[11px] text-txt-3">3D model with textures · File › Import</span>
          </button>
          {SHOW_SKETCHUP && (
            <button type="button" role="menuitem" data-format="skp" className={item} onClick={() => go('skp')}>
              <span className="text-[12px] font-medium text-txt">SketchUp (.dae)</span>
              <span className="text-[11px] text-txt-3">3D model, in millimetres, with textures</span>
            </button>
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}

/**
 * WALLS: the room around the ceiling, on or off.
 *
 * It had a pencil on its end while the walls were on, opening the room's
 * settings: the outline, and TEMPORARY pickers for the floor's and the walls'
 * colours. Taken out: "remove wall EDITING functionality (keep walls
 * button)". The room now always wears the defaults: outlined, a light-oak
 * floor, light-grey walls (DEFAULT_FLOOR_COLOUR, DEFAULT_WALL_COLOUR); a
 * colour picked earlier and kept in the browser is no longer read.
 */
function Walls() {
  const showWalls = useStore((s) => s.showWalls)
  const toggle = useStore((s) => s.toggle)
  return (
    <Button
      active={showWalls}
      onClick={() => { trackEvent('view_toggled', { view: 'walls', on: !showWalls }); toggle('showWalls') }}
      className={VIEW_PAD}
      aria-pressed={showWalls}
      aria-label="Walls"
      data-walls-toggle
      title="Walls shows the room around the ceiling."
    >
      <span className={VIEW_STACK}>
        <span aria-hidden="true">◧</span>
        <span className={VIEW_WORD}>Walls</span>
      </span>
    </Button>
  )
}

/**
 * Starts the walkthrough (lib/walkthrough, ui/Walkthrough). The tour sets the
 * user's work aside as it opens — an open editor, Isolate and Preview with it
 * — and puts it all back as it was when it ends (lib/walkthroughStage).
 */
function WalkthroughButton() {
  const start = () => { trackEvent('walkthrough_started', { auto: false }); useWalkthrough.getState().start() }
  return (
    <Button
      variant="outline"
      className="h-8 shrink-0 gap-1.5 px-2.5"
      data-walkthrough
      onClick={start}
      aria-label="Walkthrough"
      title="A tour of the screen, step by step"
    >
      {/* a play button in a circle: the tour, started */}
      <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <circle cx="8" cy="8" r="6.3" />
        <path d="M6.6 5.4v5.2L10.8 8z" fill="currentColor" stroke="none" />
      </svg>
      {/* its word from 1600 px: below that the bar's message (beside the
          view buttons) was left no room at all — an icon, named by its
          tooltip and to a screen reader, gives it back */}
      <span className="hidden min-[1600px]:inline">Walkthrough</span>
    </Button>
  )
}

/**
 * THE TECHNICAL SHEET for what is being built (lib/techSheets): "techincal
 * sheet in the top right in the toolbar ... according to the product". One
 * sheet: a link, opening in a new tab. Several (ceiling tiles with no series
 * of their own yet): a short list of them. Its word from 1600 px, as
 * Walkthrough's — the bar's message needs the room below that.
 */
function TechSheetButton() {
  const brush = useStore((s) => s.brush)
  const sheets = techSheetsFor(brush)
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const list = useRef(null)
  // OUT OF THE BAR, as Download's menu is: the bar scrolls sideways, so a list
  // hung under it inside would be clipped away. Fixed under the button.
  const [at, setAt] = useState(null)
  useLayoutEffect(() => {
    if (!open) return
    const b = box.current?.getBoundingClientRect()
    const bar = box.current?.closest('header')?.getBoundingClientRect()
    if (b) setAt({ right: Math.max(8, window.innerWidth - b.right), top: (bar?.bottom ?? b.bottom) + 6 })
  }, [open])
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!box.current?.contains(e.target) && !list.current?.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key) }
  }, [open])
  if (!sheets.length) return null
  const icon = (
    <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 1.8h5.2L12.5 5v9.2H4z" />
      <path d="M9 1.8V5h3.5M6.2 8.2h4M6.2 10.6h4" />
    </svg>
  )
  const cls = 'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] text-txt-2 transition-colors hover:bg-fill hover:text-txt'
  const word = <span className="hidden min-[1600px]:inline">Technical sheet</span>
  if (sheets.length === 1) {
    const [s] = sheets
    return (
      <a href={s.url} target="_blank" rel="noopener noreferrer" data-tech-sheet={s.id} className={cls}
        onClick={() => trackWithSnapshot('tech_specs_viewed', { sheet: s.id, sheet_name: s.label })}
        aria-label={`Technical sheet — ${s.label}`} title={`Technical sheet — ${s.label} (opens in a new tab)`}>
        {icon}{word}
      </a>
    )
  }
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" data-tech-sheet="menu" className={cls} aria-haspopup="menu" aria-expanded={open}
        aria-label="Technical sheets" title="Technical sheets — choose a VMT Print Series to go straight to its own"
        onClick={() => setOpen((v) => !v)}>
        {icon}{word}
      </button>
      {open && at && createPortal(
        <div ref={list} role="menu" data-tech-sheet-menu style={{ position: 'fixed', top: at.top, right: at.right }}
          className="z-50 w-52 rounded-lg border border-line bg-surface p-1 shadow-lg">
          {sheets.map((s) => (
            <a key={s.id} role="menuitem" href={s.url} target="_blank" rel="noopener noreferrer" data-tech-sheet-item={s.id}
              onClick={() => { trackWithSnapshot('tech_specs_viewed', { sheet: s.id, sheet_name: s.label }); setOpen(false) }}
              className="block rounded-md px-2.5 py-1.5 text-[12px] text-txt-2 hover:bg-fill hover:text-txt">
              {s.label}
            </a>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}

/**
 * Tips on or off (lib/tips, ui/TipPopup): a light bulb, lit while they are on.
 * Turning them on shows one at once, so it is plain what was turned on.
 */
function TipsButton() {
  const on = useTips((s) => s.on)
  return (
    <Button
      variant="outline"
      active={on}
      className="h-8 w-8 shrink-0 px-0"
      data-tips-toggle
      aria-pressed={on}
      aria-label="Tips"
      title={on ? 'Tips are on: one now and then while you work. Click to turn them off.' : 'Tips are off. Click to turn them on.'}
      onClick={() => { trackEvent('tips_toggled', { on: !on }); useTips.getState().setOn(!on) }}
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 1.8a4.2 4.2 0 0 0-2.4 7.65c.45.32.7.8.7 1.33V11.5h3.4v-.72c0-.53.25-1.01.7-1.33A4.2 4.2 0 0 0 8 1.8Z" />
        <path d="M6.4 13.4h3.2M7 14.9h2" />
      </svg>
    </Button>
  )
}

export default function TopBar({ onOpenFabrics, startup = null }) {
  const items = useStore((s) => s.items)
  const toJSON = useStore((s) => s.toJSON)
  const fromJSON = useStore((s) => s.fromJSON)
  const openDoc = useStore((s) => s.openDoc)
  const clear = useStore((s) => s.clear)
  const cleanUp = useStore((s) => s.cleanUp)
  const theme = useStore((s) => s.theme)
  const undo = useStore((s) => s.undo)
  const canUndo = useStore((s) => s.undoStack.length > 0)
  const redo = useStore((s) => s.redo)
  const redoable = useStore(canRedo)
  const preview = useStore((s) => s.preview)
  const setPreview = useStore((s) => s.setPreview)
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const session = auth()
  const me = session.user
  const showMeasures = useStore((s) => s.showMeasures)
  const toggle = useStore((s) => s.toggle)
  // Measure measures what is selected, so there must be something
  const anySelected = useStore((s) => s.selectedIds.length > 0)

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
      trackLinkCopied(url)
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
            leaves the ceiling as it is. (A house beside it, added as a Home
            button, was taken off again: "remove the home button".) */}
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

      <nav className="flex shrink-0 items-center gap-1 min-[1200px]:gap-1.5" data-tour="view-buttons">
        {/* The four view buttons that were here are the view cube now, in the
            corner of the 3D view — see ViewCube in three/Scene.jsx.
            THE BAR FITS THE WINDOW: "check the horizontal and vertical
            overflow and fix". Measured, its buttons needed about 1400 px, so
            at 1366 and 1280 it scrolled sideways, its last buttons cut off.
            Below 1440 px these show their words small, under the icon
            (VIEW_STACK) — "have text too with these icons"; below 1200 the
            counts and a few words elsewhere go (MID_LABEL).
            NO SPIN: "remove spin button". It turned the camera round the room
            on its own; the view cube's arrows and a drag still turn it. */}

        {/* MEASURE: "we will select single or multiple models and then click
            on measure and it will construct a kind of box around it with
            dotted line and that box will have length and breadth" — see
            three/MeasureBox. Off until clicked; on, the box follows the
            selection. Greyed with nothing selected, and in Preview, which
            shows no measurements whatever this says. Every product. */}
        {(
          <Button
            active={showMeasures && !preview && anySelected}
            disabled={preview || !anySelected}
            onClick={() => { trackEvent('view_toggled', { view: 'measure', on: !showMeasures }); toggle('showMeasures') }}
            className={VIEW_PAD}
            aria-pressed={showMeasures && !preview && anySelected}
            aria-label="Measure"
            data-measure
            title={preview
              ? 'Preview hides measurements — turn Preview off to measure.'
              : 'Select one or more sets, then use Measure to see their overall length and width.'}
          >
            <span className={VIEW_STACK}>
              <span aria-hidden="true">↔</span>
              <span className={VIEW_WORD}>Measure</span>
            </span>
          </Button>
        )}

        <Button
          active={preview}
          onClick={() => { trackEvent('view_toggled', { view: 'preview', on: !preview }); setPreview(!preview) }}
          className={VIEW_PAD}
          aria-pressed={preview}
          aria-label="Preview"
          title="Preview hides the controls, to show the ceiling. Drag to turn the view."
        >
          <span className={VIEW_STACK}>
            <span aria-hidden="true">◉</span>
            <span className={VIEW_WORD}>Preview</span>
          </span>
        </Button>

        {/* Walls: the room around the ceiling, on or off — see Walls above. */}
        <Walls />
      </nav>

      {/* cut short in a narrow bar: the whole of it on hover */}
      {msg && <span className="min-w-0 truncate text-[11px] text-accent" title={msg} data-bar-msg>{msg}</span>}

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {/* HOW MANY, SAID IN FULL — "enhance 'x' placed text on the top bar,
            maybe do 'x models placed'". It was "3 placed" in small grey. Now
            a pill, the number in bold: "1 model placed", "3 models placed",
            "No models placed yet". A model is one placed set, as the editor
            and the selection count them. The count goes below 1200 px: the
            bill of materials over the canvas says it too (Units). */}
        <span
          data-placed-count={items.length}
          className="mr-1 hidden h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-line bg-fill px-2.5 text-[11px] text-txt-2 min-[1200px]:inline-flex"
        >
          {items.length
            ? <><span className="font-semibold tabular-nums text-txt">{items.length}</span> {items.length === 1 ? 'model' : 'models'} placed</>
            : 'No models placed yet'}
        </span>

        {/* UNDO AND REDO, AS ICONS — asked for as "make redo button visible
            too, use icons instead of names on the buttons". Redo had only its
            keys. Each is named in its tooltip, with its keys, and to a screen
            reader; Redo is off whenever redo() would do nothing (canRedo). */}
        <Button variant="outline" className="h-8 w-8 px-0" data-undo onClick={undo} disabled={!canUndo}
          aria-label="Undo" title="Undo reverses changes — Ctrl+Z">
          <UndoIcon className="h-4 w-4" />
        </Button>
        <Button variant="outline" className="h-8 w-8 px-0" data-redo onClick={redo} disabled={!redoable}
          aria-label="Redo" title="Redo restores them — Ctrl+R or Ctrl+Shift+Z">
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
          title="Arrange aligns sets into evenly spaced rows and columns, centred on the ceiling. Undo brings them back."
          onClick={() => {
            const r = cleanUp()
            const each = (n, one, many) => `${n} ${n === 1 ? one : many}`
            setMsg(r.why ? `Nothing moved: ${r.why}`
              : r.tidy ? 'Already tidy — nothing to move'
                : [
                  `Arranged ${each(r.moved, 'set', 'sets')} into ${each(r.rows, 'row', 'rows')}`,
                  r.cols > 1 ? `${r.gapMm[0]} mm apart` : '',
                  r.rows > 1 ? `rows ${r.gapMm[1]} mm apart` : '',
                ].filter(Boolean).join(' · '))
            setTimeout(() => setMsg(null), 6000)
          }}
        >
          {/* "Clean up is the wrong term to use - use something like
              organise, arrange, assemble": Arrange (cleanUp underneath) */}
          Arrange
        </Button>

        {confirmClear ? (
          <>
            <span className="text-[11px] text-txt-2">Remove all {items.length}?</span>
            <Button variant="danger" className="h-8 px-3" onClick={() => { trackWithSnapshot('reset_clicked'); clear(); setConfirmClear(false) }}>
              Yes, clear
            </Button>
            <Button variant="outline" className="h-8 px-3" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="outline" className="h-8 px-3" data-clear-all disabled={!items.length} onClick={() => setConfirmClear(true)}
            title="Clear all removes the entire layout, after you confirm.">
            {/* "Clear" alone in a narrow bar, as Save and Link are — room for
                the view buttons' words (VIEW_STACK) */}
            <span className={MID_ONLY}>Clear</span>
            <span className={MID_LABEL}>Clear all</span>
          </Button>
        )}

        {/* NO DARK BUTTON: "remove dark mode button". It was here, TEMPORARY,
            so the old dark theme could be compared with the house theme. The
            theme was never remembered, so every visit opens in the house
            theme; nothing else switches it. */}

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
            keeping the ceiling, then sending it. Signed out too: it asks for
            an account first. */}
        <SaveDraft signedIn={!!me} />
        {/* Enabled with an empty ceiling: a link to a bare room is a
            reasonable thing to send somebody as a starting point. */}
        <Button variant="outline" className="h-8 px-3" data-copy-link onClick={copyLink}
          title="Copy link shares a link that reopens this design." aria-label="Copy link">
          <span className={MID_ONLY}>Link</span>
          <span className={MID_LABEL}>Copy link</span>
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

        {/* THE WALKTHROUGH — "make a walkthrough, there will be a button and
            then on clicking on that button walkthrough will start". A tour of
            the screen, step by step; see lib/walkthrough. */}
        {/* THE TECHNICAL SHEET for the product being built — see TechSheetButton. */}
        <TechSheetButton />
        <WalkthroughButton />
        {/* TIPS, now and then — "tips popping up on random", general or the
            product's own; on or off here. See lib/tips. */}
        <TipsButton />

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

        <Who session={session} />
      </div>
    </header>
  )
}
