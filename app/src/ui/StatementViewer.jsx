// EVERY STATEMENT SOLUTION DESIGN, SEEN FROM BELOW, ON ONE SCREEN.
//
// Asked for: "Statement solutions need a view in detail where each has a
// pictorial reference of it shown of what the statement solution would look
// like in the bottom view". The Preset field's swatches split each design into
// its textures; they do not say how the textures fall on the wings or pebbles.
// This does: each preset as one Fly or Pebble in that design, seen from
// straight below as the room sees it.
//
// PICTURES SAVED ONCE, NOT DRAWN HERE: "in fly and pebble, instead of drawing
// in real time for statement solutions just take pics. save in device in
// appropriate folder and use it." They were rendered in the browser as this
// opened (lib/statementShots); now scripts/shoot-statements.mjs takes them
// once with that same renderer and saves them under
// assets/previews/statement/, and this only loads them — see
// lib/statementPictures.
//
// It works as the other "View in detail" viewers do (CloudSeriesViewer,
// TileRangeViewer): a pick is made at once — the form and the ceiling behind
// show it — and the viewer stays open until Done, the ×, Escape or a click
// outside.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { statementPictureUrl } from '../lib/statementPictures.js'
import { PresetCompartments } from './PresetCards.jsx'
import { presetCompartments } from '../lib/presetSwatch.js'
import { CHOSEN_CARD } from './viewerCards.js'

/**
 * The Preset field's "View in detail", as the Cloud Series' and the tiles'
 * Range field have it. The click goes no further: in the sidebar's form a
 * button in a step is a choice, and this one only opens the viewer.
 */
export function StatementDetailButton({ count, onOpen }) {
  return (
    <div className="mt-1.5 flex items-center justify-between gap-2">
      <span data-statement-hint className="min-w-0 text-[11px] leading-snug text-txt-3">
        {count} design{count === 1 ? '' : 's'}, each seen from below
      </span>
      <button
        type="button"
        data-statement-detail
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); onOpen() }}
        className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-line px-2 text-[11px] font-medium text-txt-2 transition-colors hover:bg-fill hover:text-txt"
      >
        <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
          <rect x="1.5" y="1.5" width="3.6" height="3.6" rx="0.6" />
          <rect x="6.9" y="1.5" width="3.6" height="3.6" rx="0.6" />
          <rect x="1.5" y="6.9" width="3.6" height="3.6" rx="0.6" />
          <rect x="6.9" y="6.9" width="3.6" height="3.6" rx="0.6" />
        </svg>
        View in detail
      </button>
    </div>
  )
}

/** The tick on the chosen card. */
function Tick() {
  return (
    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent shadow">
      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 6.2 5 8.6l4.5-5" />
      </svg>
    </span>
  )
}

