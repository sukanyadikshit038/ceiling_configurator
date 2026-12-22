// EVERY FINISH OF A SERIES, BIG, ON ONE SCREEN — the "View in detail" for the
// colour and fabric pickers that had none.
//
// Asked for: "we want a view in detail modal for every product". The tiles had
// one (TileRangeViewer), the Cloud Series had one (CloudSeriesViewer), and
// Statement Solution had one, the Fly's and the Pebble's (StatementViewer). The
// rest picked from rows of small swatches with nothing bigger to look at: the
// baffles' finishes (VMT's Wood Classic, the Blade's Coloured HD PET), Designer
// Textiles wherever they are offered (clouds, fabric tiles — TextileColourPicker),
// and the Fly's and the Pebble's own colours. This is theirs: one viewer, given
// the finishes as groups of cards.
//
// It works as the other viewers do: a pick is made at once — the form and the
// ceiling behind show it — and the viewer stays open until Done, the ×, Escape
// or a click outside. It opens scrolled to the finish chosen.

import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CHOSEN_CARD } from './viewerCards.js'

/**
 * The "View in detail" button, with a line beside it saying what it shows. The
 * click goes no further: in the sidebar's form a button in a step is a choice,
 * and this one only opens the viewer.
 */
export function DetailButton({ hint, onOpen, name = 'finish' }) {
  return (
    <div className="mt-1.5 flex items-center justify-between gap-2">
      <span data-finish-hint={name} className="min-w-0 text-[11px] leading-snug text-txt-3">{hint}</span>
      <button
        type="button"
        data-finish-detail={name}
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

/**
 * `groups`: [{ id, label, items: [{ code, name, sub?, style }] }] — `style` is
 * the card's face, the same background its swatch wears (a colour, a photo, a
 * fade). `value`: the code chosen. `onPick(code, item)`: a card clicked.
 */
export default function FinishViewer({ kind, title, subtitle, groups, value, onPick, onClose }) {
  const dialog = useRef(null)
  const scroller = useRef(null)
  const pressed = useRef(false)
  const all = groups.flatMap((g) => g.items)
  const chosen = all.find((it) => it.code === value) ?? null

  // Opens AT the finish chosen, so what the set wears is what is on screen.
  useLayoutEffect(() => {
    const box = scroller.current
    const at = value != null && box?.querySelector(`[data-finish-card="${CSS.escape(String(value))}"]`)
    // room above it for its group's heading, when it is in the group's first row
    if (at) box.scrollTop = at.offsetTop - box.offsetTop - 48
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
    const btns = [...dialog.current.querySelectorAll('button:not([disabled])')]
    if (!btns.length) return
    const first = btns[0]
    const last = btns[btns.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
      e.preventDefault(); last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus()
    }
  }

  return createPortal(
    <div
      data-finish-viewer={kind}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/40 p-4 sm:p-6"
      // React bubbles out of a portal to the page behind it, and the sidebar's
      // form would read a pick here as a choice in its step.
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
        aria-labelledby="finish-viewer-title"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex h-full max-h-[880px] w-full max-w-[1200px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-start gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 id="finish-viewer-title" className="font-display text-[16px] font-semibold text-txt">{title}</h2>
            <p className="mt-0.5 truncate text-[12px] text-txt-3">{subtitle ?? 'Click any finish to select it.'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the viewer"
            title="Close (Esc)"
            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[18px] leading-none text-txt-3 transition-colors hover:bg-fill-2 hover:text-txt"
          >
            &times;
          </button>
        </header>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-4 sm:px-6">
          {groups.map((g) => (
            <section key={g.id} data-finish-group={g.id} className="mb-6 last:mb-0">
              {groups.length > 1 && (
                <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-txt-3">
                  {g.label} <span className="font-normal normal-case tracking-normal">· {g.items.length}</span>
                </h3>
              )}
              <div className="grid gap-x-4 gap-y-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))' }}>
                {g.items.map((it) => {
                  const on = it.code === value
                  return (
                    <button
                      key={it.code}
                      type="button"
                      data-finish-card={it.code}
                      aria-pressed={on}
                      title={[it.name, it.sub].filter(Boolean).join(' · ')}
                      onClick={() => onPick(it.code, it)}
                      className={`group flex min-w-0 flex-col gap-1.5 text-left transition-transform duration-200 ease-out ${on ? CHOSEN_CARD : ''}`}
                    >
                      <span
                        className={`relative block aspect-square w-full overflow-hidden rounded-md ring-offset-2 ring-offset-surface transition ${
                          on ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-line-strong'}`}
                        style={it.style}
                        // a Designer Textile: its close-up when ready (TextileCloseups)
                        data-textile-close={it.textile ?? undefined}
                      >
                        {on && <Tick />}
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate text-[12px] ${on ? 'font-semibold text-txt' : 'font-medium text-txt'}`}>{it.name}</span>
                        {it.sub && <span className="block truncate text-[10px] text-txt-3">{it.sub}</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
          {!all.length && <p className="text-[12px] text-txt-3">Nothing to show yet — its finishes have not loaded.</p>}
        </div>

        <footer className="flex items-center gap-3 border-t border-line-soft px-5 py-3">
          <p data-finish-chosen className="min-w-0 flex-1 truncate text-[12px] text-txt-2">
            {chosen
              ? <>Chosen: <span className="font-medium text-txt">{chosen.name}</span>{chosen.sub ? ` · ${chosen.sub}` : ''}</>
              : 'Nothing chosen yet'}
          </p>
          <button
            type="button"
            data-finish-done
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
