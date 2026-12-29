// EVERY CLOUD SERIES DESIGN, IN EVERY COLOURWAY, ON ONE SCREEN.
//
// Asked for as: "For the Cloud Series as well, keep the 'view in detail' CTA" —
// the button the tiles' Range field has (see TileRangeViewer), on the cloud's
// Series field. It works the way that one does:
//   - every design, one after the other in ONE SCROLL, with the designs listed
//     down the left to jump to one;
//   - a pick is made at once — the form and the ceiling behind show it — and
//     the viewer STAYS OPEN until Done, so a colourway can be tried against
//     the room and another tried after it;
//   - Escape, the × and a click outside close it too.
//
// The pictures are of the cloud's OWN shape, as the sidebar's design chips
// are: the four shapes of a design are one artwork cut to four outlines, and
// the shape is already chosen. They are the build's 480 px previews, taken
// before the bleed so the outline is the panel's (see seriesPreviewUrl), over
// the sidebar's thumbnail while they load.
//
// A pick is the same change the sidebar's own two controls make — one code,
// "CL-03_Green", for the design and the colour together — through the same
// onChange, so a placed cloud and the brush take it alike.
//
// DOWNLOADS, as the tiles' viewer has them: Download beside the × once a
// design is chosen — its full-size artwork in this shape, "CL-03_hexagon_
// Green.jpg" — and Download all by each design's title, a zip of its every
// colourway in this shape. See lib/download.js and DownloadButton.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  designsFor, coloursFor, seriesSwatchCode, splitSeriesSwatch, seriesThumbUrl, seriesPreviewUrl, seriesHex, seriesDownload,
} from '../lib/cloudSeries.js'
import DownloadButton from './DownloadButton.jsx'
// the chosen card a little bigger, as in the tiles' viewer
import { CHOSEN_CARD } from './viewerCards.js'

/** One panel's picture on the white it was drawn on: the preview, over the thumbnail. */
function PanelPicture({ design, shape, colour }) {
  const [broken, setBroken] = useState(false)
  const src = seriesPreviewUrl(design, shape, colour)
  const thumb = seriesThumbUrl(design, shape, colour)
  return (
    <span
      className="absolute inset-0 block bg-white p-3"
      style={thumb
        // in the padding's box, so it sits exactly where the preview lands
        ? { backgroundImage: `url(${thumb})`, backgroundSize: 'contain', backgroundPosition: 'center', backgroundRepeat: 'no-repeat', backgroundOrigin: 'content-box' }
        : { background: seriesHex(design, shape, colour) ?? '#888' }}
    >
      {src && !broken && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
          // object-contain: the four shapes are four aspect ratios, and a
          // hexagon cropped to a square is cropped of the thing that says so.
          className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      )}
    </span>
  )
}

/** The tick on a chosen card. */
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