/** One design from below: its picture, saved once (lib/statementPictures). */
// WHILE IT LOADS, a pulsing tile — a few kilobytes, so hardly ever seen. A
// design with no picture saved (one added since they were taken: run
// scripts/shoot-statements.mjs) shows its textures instead, and says so.
function BelowPicture({ type, id, codes, name }) {
  const [state, setState] = useState('loading') // 'loading' | 'ready' | 'failed'
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-surface">
      {state !== 'failed' && (
        <img
          src={statementPictureUrl(type, id)}
          alt={`${name}, seen from below`}
          draggable={false}
          data-statement-picture
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
          className={`h-full w-full object-contain transition duration-300 ease-out group-hover:scale-[1.03] ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {state === 'failed' && (
        <span className="flex flex-col items-center gap-2" data-statement-failed>
          <span className="block h-14 w-14 overflow-hidden rounded-md ring-1 ring-line">
            <PresetCompartments codes={codes} />
          </span>
          <span className="text-[10px] text-txt-3">Picture not available — its textures shown</span>
        </span>
      )}
      {state === 'loading' && <span className="absolute inset-0 animate-pulse bg-fill-2" aria-hidden="true" data-statement-waiting />}
    </span>
  )
}

/**
 * `type` 'fly' or 'pebble'; `presets` the designs offered; `value` the one
 * chosen; `nameOf`, `metaOf`
 * and `codesOf` what a card says and its textures; `onPick(id)`; `onClose`.
 */
export default function StatementViewer({ type, label, presets, value, nameOf, metaOf, codesOf, onPick, onClose }) {
  const dialog = useRef(null)
  const scroller = useRef(null)
  const pressed = useRef(false)
  const chosen = presets.find((p) => p.id === value) ?? null

  // Opens AT the design chosen.
  useLayoutEffect(() => {
    const at = value && scroller.current?.querySelector(`[data-statement-card="${CSS.escape(value)}"]`)
    if (at) at.scrollIntoView({ block: 'center' })
    dialog.current?.focus({ preventScroll: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ESCAPE CLOSES THIS, and only this, ahead of the app's own Escape. Every
  // other key stops here too, so Delete on a focused card deletes nothing.
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (!dialog.current?.contains(e.target)) e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  // Tab goes round the viewer and not out of it.
  const onKeyDown = (e) => {
    e.stopPropagation()
    if (e.key !== 'Tab') return
    const all = [...dialog.current.querySelectorAll('button:not([disabled])')]
    if (!all.length) return
    const first = all[0]
    const last = all[all.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
      e.preventDefault(); last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus()
    }
  }

  const textures = (codes) => {
    const n = presetCompartments(codes).length
    return `${n} texture${n === 1 ? '' : 's'}`
  }

  return createPortal(
    <div
      data-statement-viewer={type}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/40 p-4 sm:p-6"
      // React bubbles out of a portal to the page behind it, and the sidebar's
      // form would read a pick here as a choice in its Preset step.
      onClick={(e) => {
        e.stopPropagation()
        if (pressed.current && e.target === e.currentTarget) onClose()
        pressed.current = false
      }}
      onPointerDown={(e) => { e.stopPropagation(); pressed.current = e.target === e.currentTarget }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="statement-viewer-title"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex h-full max-h-[880px] w-full max-w-[1200px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-start gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 id="statement-viewer-title" className="font-display text-[16px] font-semibold text-txt">
              Statement Solution — {label}
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-txt-3">
              Every design as it hangs, seen from below as the room sees it. Click one to choose it.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the Statement Solution viewer"
            title="Close (Esc)"
            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[18px] leading-none text-txt-3 transition-colors hover:bg-fill-2 hover:text-txt"
          >
            &times;
          </button>
        </header>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-4 sm:px-6">
          <div className="grid gap-x-5 gap-y-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {presets.map((preset) => {
              const on = preset.id === value
              const codes = codesOf(preset)
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-statement-card={preset.id}
                  aria-pressed={on}
                  title={nameOf(preset)}
                  onClick={() => onPick(preset.id)}
                  className={`group flex min-w-0 flex-col gap-1.5 text-left transition-transform duration-200 ease-out ${on ? CHOSEN_CARD : ''}`}
                >
                  <span
                    className={`relative block aspect-[4/3] w-full overflow-hidden rounded-md ring-offset-2 ring-offset-surface transition ${
                      on ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-line-strong'}`}
                  >
                    <BelowPicture type={type} id={preset.id} codes={codes} name={nameOf(preset)} />
                    {on && <Tick />}
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="block h-5 w-5 shrink-0 overflow-hidden rounded ring-1 ring-line" aria-hidden="true">
                      <PresetCompartments codes={codes} />
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-[12px] ${on ? 'font-semibold text-txt' : 'font-medium text-txt'}`}>{nameOf(preset)}</span>
                      <span className="block truncate text-[10px] text-txt-3">{metaOf(preset)} · {textures(codes)}</span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          {!presets.length && <p className="text-[12px] text-txt-3">No Statement Solution designs have loaded.</p>}
        </div>

        <footer className="flex items-center gap-3 border-t border-line-soft px-5 py-3">
          <p data-statement-chosen className="min-w-0 flex-1 truncate text-[12px] text-txt-2">
            {chosen ? <>Chosen: <span className="font-medium text-txt">{nameOf(chosen)}</span> · {metaOf(chosen)}</> : 'No design chosen yet'}
          </p>
          <button
            type="button"
            data-statement-done
            onClick={onClose}
            className="h-8 rounded-md bg-accent px-4 text-[12px] font-semibold text-on-accent transition-colors hover:bg-accent-600"
          >
            Done
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
