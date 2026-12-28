// THE WALKTHROUGH, DRAWN: the part of the screen a step is about lit, the rest
// dimmed, and a card beside it with Back, Next and an ×. The steps and where
// the card goes are lib/walkthrough's; what the app shows at each step, and
// the user's own work set aside meanwhile, lib/walkthroughStage's.
//
// AS EACH STEP ARRIVES the app is put in its stage — the example baffle run
// answered so far, placed, selected, in its editor — then, once that is drawn,
// what only the page can do (a question's section opened, View in detail, the
// Schedule tab), and then its part of the screen is found and lit. One that
// is not there after all is passed over, the way the tour was going.
//
// SET ASIDE while it is open, PUT BACK when it shuts — however it shuts:
// Finish, the ×, Esc, or anything that takes it off the screen.
//
// Over everything (z-[90], above the editor and the viewers), and in the way:
// a press anywhere but the card does nothing, so the tour cannot be lost by a
// stray click, and nothing behind it changes while it is shown. Keys too:
// → or Enter for Next, ← for Back, Esc to end it — heard first, in the
// capture phase, and kept from the app (a Delete here deletes nothing).
//
// The lit box follows its part of the screen every frame while it is shown,
// so a window resized, a sidebar scrolled or a panel opening never leaves it
// pointing at the wrong place.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { WALKTHROUGH_STEPS, WALKTHROUGH_NUMBERED, placeCard, useWalkthrough } from '../lib/walkthrough.js'
import { setAside, putBack, stageTo, stageDom } from '../lib/walkthroughStage.js'

/** How far the lit box stands off what it lights, in pixels. */
const PAD = 6

/**
 * Is this element there to be shown: laid out, not hidden, not inert (the
 * sidebar while Preview has slid it away). NOT whether it is in the window
 * now — the Tool panel is below the sidebar's fold until it is scrolled to,
 * which arriving at its step does.
 */
function reachable(el) {
  if (!el || el.closest('[inert]')) return false
  const r = el.getBoundingClientRect()
  if (r.width < 2 || r.height < 2) return false
  const st = getComputedStyle(el)
  return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05
}

/** A step's parts of the screen that are there to be shown. */
const partsOf = (step) => (step.targets ?? []).flatMap((sel) => [...document.querySelectorAll(sel)]).filter(reachable)

/** One box round them all, padded and extended, in the window. */
function boxOf(step, els) {
  if (!els.length) return null
  // what is in the window, and nothing to light if none of it is
  const rs = els.map((e) => e.getBoundingClientRect())
    .filter((x) => x.right > 0 && x.bottom > 0 && x.left < innerWidth && x.top < innerHeight)
  if (!rs.length) return null
  const [t, r, b, l] = step.extend ?? [0, 0, 0, 0]
  const box = {
    left: Math.min(...rs.map((x) => x.left)) - PAD - l,
    top: Math.min(...rs.map((x) => x.top)) - PAD - t,
    right: Math.max(...rs.map((x) => x.right)) + PAD + r,
    bottom: Math.max(...rs.map((x) => x.bottom)) + PAD + b,
  }
  return {
    left: Math.max(2, box.left), top: Math.max(2, box.top),
    right: Math.min(innerWidth - 2, box.right), bottom: Math.min(innerHeight - 2, box.bottom),
  }
}

const same = (a, b) => (!a && !b) || (a && b && ['left', 'top', 'right', 'bottom', 'x', 'y'].every((k) => Math.round(a[k] ?? 0) === Math.round(b[k] ?? 0)))

export default function Walkthrough() {
  const open = useWalkthrough((s) => s.open)
  return open ? createPortal(<Tour />, document.body) : null
}