export default function CloudSeriesViewer({ shape, shapeLabel, size, colour, onPick, onClose }) {
  const dialog = useRef(null)
  const scroller = useRef(null)
  const pressed = useRef(false)
  const current = splitSeriesSwatch(colour)
  const designs = designsFor(shape).map((d) => ({ design: d, colours: coloursFor(d, shape) }))
  const [inView, setInView] = useState(current?.design ?? designs[0]?.design ?? null)

  // Opens AT the design chosen, so what is on the ceiling is what is on screen.
  useLayoutEffect(() => {
    const box = scroller.current
    const at = current?.design && box?.querySelector(`[data-series-section="${CSS.escape(current.design)}"]`)
    if (at) box.scrollTop = at.offsetTop - box.offsetTop - 16
    dialog.current?.focus({ preventScroll: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ESCAPE CLOSES THIS, and only this — heard ahead of the app's own Escape,
  // which would close the editor behind. Every other key stops here too, so
  // Delete on a focused card cannot delete the cloud being edited.
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (!dialog.current?.contains(e.target)) e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  // The design at the top of the scroll is the one lit on the list.
  const onScroll = () => {
    const box = scroller.current
    if (!box) return
    let at = null
    for (const s of box.querySelectorAll('[data-series-section]')) {
      if (s.offsetTop - box.offsetTop - box.scrollTop <= 48) at = s.dataset.seriesSection
    }
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) {
      at = box.querySelector('[data-series-section]:last-of-type')?.dataset.seriesSection ?? at
    }
    setInView(at ?? designs[0]?.design ?? null)
  }
  const jump = (design) => {
    const box = scroller.current
    const at = box?.querySelector(`[data-series-section="${CSS.escape(design)}"]`)
    if (!at) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.scrollTo({ top: at.offsetTop - box.offsetTop - 16, behavior: still ? 'auto' : 'smooth' })
    setInView(design)
  }

  // Tab goes round the viewer and not out of it, into the page behind.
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

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  // the chosen design's file in this shape; a design's every colourway
  const chosenFile = current ? seriesDownload(current.design, shape, current.colour) : null
  const designFiles = (design, colours) => colours.map((c) => seriesDownload(design, shape, c)).filter(Boolean)

  return createPortal(
    <div
      data-series-viewer
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/40 p-4 sm:p-6"
      // React bubbles out of a portal to the page behind it, and the sidebar's
      // form would read a pick here as a choice in its Series step.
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
        aria-labelledby="series-viewer-title"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex h-full max-h-[880px] w-full max-w-[1200px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-start gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 id="series-viewer-title" className="font-display text-[16px] font-semibold text-txt">
              Geometric Clouds
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-txt-3">
              {[shapeLabel, size ? `${size} mm` : null].filter(Boolean).join(' · ')}
              {' — '}every design in every colourway, printed on the face. Click one to choose it.
            </p>
          </div>
          {chosenFile && (
            <DownloadButton
              look="bar"
              data-series-download
              files={[chosenFile]}
              label="Download"
              what={`Download ${current.design} ${current.colour}${shapeLabel ? `, ${shapeLabel.toLowerCase()}` : ''}: the full-size artwork`}
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the Geometric Clouds viewer"
            title="Close (Esc)"
            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[18px] leading-none text-txt-3 transition-colors hover:bg-fill-2 hover:text-txt"
          >
            &times;
          </button>
        </header>

        <div className="flex min-h-0 flex-1">
          <nav aria-label="Designs" className="hidden w-52 shrink-0 overflow-y-auto border-r border-line-soft p-2 sm:block">
            {designs.map(({ design, colours }) => (
              <button
                key={design}
                type="button"
                data-series-jump={design}
                aria-current={inView === design ? 'true' : undefined}
                onClick={() => jump(design)}
                className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                  inView === design ? 'bg-fill-2' : 'hover:bg-fill'}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-txt">{design}</span>
                  <span className="block truncate text-[10px] text-txt-3">{plural(colours.length, 'colourway', 'colourways')}</span>
                </span>
                {current?.design === design && (
                  <span aria-label="chosen" title="Chosen" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                )}
              </button>
            ))}
          </nav>

          <div ref={scroller} onScroll={onScroll} className="min-w-0 flex-1 overflow-y-auto px-5 pb-8 pt-4 sm:px-6">
            {designs.map(({ design, colours }) => (
              <section
                key={design}
                data-series-section={design}
                aria-labelledby={`series-${design}`}
                className="border-b border-line-soft py-5 first:pt-1 last:border-b-0"
              >
                <header className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 id={`series-${design}`} className="font-display text-[15px] font-semibold text-txt">{design}</h3>
                  {current?.design === design && (
                    <span className="rounded-full bg-accent/15 px-2 py-px text-[10px] font-semibold text-accent">Chosen</span>
                  )}
                  <span className="ml-auto text-[11px] tabular-nums text-txt-3">{plural(colours.length, 'colourway', 'colourways')}</span>
                  {designFiles(design, colours).length > 0 && (
                    <DownloadButton
                      data-series-download-all={design}
                      files={designFiles(design, colours)}
                      zipName={`${design}${shapeLabel ? ` - ${shapeLabel}` : shape ? ` - ${shape}` : ''}`}
                      label="Download all"
                      what={`Download all of ${design}${shapeLabel ? `, ${shapeLabel.toLowerCase()}` : ''}: ${designFiles(design, colours).length} full-size colourways as a zip`}
                    />
                  )}
                </header>
                <div className="grid gap-x-4 gap-y-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                  {colours.map((c) => {
                    const code = seriesSwatchCode(design, c)
                    const chosen = colour === code
                    return (
                      <button
                        key={c}
                        type="button"
                        data-series-face={code}
                        aria-pressed={chosen}
                        title={`${design} ${c}`}
                        onClick={() => onPick(code)}
                        className={`group flex min-w-0 flex-col gap-1.5 text-left transition-transform duration-200 ease-out ${chosen ? CHOSEN_CARD : ''}`}
                      >
                        <span
                          className={`relative block aspect-square w-full overflow-hidden rounded-md ring-offset-2 ring-offset-surface transition ${
                            chosen ? 'ring-2 ring-accent' : 'ring-1 ring-line group-hover:ring-line-strong'}`}
                        >
                          <PanelPicture design={design} shape={shape} colour={c} />
                          {chosen && <Tick />}
                        </span>
                        <span className={`truncate text-[11px] ${chosen ? 'font-medium text-txt' : 'text-txt-2'}`}>{c}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
            {!designs.length && (
              <p className="text-[12px] text-txt-3">Geometric Clouds artwork has not loaded.</p>
            )}
          </div>
        </div>

        <footer className="flex items-center gap-3 border-t border-line-soft px-5 py-3">
          <p data-series-chosen className="min-w-0 flex-1 truncate text-[12px] text-txt-2">
            {current
              ? <>Chosen: <span className="font-medium text-txt">{current.design}</span> · {current.colour}</>
              : 'No design chosen yet'}
          </p>
          <button
            type="button"
            data-series-done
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
