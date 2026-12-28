// The bill of materials as tiles over the canvas: the totals in its top-left
// corner, the lines in its bottom-left.
//
// Asked for: "we want the BOM information to be displayed as info tiles on the
// left bottom of the canvas" — the totals and a tile per line, for the WHOLE
// ceiling, always on screen, with a way to hide them. A summary: the full
// line-by-line schedule, by zone, stays in the editor's Schedule / BOM tab.
//
// TWO CORNERS. The totals — Units, Ceiling, Covered, and Baffle run with
// baffles — are in the canvas's TOP-left corner, asked for as "shift the
// units... etc thing up there"; the lines stay in the bottom-left, scrolling
// once they reach the height they are allowed. The hide button went up with
// the totals and still hides both: hidden, one small pill is left where the
// button was, so they are found again where they went.
//
// A LINE IS A BUTTON. Asked for: "when I click on any one of info tiles, all
// the ones related to it get highlighted". Clicking one lights exactly what it
// counts in the scene — the tiles of a block, the fins of a run, the whole of a
// cloud — in amber, without touching the selection. Clicking it again, Escape,
// or a click on the canvas puts it out; clicking another line moves it there.
//
// Only the tiles take the pointer. The space around and between them is the
// ceiling's, so a click or a drag there still reaches the scene.
//
// COMPACT, after "they are taking too much space": every tile is one 24 px
// line — a chip, not a card. A line says its swatch, its finish and its count;
// the item and its size are in its tooltip, and the full schedule is the
// editor's. The lines stop at three rows and scroll after that, so a busy
// ceiling costs the canvas no more than a quiet one.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useStore } from '../lib/store.js'
import { BOM_HIGHLIGHT } from '../three/Outline.jsx'
import { bomSummary, linesPlace } from '../lib/bom.js'
import { finishName, swatchSpec, swatchCss } from '../lib/swatch.js'
import { groupedMm } from '../lib/units.js'
import { PATTERN_TEX } from '../lib/tiles.js'
import { warmThumbs, thumbFor, subscribeThumbs, thumbVersion } from '../lib/tileThumbs.js'

// Whether they were hidden, per viewer. A convenience only: it can come back
// empty, or throw, and the tiles then simply show.
const KEY = 'univ.bomTiles.hidden'
const readHidden = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const writeHidden = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* fine */ } }

const tile = 'pointer-events-auto rounded-md border border-line bg-surface/90 shadow-sm backdrop-blur-sm'

function Total({ label, value, unit }) {
  return (
    <div data-bom-total={label} className={`${tile} flex h-6 items-center gap-1 px-2`}>
      <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-txt-3">{label}</span>
      <span data-bom-value className="text-[11px] font-bold tabular-nums text-txt">
        {value}
        {unit && <span className="ml-0.5 text-[9px] font-medium text-txt-3">{unit}</span>}
      </span>
    </div>
  )
}

// A tile's face is a picture of the panel — the same one the picker shows —
// rather than the one brown square every tile range used to share.
const faceDir = (face) => (face.printed ? PATTERN_TEX : undefined)

function Line({ row, lit, onPick }) {
  // The finish, without the panel size a tile's label leads with: in front it
  // pushed the code off the end, and the size is in the tooltip.
  const finish = finishName(row).replace(/^\d+×\d+ · /, '')
  const size = `${row.lengthMm}×${row.depthMm}${row.thickness ? `×${row.thickness}` : ''} mm`
  const pic = row.face?.file ? thumbFor(row.face.file, faceDir(row.face)) : null
  return (
    <button
      type="button"
      data-bom-line={row.key}
      aria-pressed={lit}
      onClick={() => onPick(row.key)}
      title={`${row.name} · ${size} · ${finish} · ${row.qty}${row.unit ? ` ${row.unit}` : ''}${lit ? ' — click again to clear' : ' — click to highlight'}`}
      className={`${tile} flex h-6 max-w-[176px] items-center gap-1.5 pl-0.5 pr-2 text-left transition-colors hover:border-txt-3`}
      // Lit in the colour the scene outlines it in, so the two are read as one.
      style={lit ? { borderColor: BOM_HIGHLIGHT, boxShadow: `0 0 0 1px ${BOM_HIGHLIGHT}` } : undefined}
    >
      <i
        data-bom-swatch={pic ? 'picture' : 'colour'}
        className="h-5 w-5 shrink-0 rounded-[3px] ring-1 ring-line"
        style={pic ? { backgroundImage: `url(${pic})`, backgroundSize: 'cover' } : swatchCss(swatchSpec(row))}
      />
      <span className="min-w-0 truncate text-[11px] font-medium text-txt">{finish}</span>
      <span className="shrink-0 text-[11px] font-bold tabular-nums text-txt">
        <span className="text-[9px] font-medium text-txt-3">×</span>{row.qty}
      </span>
    </button>
  )
}

