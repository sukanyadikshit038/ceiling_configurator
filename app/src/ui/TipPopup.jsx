// A TIP, NOW AND THEN: a small card over the 3D view's bottom-right corner,
// above the hardware note. Which tip and when are lib/tips's; this shows them.
//
// ONLY WHILE NOTHING ELSE IS GOING ON. A tip falling due while an editor, a
// viewer, the walkthrough, Preview, the product screen or the sign-in box is
// up, or while a set is being dragged, or with the tab out of sight, waits and
// looks again (TIP_RETRY_MS). Nothing about a tip takes a click from the view.
//
// It goes by itself after TIP_SHOWN_MS — not while it is pointed at or has
// the keyboard — and the next is drawn at random from TIP_EVERY_MS after that.
// Next tip shows another now; × puts this one away; Turn tips off stops them
// until the light bulb in the top bar turns them on again.

import { useEffect, useRef } from 'react'
import { useStore } from '../lib/store.js'
import { notePlace } from '../lib/bom.js'
import {
  useTips, pickTip, readSeen, markSeen, nextDelay, tipsBusy,
  FIRST_TIP_MS, TIP_EVERY_MS, TIP_RETRY_MS, TIP_SHOWN_MS,
} from '../lib/tips.js'

export default function TipPopup() {
  const on = useTips((s) => s.on)
  const shown = useTips((s) => s.shown)
  const ask = useTips((s) => s.ask)
  const strip = useStore((s) => s.presetStrip)
  const next = useRef(null) // the wait for the next tip
  const away = useRef(null) // the wait for this one to go
  const held = useRef(false) // pointed at, or has the keyboard
  const wasShown = useRef(false)

  const present = () => {
    const picked = pickTip(useStore.getState().brush.type, readSeen())
    markSeen(picked)
    useTips.getState().show({ tip: picked.tip, kind: picked.kind, label: picked.label, at: Date.now() })
  }
  const tick = () => {
    const t = useTips.getState()
    if (!t.on || t.shown) return
    if (tipsBusy()) { next.current = setTimeout(tick, TIP_RETRY_MS); return }
    present()
  }
  const schedule = (range) => {
    clearTimeout(next.current)
    next.current = setTimeout(tick, nextDelay(range))
  }

  // ON: the first a while after arriving (or after turning them on again with
  // nothing to show at once); OFF: nothing waits.
  useEffect(() => {
    if (on) schedule(FIRST_TIP_MS)
    return () => clearTimeout(next.current)
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps

  // The light bulb turning them on asks for one now — if nothing is in the way.
  useEffect(() => {
    if (!ask || !useTips.getState().on) return
    if (tipsBusy()) schedule([TIP_RETRY_MS, TIP_RETRY_MS])
    else present()
  }, [ask]) // eslint-disable-line react-hooks/exhaustive-deps

  // SHOWN: away by itself after a while, unless held; GONE: the next drawn.
  useEffect(() => {
    clearTimeout(away.current)
    if (shown) {
      wasShown.current = true
      clearTimeout(next.current)
      const go = () => {
        if (held.current) { away.current = setTimeout(go, 2000); return }
        useTips.getState().hide()
      }
      away.current = setTimeout(go, TIP_SHOWN_MS)
    } else if (wasShown.current) {
      wasShown.current = false
      if (useTips.getState().on) schedule(TIP_EVERY_MS)
    }
    return () => clearTimeout(away.current)
  }, [shown]) // eslint-disable-line react-hooks/exhaustive-deps

  // For the browser tests: a tip due now, without the minutes' wait.
  useEffect(() => {
    if (!import.meta.env?.DEV) return undefined
    window.__tipsTick = tick
    return () => { delete window.__tipsTick }
  })

  if (!on || !shown) return null
  const hold = (v) => () => { held.current = v }
  return (
    <div
      key={shown.at}
      data-tip={shown.kind}
      data-tip-id={shown.tip.id}
      role="status"
      aria-live="polite"
      onMouseEnter={hold(true)}
      onMouseLeave={hold(false)}
      onFocus={hold(true)}
      onBlur={hold(false)}
      className="tip-in pointer-events-auto absolute right-3 z-[16] w-[300px] max-w-[calc(100%-24px)] rounded-xl border border-line bg-surface/95 p-3 shadow-lg backdrop-blur-sm"
      style={{ bottom: notePlace(strip) + 40 }}
    >
      <div className="flex items-start gap-2.5">
        {/* a light bulb, in the accent */}
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent" aria-hidden="true">
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 1.8a4.2 4.2 0 0 0-2.4 7.65c.45.32.7.8.7 1.33V11.5h3.4v-.72c0-.53.25-1.01.7-1.33A4.2 4.2 0 0 0 8 1.8Z" />
            <path d="M6.4 13.4h3.2M7 14.9h2" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <div data-tip-label className="text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">{shown.label}</div>
          <p data-tip-text className="mt-0.5 text-[12.5px] leading-relaxed text-txt-2">{shown.tip.text}</p>
          <div className="mt-2 flex items-center gap-3 text-[11px]">
            <button type="button" data-tip-next onClick={present} className="font-medium text-accent hover:underline">
              Next tip
            </button>
            <button type="button" data-tip-off onClick={() => useTips.getState().setOn(false)} className="text-txt-3 transition-colors hover:text-txt">
              Turn tips off
            </button>
          </div>
        </div>
        <button
          type="button"
          data-tip-close
          onClick={() => useTips.getState().hide()}
          aria-label="Close this tip"
          title="Close this tip"
          className="-mr-1 -mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[16px] leading-none text-txt-3 transition-colors hover:bg-fill-2 hover:text-txt"
        >
          &times;
        </button>
      </div>
    </div>
  )
}
