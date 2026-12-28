// THE SET BEING BUILT, LIVE — a card on the canvas under the product card.
//
// Asked for, on a screenshot with the space under the product card ringed:
// "can we have a live preview of the model being built here". Decided with
// the user:
//   - what it shows: the set the sidebar is building — "Defaults for new
//     sets", what the next click lays down — changing as each field does;
//   - how it moves: still, and dragged to turn (three/BuildPreviewView.jsx);
//   - when: always, with a fold (no longer remembered per viewer — see "AND
//     IT COMES OUT AGAIN BY ITSELF" below); away in Preview and while the
//     editor is open, the way the product card goes.
//
// LIVE FROM THE FIRST ANSWER — "the preview should happen live, for example,
// as soon as you select a model, it appears without color if not selected any
// color". It draws whatever previewSpec can make of the brush: a size not yet
// chosen at a typical one ("Typical size" on the card), no colour yet in a
// plain grey ("No colour yet"), and which question is next. Only with nothing
// to draw at all — a cloud with no shape — does it say so instead.
//
// ATTACHED TO THE SIDEBAR, then: "increase the size of that thing and attach
// it to the sidebar, and when it collapses, it should collapse horizontally
// towards the sidebar instead of vertically". So it is a drawer out of the
// sidebar's edge — flush against it, square on that side — 8 px under the
// product card, bigger than it was (320 px across, its view up to 300 tall).
// Folding slides it back INTO the sidebar, sideways, and leaves a slim tab on
// the edge to pull it out again. It slides in a box that starts at the
// canvas's left edge and clips there, so it goes into the sidebar rather than
// over it.
//
// Its view is as tall as it can be without reaching the bill of materials'
// lines at the bottom of the same edge (previewViewH).
//
// CALLED "PRODUCT VIEW" on screen — asked for as "call the preview sideview
// modal 'product view'" — on its header, its folded tab and what they say to
// a screen reader. "Preview" on its own named two things: this card and the
// top bar's Preview, the client-facing view of the whole ceiling. The code
// keeps its name (BuildPreview, data-build-preview); only the words changed.
//
// IT FADES AND MINIMISES WHEN IT IS NOT IN USE — "Product View should fade
// out naturally when not in use", then "by fade I mean, it just fades and
// minimizes". In use is the set being built: the pointer or the focus in the
// sidebar, where its questions are, or on the card itself, looking or turning.
// IDLE_MS after both are left it RESTS: it fades as it slides back into the
// sidebar, over FADE_MS, and leaves the tab — the fold, done for you. Going
// back to the sidebar, or anything the set changes, brings it out again, and
// so does its tab.
//
// AND IT COMES OUT AGAIN BY ITSELF — "the product view is not opening
// automatically in many scenarios, fix that". It stayed in after a product
// was picked on the start screen, after the editor closed, after Preview, and
// for good once folded by hand, since the fold was written down per viewer
// and outlived every visit. Now each of those brings it out: the start screen
// or the sign-in box going, the editor or Preview ending (away no longer), and
// any change to the set. A fold by hand holds until the set next changes, and
// is not remembered: every visit starts with it out.
//
// THE RUN'S DIRECTION SHOWS: a baffle run is drawn lying the way it will on
// the ceiling (three/BuildPreviewView.jsx), and a note on the view names it.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore, productMissing } from '../lib/store.js'
import { itemLabel } from '../lib/itemLabel.js'
import { xyCount, xyOffered } from '../lib/xy.js'
import { linesPlace } from '../lib/bom.js'
import { previewViewH, previewSpec } from '../lib/buildPreview.js'
import { PRODUCT_TYPES } from '../lib/catalog.js'
import BuildPreviewView from '../three/BuildPreviewView.jsx'

// Its header, in pixels, and the BOM lines' tallest (three rows, then they
// scroll — see BomTiles) with the gap kept above them.
const HEADER_H = 50
const LINES_H = 80 + 8
// A small note on the view: what is not chosen yet.
const NOTE = 'rounded-md bg-surface/90 px-1.5 py-0.5 text-[10px] font-medium text-txt-2 shadow-sm'

// How long after the sidebar and the card are left it starts to rest, and how
// long it takes to fade into the sidebar: slow enough to read as the card
// stepping back, not as a flicker.
export const IDLE_MS = 3000
export const FADE_MS = 700
// Where the pointer or the focus means the set is being worked on. Not the
// tab: it sits on the edge the pointer crosses between sidebar and ceiling,
// and the card is not to spring out each time it does — a click on it does.
const IN_USE = 'aside[data-sidebar], [data-build-preview]'