function Tour() {
  const step = useWalkthrough((s) => s.step)
  const dir = useWalkthrough((s) => s.dir)
  const { close, goTo } = useWalkthrough.getState()
  const at = WALKTHROUGH_STEPS[step]
  const total = WALKTHROUGH_STEPS.length
  const card = useRef(null)
  const [box, setBox] = useState(null)
  const [pos, setPos] = useState(null)

  const move = (d) => {
    const to = step + d
    if (to >= total) { close(); return }
    if (to >= 0) goTo(to, d)
  }
  const last = step === total - 1

  // The user's work out of the way while the tour is open, and back after.
  useLayoutEffect(() => {
    setAside()
    return () => putBack()
  }, [])

  // ARRIVING: the app put in the step's stage; once that is drawn, what only
  // the page can do; then its part of the screen found — brought into view,
  // or, not there after all, passed over the way the tour was going.
  useLayoutEffect(() => {
    stageTo(at.stage)
    let alive = true
    const frames = (n, fn) => (n ? requestAnimationFrame(() => alive && frames(n - 1, fn)) : fn())
    frames(2, () => {
      stageDom(at.stage)
      frames(3, () => {
        if (!at.targets) return
        const els = partsOf(at)
        if (els.length) { els[0].scrollIntoView({ block: 'nearest', inline: 'nearest' }); return }
        const to = step + dir
        if (to >= total) close()
        else if (to >= 0) goTo(to, dir)
      })
    })
    return () => { alive = false }
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // FOLLOWING it, every frame, and the card with it.
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const b = at.targets ? boxOf(at, partsOf(at)) : null
      setBox((was) => (same(was, b) ? was : b))
      const c = card.current
      if (c) {
        const p = placeCard(b, { width: c.offsetWidth, height: c.offsetHeight }, { width: innerWidth, height: innerHeight }, at.place)
        setPos((was) => (same(was, p) ? was : p))
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // The card takes the keyboard as each step arrives — once it is placed: it is
  // hidden until then, and a hidden element cannot take it.
  useEffect(() => { if (pos) card.current?.focus({ preventScroll: true }) }, [step, !!pos]) // eslint-disable-line react-hooks/exhaustive-deps

  // KEYS, first and only here.
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return }
      if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target === card.current)) { e.preventDefault(); e.stopPropagation(); move(1); return }
      if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); move(-1); return }
      // Tab goes round the card's buttons, and no other key reaches the app
      if (e.key === 'Tab' && card.current) {
        const btns = [...card.current.querySelectorAll('button:not([disabled])')]
        if (btns.length) {
          const i = btns.indexOf(document.activeElement)
          e.preventDefault()
          btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus()
        }
      }
      e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })

  const stop = (e) => { e.stopPropagation(); e.preventDefault() }
  const scrim = 'hsl(var(--scrim) / 0.55)'

  return (
    <div data-walkthrough-overlay={at.id} className="fixed inset-0 z-[90]" onPointerDown={stop} onMouseDown={stop} onClick={stop} onWheel={stop}>
      {box ? (
        <div
          data-walkthrough-spot
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg ring-2 ring-accent transition-all duration-300 ease-out motion-reduce:transition-none"
          style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top, boxShadow: `0 0 0 9999px ${scrim}` }}
        />
      ) : (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: scrim }} />
      )}

      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="walkthrough-title"
        aria-describedby="walkthrough-body"
        tabIndex={-1}
        data-walkthrough-card={pos?.side ?? 'middle'}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className={`absolute w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface p-4 shadow-2xl outline-none transition-[left,top] duration-300 ease-out motion-reduce:transition-none ${pos ? '' : 'invisible'}`}
        style={{ left: pos?.x ?? 0, top: pos?.y ?? 0 }}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {/* "Step 1 of 8" for the review's eight numbered steps; Welcome
                and the last card are the tour's own, not steps of it. */}
            <div data-walkthrough-count className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
              {at.n ? `Step ${at.n} of ${WALKTHROUGH_NUMBERED}` : 'Walkthrough'}
            </div>
            <h2 id="walkthrough-title" className="mt-1 font-display text-[15px] font-semibold leading-snug text-txt">{at.title}</h2>
          </div>
          <button
            type="button"
            data-walkthrough-close
            onClick={close}
            aria-label="End the walkthrough"
            title="End the walkthrough (Esc)"
            className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[17px] leading-none text-txt-3 transition-colors hover:bg-fill-2 hover:text-txt"
          >
            &times;
          </button>
        </div>
        <p id="walkthrough-body" className="mt-1.5 text-[12.5px] leading-relaxed text-txt-2">{at.body}</p>

        <div className="mt-3.5 flex items-center gap-2">
          {/* where the tour is: a bar, filled as far as this step */}
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-fill-2" aria-hidden="true" data-walkthrough-progress>
            <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${((step + 1) / total) * 100}%` }} />
          </div>
          <button
            type="button"
            data-walkthrough-back
            onClick={() => move(-1)}
            disabled={step === 0}
            className="h-8 rounded-md border border-line px-3 text-[12px] font-medium text-txt-2 transition-colors hover:bg-fill hover:text-txt disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
          >
            Back
          </button>
          <button
            type="button"
            data-walkthrough-next
            onClick={() => (last ? close() : move(1))}
            className="h-8 rounded-md bg-accent px-4 text-[12px] font-semibold text-on-accent transition-colors hover:bg-accent-600"
          >
            {last ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
