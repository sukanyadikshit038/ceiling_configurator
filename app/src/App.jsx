import { useEffect, useState, useSyncExternalStore } from 'react'
import Scene from './three/Scene.jsx'
import TopBar from './ui/TopBar.jsx'
import LeftPanel from './ui/LeftPanel.jsx'
import FabricManager from './ui/FabricManager.jsx'
import FocusModal from './ui/FocusModal.jsx'
import FocusChooser from './ui/FocusChooser.jsx'
import EditModal from './ui/EditModal.jsx'
import BomTiles from './ui/BomTiles.jsx'
import HardwareNote from './ui/HardwareNote.jsx'
import PickNotice from './ui/PickNotice.jsx'
import SingleFlyBatch from './ui/SingleFlyBatch.jsx'
import SelectionBar from './ui/SelectionBar.jsx'
import PaintBar from './ui/PaintBar.jsx'
import ProductLanding from './ui/ProductLanding.jsx'
import { useStore } from './lib/store.js'
import { beginGesture, endGesture } from './lib/gesture.js'
import SignIn from './ui/SignIn.jsx'
import SwatchZoom from './ui/SwatchZoom.jsx'
import TextileCloseups from './ui/TextileCloseups.jsx'
import Walkthrough from './ui/Walkthrough.jsx'
import TipPopup from './ui/TipPopup.jsx'
import { auth, subscribe as subscribeAuth, authVersion } from './lib/auth.js'
import { useWalkthrough, tourDueFor, clearTourDue } from './lib/walkthrough.js'
import ConsentBanner from './ui/ConsentBanner.jsx'
import { trackEvent } from './lib/tracking.js'

/**
 * Before the server has said who this is: the page, plain, and nothing of the
 * configurator — so it is never seen, or used, by somebody about to be shown
 * the door.
 */
function DoorWait() {
  return (
    <div data-door-wait className="fixed inset-0 z-[80] flex items-center justify-center bg-bg">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" aria-label="Loading" />
    </div>
  )
}