export default function BuildPreview() {
  const brush = useStore((s) => s.brush)
  const items = useStore((s) => s.items)
  const preview = useStore((s) => s.preview)
  const editing = useStore((s) => s.editId != null)
  const strip = useStore((s) => s.presetStrip)
  // The start screen or the sign-in box over everything: nothing to work on yet.
  const behind = useStore((s) => !!s.landing || s.signIn != null)
  // HELD OUT by the walkthrough on its step (previewHold in the store): the
  // pointer is on the tour's card, not here, so it would otherwise rest and
  // tuck itself away — and the tour, finding it gone, passed its step over.
  const held = useStore((s) => s.previewHold)
  // Folded by hand: in, until the set next changes. Not written down.
  const [folded, setFolded] = useState(false)
  // Pulled out again, it comes out awake, however long it was folded.
  const fold = (v) => { setFolded(v); if (!v) wake() }
  const away = preview || editing

  // AWAKE while in use, and for IDLE_MS after; see the note at the top.
  const [awake, setAwake] = useState(true)
  const using = useRef(false)
  const idle = useRef(null)
  const rest = () => {
    clearTimeout(idle.current)
    idle.current = setTimeout(() => { idle.current = null; setAwake(false) }, IDLE_MS)
  }
  const wake = () => {
    clearTimeout(idle.current)
    idle.current = null
    setAwake(true)
    if (!using.current) rest()
  }
  useEffect(() => {
    const inUse = (t) => !!t?.closest?.(IN_USE)
    const moved = (e) => {
      const now = inUse(e.target)
      if (now === using.current) return
      using.current = now
      if (now) wake()
      else rest()
    }
    const focused = (e) => { if (inUse(e.target)) { using.current = true; wake() } }
    const blurred = (e) => { if (!inUse(e.relatedTarget)) { using.current = false; rest() } }
    // Off the window altogether is out of use too.
    const left = (e) => { if (!e.relatedTarget) { using.current = false; rest() } }
    window.addEventListener('pointermove', moved, true)
    window.addEventListener('focusin', focused, true)
    window.addEventListener('focusout', blurred, true)
    document.addEventListener('pointerout', left, true)
    rest()
    return () => {
      window.removeEventListener('pointermove', moved, true)
      window.removeEventListener('focusin', focused, true)
      window.removeEventListener('focusout', blurred, true)
      document.removeEventListener('pointerout', left, true)
      clearTimeout(idle.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Any change to the set being built — a sidebar answer, a key, another
  // product, Reset — brings it out, even folded by hand, and it rests again
  // IDLE_MS later unless it is in use.
  useEffect(() => { setFolded(false); wake() }, [brush]) // eslint-disable-line react-hooks/exhaustive-deps
  // And so does coming back to the ceiling: the editor closed, Preview left,
  // the start screen or the sign-in box gone. Only on the way back — going
  // away is not a reason to come out.
  const wasAway = useRef(away || behind)
  useEffect(() => {
    const now = away || behind
    if (wasAway.current && !now) wake()
    wasAway.current = now
  }, [away, behind]) // eslint-disable-line react-hooks/exhaustive-deps
  // Let go by the walkthrough, it stays out its while before resting, as if
  // just used, rather than vanishing the moment the tour moves on.
  useEffect(() => { if (held) { setFolded(false); wake() } }, [held]) // eslint-disable-line react-hooks/exhaustive-deps

  const box = useRef(null)
  const [at, setAt] = useState({ top: 176, canvasH: 800 })
  // Under the product card, wherever that ends; measured, since its height is
  // its content's.
  useLayoutEffect(() => {
    const el = box.current
    const host = el?.parentElement
    const above = host?.querySelector('[data-product-switcher]')
    if (!host || !above) return undefined
    const measure = () => {
      const h = host.getBoundingClientRect()
      const a = above.getBoundingClientRect()
      const next = { top: Math.round(a.bottom - h.top + 8), canvasH: Math.round(h.height) }
      setAt((was) => (was.top === next.top && was.canvasH === next.canvasH ? was : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(host)
    ro.observe(above)
    return () => ro.disconnect()
  }, [])

  const missing = productMissing(brush, { items })
  const ready = missing.length === 0
  // What there is to draw yet, and how much of it is chosen.
  const spec = previewSpec(brush)
  // Which way a baffle run lies, once chosen — as the Direction field names it.
  const lies = brush.type === 'baffles' && brush.params?.rot != null
    ? (brush.params.rot % 180 === 0 ? 'Vertical' : 'Horizontal')
    : null
  // Named as on the schedule once it is a set; until then, by its product.
  const label = ready ? itemLabel({ id: 'preview', type: brush.type, params: brush.params }) : null
  const product = PRODUCT_TYPES[brush.type]?.label ?? 'The set'
  const counted = xyOffered(brush.type)
  const nx = counted ? xyCount(brush.params?.cols ?? 1) : 1
  const ny = counted ? xyCount(brush.params?.rows ?? 1) : 1
  const viewH = previewViewH({
    canvasH: at.canvasH, top: at.top, header: HEADER_H, reserve: linesPlace(strip).bottom + LINES_H,
  })

  // Out of the sidebar, or tucked back into it: the card when open and in
  // use, the tab when folded or resting, neither while away.
  const resting = !held && !folded && !awake
  const shown = !away && (held || (!folded && awake))
  const tab = !away && !held && (folded || resting)
  return (
    // The box it slides in: from the canvas's left edge, clipping there, with
    // room on the right and below for the card's shadow. Clicks pass through
    // it to the canvas; the card and the tab take their own.
    <div
      ref={box}
      data-build-preview-box
      inert={away ? true : undefined}
      style={{ top: at.top }}
      className="pointer-events-none absolute left-0 z-[15] overflow-hidden pb-4 pr-4"
    >
      <section
        data-build-preview={away ? 'away' : folded ? 'folded' : resting ? 'resting' : 'open'}
        aria-label="Product view of the set being built"
        // the walkthrough review's words for it ("Review the set")
        title="Review the set: drag within the preview to rotate it; use the arrow to collapse the panel."
        inert={shown ? undefined : true}
        // Going in to rest is slow, the fade and the slide together; coming out,
        // and a fold by hand, are quick.
        style={{ transitionDuration: resting ? `${FADE_MS}ms` : '300ms' }}
        className={`relative w-[320px] overflow-hidden rounded-r-xl border border-l-0 border-line bg-surface/95 shadow-md transition-[transform,opacity] ease-in-out motion-reduce:transition-none ${
          shown ? 'pointer-events-auto translate-x-0 opacity-100' : 'pointer-events-none -translate-x-full opacity-0'}`}
      >
        <header className="flex items-center gap-2 px-3" style={{ height: HEADER_H }}>
          <div className="min-w-0 flex-1">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-txt-3">Product view</div>
            <div data-build-preview-name className="truncate text-[12px] font-semibold text-txt" title={label ? [label.name, label.code].filter(Boolean).join(' · ') : undefined}>
              {label ? label.name : spec ? product : 'Nothing to show yet'}
              {label?.code && <span className="font-normal text-txt-3"> · {label.code}</span>}
            </div>
          </div>
          {/* Into the sidebar: the chevron points the way it goes. */}
          <button
            type="button"
            data-build-preview-fold
            aria-expanded="true"
            onClick={() => fold(true)}
            title="Fold the product view into the sidebar"
            aria-label="Fold the product view into the sidebar"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line text-txt-3 transition-colors hover:border-accent hover:text-accent"
          >
            <Chevron left />
          </button>
        </header>

        {spec ? (
          <div
            data-build-preview-view
            className="relative cursor-grab border-t border-line-soft active:cursor-grabbing"
            style={{ height: viewH }}
          >
            {/* Kept while folded, so it slides rather than blanks, and draws
                nothing until it is out again. */}
            <BuildPreviewView brush={{ type: brush.type, params: spec.params }} grey={spec.grey} live={shown} />
            {/* What is not chosen yet, said where it shows, so a grey or a
                size nobody picked is not taken for one that was. */}
            {(spec.grey || spec.typical || lies) && (
              <div className="pointer-events-none absolute left-2.5 top-2 flex flex-wrap gap-1">
                {lies && <span data-build-preview-direction={lies.toLowerCase()} className={NOTE}>{lies} baffle set</span>}
                {spec.grey && <span data-build-preview-grey className={NOTE}>No colour yet</span>}
                {spec.typical && <span data-build-preview-typical className={NOTE}>Typical size</span>}
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-3 bottom-2 flex items-end justify-between gap-2 text-[10px] text-txt-3">
              <span className="min-w-0 truncate">
                {!ready && <span data-build-preview-next>Next: <span className="font-medium text-txt-2">{missing[0]}</span></span>}
                {!ready && nx * ny > 1 && ' · '}
                <span data-build-preview-xy>{nx * ny > 1 ? `One of ${nx} × ${ny} on a click` : ''}</span>
              </span>
              <span className="shrink-0">Drag to turn</span>
            </div>
          </div>
        ) : (
          <div
            data-build-preview-empty
            className="flex flex-col justify-center gap-1 border-t border-line-soft px-3 text-[11px] text-txt-3"
            style={{ height: Math.min(viewH, 96) }}
          >
            <span>The set appears here as you answer the questions on the left.</span>
            <span>Next: <span className="font-medium text-txt-2">{missing[0]}</span></span>
          </div>
        )}
      </section>

      {/* FOLDED OR RESTING: a tab on the sidebar's edge, where the card went
          in — after the card has gone, so the two do not cross. */}
      <button
        type="button"
        data-build-preview-tab
        aria-expanded="false"
        onClick={() => fold(false)}
        inert={tab ? undefined : true}
        title="Show the product view of the set being built"
        aria-label="Show the product view of the set being built"
        style={tab ? { transitionDelay: resting ? `${FADE_MS - 200}ms` : '150ms' } : undefined}
        className={`absolute left-0 top-0 flex w-7 flex-col items-center gap-2 rounded-r-lg border border-l-0 border-line bg-surface/95 py-3 text-txt-3 shadow-md transition-[transform,opacity] duration-300 ease-out hover:text-accent motion-reduce:transition-none ${
          tab ? 'pointer-events-auto translate-x-0 opacity-100' : 'pointer-events-none -translate-x-full opacity-0'}`}
      >
        <Chevron />
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] [writing-mode:vertical-rl]">Product view</span>
      </button>
    </div>
  )
}

/** Pointing right — out of the sidebar — or left, back into it. */
function Chevron({ left = false }) {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={left ? 'M7.5 3 4.5 6l3 3' : 'M4.5 3l3 3-3 3'} />
    </svg>
  )
}