export default function BomTiles() {
  const items = useStore((s) => s.items)
  const room = useStore((s) => s.room())
  const [hidden, setHidden] = useState(readHidden)
  const sum = bomSummary(items, room)
  const litKey = useStore((s) => s.bomHighlight)
  const pick = useStore((s) => s.toggleBomHighlight)
  // Where the preset carousel stands along the bottom of the canvas, or null:
  // the lines sit beside it where it leaves them room, else above it — never
  // under it. See linesPlace.
  const place = linesPlace(useStore((s) => s.presetStrip))
  const clearLit = useStore((s) => s.clearBomHighlight)
  // Hidden, there is no line to show which one is lit, so nothing is.
  const toggle = (v) => { setHidden(v); writeHidden(v); if (v) clearLit() }
  // The panel pictures, asked for and listened to. Above the early return, as
  // every hook must be.
  const faces = sum.chips.map((r) => r.face).filter((f) => f?.file)
  const veneers = faces.filter((f) => !f.printed).map((f) => f.file)
  const artwork = faces.filter((f) => f.printed).map((f) => f.file)
  useEffect(() => {
    warmThumbs(veneers)
    warmThumbs(artwork, PATTERN_TEX)
  }, [veneers.join('|'), artwork.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  useSyncExternalStore(subscribeThumbs, thumbVersion, thumbVersion)

  // A line that is no longer on the schedule — its last tile deleted, its
  // finish changed — is not lit any more, or the next line to take that key
  // would light up by itself.
  const gone = litKey != null && !sum.chips.some((r) => r.key === litKey)
  useEffect(() => { if (gone) clearLit() }, [gone, clearLit])

  // A CLICK on the canvas puts the highlight out; a DRAG does not, because
  // turning the camera to look at what is lit is the point of lighting it.
  useEffect(() => {
    if (litKey == null) return undefined
    let down = null
    // The ceiling's view, not any canvas: turning the live preview's set
    // (BuildPreview) is not a click on the ceiling.
    const onView = (t) => t instanceof HTMLCanvasElement && !!t.closest('[data-scene]')
    const onDown = (e) => { down = onView(e.target) ? { x: e.clientX, y: e.clientY } : null }
    const onUp = (e) => {
      if (down && onView(e.target)
        && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) clearLit()
      down = null
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerup', onUp, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointerup', onUp, true)
    }
  }, [litKey, clearLit])

  if (hidden) {
    return (
      <button
        type="button"
        data-bom-show
        aria-expanded="false"
        onClick={() => toggle(false)}
        title="Show the bill of materials: the overall BOM in the workspace."
        className={`${tile} absolute left-3 top-3 z-[15] flex h-6 items-center gap-1.5 px-2 text-[11px] font-medium text-txt-2 hover:border-accent hover:text-accent`}
      >
        <span className="font-semibold">BOM</span>
        <span className="tabular-nums text-txt-3">{sum.units} {sum.units === 1 ? 'unit' : 'units'}</span>
        <Chevron />
      </button>
    )
  }

  return (
    <>
      {/* The totals, in the TOP-left corner — the same four the Schedule tab
          shows, from the same helper. Baffle run only where there are baffles. */}
      <div
        data-bom-totals
        aria-label="Bill of materials — totals"
        className="pointer-events-none absolute left-3 top-3 z-[15] flex max-w-[calc(100%-24px)] flex-wrap items-stretch gap-1"
      >
        <Total label="Units" value={sum.units} />
        <Total label="Ceiling" value={sum.covered.toFixed(1)} unit="m²" />
        <Total label="Covered" value={sum.coveredPct.toFixed(0)} unit="%" />
        {sum.hasBaffles && <Total label="Total baffle length" value={groupedMm(sum.runM)} unit="mm" />}
        <button
          type="button"
          data-bom-hide
          aria-expanded="true"
          onClick={() => toggle(true)}
          title="Hide the bill of materials"
          aria-label="Hide the bill of materials"
          className={`${tile} flex h-6 w-6 items-center justify-center text-txt-3 hover:border-accent hover:text-accent`}
        >
          <Chevron up />
        </button>
      </div>

      {/* The lines, in the BOTTOM-left corner: three rows of 24 px chips at
          most, then it scrolls. Packed from the TOP: packed from the bottom,
          what overflows goes off the top edge, where no scroll can reach it —
          the first rows of a busy ceiling were simply gone. */}
      <section
        data-bom-tiles
        aria-label="Bill of materials — lines"
        className="pointer-events-none absolute left-3 z-[15] flex w-[min(420px,calc(100%-24px))] flex-col justify-end"
        // 12 px up from the canvas's edge, and only as wide as the room the
        // preset carousel leaves them — or above it, where it leaves too little.
        style={place.width == null ? { bottom: place.bottom } : { bottom: place.bottom, width: place.width }}
      >
        <div data-bom-lines className="flex max-h-[80px] min-h-0 flex-wrap content-start gap-1 overflow-y-auto">
          {/* The schedule's lines, a Pebble's counted by the pebble, by colour —
              see bomChips. */}
          {sum.chips.length ? sum.chips.map((r) => <Line key={r.key} row={r} lit={r.key === litKey} onPick={pick} />) : (
            <div className={`${tile} flex h-6 items-center px-2 text-[11px] text-txt-3`}>Nothing placed yet</div>
          )}
        </div>
      </section>
    </>
  )
}

function Chevron({ up = false }) {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={up ? { transform: 'rotate(180deg)' } : undefined}>
      <path d="M3 4.5 6 7.5l3-3" />
    </svg>
  )
}
