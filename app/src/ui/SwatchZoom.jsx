// A ZOOMED-IN LOOK AT A SWATCH, ON HOVER: "when we hover over colors or
// prints a zoomed in pop on hover should appear on it".
//
// One for the whole app, mounted once (App), rather than one per picker: there
// are a dozen pickers — the baffles' finishes, Colour Core, Designer Textile,
// the clouds' colours and designs, the tiles' veneers, perforations and prints,
// the Fly's and the Pebble's colours, the Statement Solution designs — and a
// popup written into each would be a dozen popups to keep alike.
//
// WHAT IS ZOOMABLE says so with a class, ZOOM_CLASS. The shared swatch classes
// (SWATCH, WIDE_SWATCH in bits) carry it, so every swatch built on them is
// zoomable as it stands; the few drawn otherwise (a tile set's four panels,
// the clouds' design pictures) carry it themselves.
//
// WHAT IT SHOWS is the swatch itself, bigger: a copy of the hovered element —
// its colour, its gradient, its picture, the compartments of a design — so a
// swatch needs no second description of how it looks. Where a sharper picture
// exists than the thumbnail the swatch wears (a tile's built preview, a Cloud
// Series design's 480 px picture), the swatch names it in `data-zoom-src` and
// it is laid over the copy once loaded. Under it, the swatch's name: its
// `data-zoom-label`, else its title (which is hidden while the pop is up, so
// the browser's own tooltip does not sit on top of it).
//
// It never gets in the way: no pointer events, gone on the next press, key,
// scroll or wheel, and not for a touch, where hover means nothing.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** The class that makes an element zoomable on hover. */
export const ZOOM_CLASS = 'swatch-zoom'
/** The picture's side, in px; a 2:1 swatch is this high and twice as wide. */
export const ZOOM_PX = 184
/** How long the pointer rests before it shows, in ms — passing over a row of swatches shows nothing. */
export const ZOOM_DELAY_MS = 140
const GAP = 10
const MARGIN = 8
const LABEL_H = 34

/**
 * Where the pop goes, in client px: beside the swatch — to its right where
 * there is room, else to its left — level with its middle, kept on screen.
 */
export function zoomPlacement(rect, w, h, vw, vh) {
  let left = rect.right + GAP
  if (left + w > vw - MARGIN) left = rect.left - GAP - w
  left = Math.max(MARGIN, Math.min(left, vw - MARGIN - w))
  let top = rect.top + rect.height / 2 - h / 2
  top = Math.max(MARGIN, Math.min(top, vh - MARGIN - h))
  return { left, top }
}

/** A copy of a swatch to show big: no ring, no ids or data attributes, filling its box. */
function copyOf(el) {
  const copy = el.cloneNode(true)
  const strip = (n) => {
    if (n.nodeType !== 1) return
    n.removeAttribute('id')
    n.removeAttribute('title')
    for (const a of [...n.attributes]) if (a.name.startsWith('data-') || a.name.startsWith('aria-')) n.removeAttribute(a.name)
    for (const c of n.children) strip(c)
  }
  strip(copy)
  copy.className = String(copy.className ?? '')
    .split(/\s+/).filter((c) => c && c !== ZOOM_CLASS && !/^(ring|ring-offset|hover:|focus|focus-visible:|aspect-|w-|h-|p-|m-|transition)/.test(c)).join(' ')
  copy.style.width = '100%'
  copy.style.height = '100%'
  copy.style.display = 'block'
  copy.style.margin = '0'
  copy.style.borderRadius = '10px'
  copy.style.transform = 'none'
  return copy
}

export default function SwatchZoom() {
  const [shown, setShown] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const box = useRef(null)
  const copy = useRef(null)

  useEffect(() => {
    let timer = null
    let current = null
    let stashed = null
    const hide = () => {
      clearTimeout(timer)
      timer = null
      if (current && stashed != null && !current.hasAttribute('title')) current.setAttribute('title', stashed)
      current = null
      stashed = null
      copy.current = null
      setShown(null)
    }
    const over = (e) => {
      if (e.pointerType === 'touch') return
      const el = e.target?.closest?.(`.${ZOOM_CLASS}`)
      if (!el || el === current) return
      // a swatch with a name — not a field's empty placeholders, which wear
      // the swatch's shape while it waits for its answer above
      if (!el.hasAttribute('title') && !el.hasAttribute('aria-label') && !el.hasAttribute('data-zoom-label')) return
      hide()
      current = el
      timer = setTimeout(() => {
        if (current !== el || !el.isConnected) return
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) return
        const label = el.getAttribute('data-zoom-label') ?? el.getAttribute('title') ?? el.getAttribute('aria-label') ?? ''
        stashed = el.getAttribute('title')
        if (stashed != null) el.removeAttribute('title')
        const wide = r.width > r.height * 1.4
        copy.current = copyOf(el)
        setLoaded(false)
        setShown({
          rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
          w: wide ? ZOOM_PX * 2 : ZOOM_PX,
          h: ZOOM_PX,
          label,
          src: el.getAttribute('data-zoom-src') || null,
          // a picture with a shape on white — a cloud design — is fitted, not cropped
          fit: el.getAttribute('data-zoom-fit') === 'contain' ? 'object-contain' : 'object-cover',
        })
      }, ZOOM_DELAY_MS)
    }
    const out = (e) => {
      if (!current) return
      const to = e.relatedTarget
      if (to && current.contains(to)) return
      hide()
    }
    document.addEventListener('pointerover', over, true)
    document.addEventListener('pointerout', out, true)
    for (const t of ['pointerdown', 'keydown', 'wheel', 'scroll']) window.addEventListener(t, hide, true)
    return () => {
      hide()
      document.removeEventListener('pointerover', over, true)
      document.removeEventListener('pointerout', out, true)
      for (const t of ['pointerdown', 'keydown', 'wheel', 'scroll']) window.removeEventListener(t, hide, true)
    }
  }, [])

  // the copy goes into the box once it is on screen
  useLayoutEffect(() => {
    if (shown && box.current && copy.current) box.current.replaceChildren(copy.current)
  }, [shown])

  if (!shown) return null
  const at = zoomPlacement(shown.rect, shown.w, shown.h + LABEL_H, window.innerWidth, window.innerHeight)
  return createPortal(
    <div
      data-swatch-zoom
      aria-hidden="true"
      className="pointer-events-none fixed z-[95] rounded-xl border border-line bg-surface p-1.5 shadow-2xl"
      style={{ left: at.left, top: at.top, width: shown.w + 12 }}
    >
      <div className="relative overflow-hidden rounded-[10px] bg-fill" style={{ width: shown.w, height: shown.h }}>
        <div ref={box} data-swatch-zoom-copy className="absolute inset-0" />
        {shown.src && (
          <img
            src={shown.src}
            alt=""
            data-swatch-zoom-src
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(false)}
            className={`absolute inset-0 h-full w-full ${shown.fit} transition-opacity duration-150 ${loaded ? 'opacity-100 bg-white' : 'opacity-0'}`}
          />
        )}
      </div>
      {shown.label && (
        <p data-swatch-zoom-label className="mt-1 line-clamp-2 whitespace-pre-line px-0.5 text-[11px] leading-[14px] text-txt-2">
          {shown.label}
        </p>
      )}
    </div>,
    document.body,
  )
}