export default function App({ startup = null }) {
  // THE DOOR: "make it like u HAVE to sign in / sign up to access the
  // configurator". Until the server says somebody is signed in, all of it is
  // behind the sign-in box (ui/SignIn, `required`) — or, before it has
  // answered, a plain page (DoorWait). Signing out brings the door back. (It
  // had been open, an account asked for only to save a draft — the box
  // store.askSignIn still opens over it, signed in.)
  //
  // While the product screen is up, everything behind it is INERT: no Tab
  // stop, no click, nothing for a screen reader — the screen is a dialog, and
  // Tab from the top has to land on its cards, not on a bar nobody can see.
  const landing = useStore((s) => s.landing)
  // The same for the sign-in box, over everything — the product screen too.
  const signingIn = useStore((s) => s.signIn != null)
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const status = auth().status
  const door = status !== 'in'
  const behind = landing || signingIn || door

  // A NEW ACCOUNT IS SHOWN ROUND: "open walkthrough for new users
  // automatically". Once the configurator is in front of them — signed in,
  // past the product screen, no box up — the walkthrough starts by itself,
  // once (markTourDue, in SignIn).
  useEffect(() => {
    if (door || landing || signingIn) return undefined
    if (!tourDueFor(auth().user?.id)) return undefined
    const t = setTimeout(() => {
      if (useWalkthrough.getState().open) return
      clearTourDue()
      trackEvent('walkthrough_started', { auto: true })
      useWalkthrough.getState().start()
    }, 600)
    return () => clearTimeout(t)
  }, [door, landing, signingIn])

  // No turntable any more: "remove spin button". It orbited the camera round
  // the room on its own; the view cube and a drag still turn it.
  const [fabricsOpen, setFabricsOpen] = useState(false)

  // Hold Space to pan. Kept apart from the shortcut handler below because it
  // needs a keyup and a blur as well — alt-tabbing away while Space is held
  // never delivers the keyup, and the app would be stuck in pan mode forever.
  useEffect(() => {
    const typing = (t) =>
      t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)

    const down = (e) => {
      if (e.code !== 'Space' || typing(e.target)) return
      // The product screen is up: Space presses the focused card, as on any
      // button, rather than arming a pan on the ceiling behind it. The sign-in
      // box likewise.
      if (useStore.getState().landing || useStore.getState().signIn || auth().status !== 'in') return
      e.preventDefault() // Space would otherwise scroll the page
      useStore.getState().setSpacePan(true)
    }
    const up = (e) => {
      if (e.code !== 'Space') return
      useStore.getState().setSpacePan(false)
    }
    const release = () => useStore.getState().setSpacePan(false)
    // A tab put in the background takes its held keys with it, like a blur.
    const hidden = () => { if (document.hidden) release() }

    window.addEventListener('keydown', down)
    // The key-up is heard in the CAPTURE phase, before anything on the page can
    // stop it: a key-up swallowed on the way would leave pan mode on with
    // nothing held — sets unpickable until a reload. See ui/PickNotice.jsx.
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', hidden)
      release()
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      // A control that has already handled the key — an open dropdown that
      // Escape closes — has had it. Without this the same Escape would go on to
      // close the editor the dropdown was in.
      if (e.defaultPrevented) return
      // CTRL+R IS REDO here (see below), so it never reloads the configurator —
      // not even from a field, where it redoes nothing. Ctrl+Shift+R, the hard
      // reload, is left alone.
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'r') e.preventDefault()
      // never hijack typing in a field
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (e.code === 'Space') return // handled above

      const s = useStore.getState()
      // Nothing reaches the ceiling while the product screen is over it — not
      // an undo, not a Delete on a set nobody can see. Nor while the sign-in
      // box is: Backspace on its focused link would delete the selection.
      if (s.landing || s.signIn || auth().status !== 'in') return

      // REDO on Ctrl+R and Ctrl+Shift+Z, as asked. Before undo, which would
      // otherwise take Ctrl+Shift+Z for itself.
      if ((e.ctrlKey || e.metaKey) && !e.altKey
        && ((e.key.toLowerCase() === 'r' && !e.shiftKey) || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault()
        return s.redo()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        return s.undo()
      }
      if (e.key === 'Escape') {
        // the Pan button, on, goes off first: it is the mode the view is in
        if (s.panLock) return s.setPanLock(false)
        if (s.focusAsk) return s.cancelFocusAsk()
        if (s.focusId) return s.closeFocus()
        if (fabricsOpen) return setFabricsOpen(false)
        if (s.editId) return s.closeEditor()
        // The turn handles on a piece come off first, leaving its set selected.
        if (s.turnPick) return s.setTurnPick(null)
        // A BOM line lit from the tiles over the canvas goes out next.
        if (s.bomHighlight != null) return s.clearBomHighlight()
        // Out of Place and back to Select — asked for as "when you have
        // selected the place tool, have the option to move to select tool
        // using esc". After anything open over the ceiling has had its
        // Escape, and instead of deselecting: Place has no selection to drop.
        if (s.tool !== 'select') return s.setTool('select')
        return s.selectFin(null) ?? s.select(null)
      }

      // CTRL/CMD+C copies what is selected and starts placing the copy —
      // "so they don't have to ctrl/command V" (store.copySelected). Text
      // chosen on the page is copied as text, as anywhere. Ctrl/Cmd+V starts
      // placing the same copy again. Not behind Isolate.
      const mod = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey
      if (mod && e.key.toLowerCase() === 'c') {
        if (window.getSelection?.()?.toString()) return
        if (s.focusId || !(s.selectedIds.length || s.selectedId)) return
        e.preventDefault()
        if (s.editId) s.closeEditor()
        return s.copySelected()
      }
      if (mod && e.key.toLowerCase() === 'v') {
        if (!s.clipboard || s.focusId) return
        e.preventDefault()
        if (s.editId) s.closeEditor()
        return s.setTool('paste')
      }

      const id = s.selectedId
      if (!id || e.ctrlKey || e.metaKey) return
      // The item shortcuts all act on the ceiling behind the focus editor —
      // nudging a set you cannot see move, or deleting the one you are editing.
      // Undo above stays available; these do not. The same in the editor modal,
      // where Backspace on a focused button would otherwise delete the set
      // being edited out from under its own editor.
      if (s.focusId || s.editId) return

      const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      // HELD, the key repeats a move a frame: one gesture, one undo step for
      // the whole slide (lib/gesture.js). Ended on the key's release, below.
      if (nudge) { e.preventDefault(); beginGesture(); return s.move(id, nudge[0], nudge[1]) }

      const k = e.key.toLowerCase()
      // The editor without the pencil — for a keyboard, or a marquee pick
      // nobody is hovering. With the right panel gone this is the other way in.
      if (k === 'e') { e.preventDefault(); return s.openEditor(id) }
      // Everything selected, each on its own centre, as the bar's Rotate does.
      // Refused, it says why in the bar, as the selection bar's Rotate does.
      if (k === 'r') {
        e.preventDefault()
        const n = s.selectedIds.length || 1
        if (!s.rotateSelected()) s.sayInBar(s.turnRefusedText(n))
        return true
      }
      // Everything selected, as the selection bar's Duplicate does — not just
      // the last one picked.
      if (k === 'd') { e.preventDefault(); return s.duplicateSelected() }
      // Every set selected, not just the last one picked — and in one undo step.
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return s.removeMany(s.selectedIds.length ? s.selectedIds : [id]) }
    }
    // Any arrow let go ends the nudge's gesture — heard in the capture phase,
    // so nothing on the page can swallow it and leave the gesture open.
    const onKeyUp = (e) => { if (e.key.startsWith('Arrow')) endGesture() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp, true)
    }
  }, [fabricsOpen])

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="contents" inert={behind ? true : undefined}>
      <TopBar
        onOpenFabrics={() => setFabricsOpen(true)}
        /* What happened to a configuration in the address bar, if there was
           one. A prop rather than a field on the store: it is a fact about how
           this session STARTED, not part of the document, and putting it in the
           store would mean something that has to be cleared. */
        startup={startup}
      />
      </div>
      {/* CLIPPED: what slides out of view stays out of the page. In Preview
          the layout presets slide down below the canvas and the sidebar off
          to the left; unclipped, the presets made the page itself taller —
          "see this, overflowing" — and it scrolled, white under the view. */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden" inert={behind ? true : undefined}>
        <LeftPanel />
        <main className="relative min-w-0 flex-1" data-tour="view">
          <Scene />
          {/* The bill of materials, over the bottom-left of the canvas. */}
          <BomTiles />
          {/* The hardware drawn is a guide, not what is supplied — over the
              bottom-right of the canvas. */}
          <HardwareNote />
          {/* A tip now and then, above that note — general, or the product's
              own. See lib/tips. */}
          <TipPopup />
          {/* Says so when the sets can't be picked — Preview, or Space held. */}
          <PickNotice />
          {/* Duplicate, Rotate or Group, Delete — top right, whenever anything
              is selected. */}
          <SelectionBar />
          {/* The paint in hand and what the last click did, top centre. */}
          <PaintBar />
          {/* Single flies: the question when leaving part-placed, and a word
              when a batch is done, deleted whole or refused a copy. */}
          <SingleFlyBatch />
        </main>
        {/* A swatch, zoomed in, while it is hovered — every picker's (SwatchZoom). */}
        <SwatchZoom />
        {/* Designer Textile swatches: the weave close, five panels at a time (TextileCloseups). */}
        <TextileCloseups />
        {/* No right panel: what it held — the set's editor, the group tools and
            the schedule — is in the editor modal, opened from the pencil on a
            set. Before the fabric manager, which shares its z-20 and so has
            to come later to sit on top of it. */}
        <EditModal />
        {fabricsOpen && <FabricManager onClose={() => setFabricsOpen(false)} />}
        <FocusChooser />
        <FocusModal />
      </div>
      {/* The product screen — on arriving, or from the logo — over all of it,
          with the configurator loading behind. Inert under the sign-in box. */}
      <div className="contents" inert={signingIn || door ? true : undefined}>
        <ProductLanding />
      </div>
      {/* Mounted only while asked for, so each time starts with an empty
          password and no old error. */}
      {signingIn && !door && <SignIn />}
      {/* The door, over all of it — see `door` above. */}
      {door && (status === 'unknown' ? <DoorWait /> : <SignIn required />)}
      {/* The walkthrough, over everything, while it is being walked — started
          from its button in the top bar. */}
      <Walkthrough />
      {/* The cookie banner, over all of it, until it is answered — the wall
          app's choice, shared across the domain (lib/analytics). */}
      <ConsentBanner />
    </div>
  )
}
