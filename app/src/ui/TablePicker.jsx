// THE X × Y AS A TABLE PICKER, IN A MODAL — "instead of X Y thing, can we
// have something like a table selector? like in word?", then "make it a modal
// … make the default ones fixed, the rows and columns would be the same as the
// quantity … green cells, and red cells if not in real time", and then:
//   1. "when i hover over cells, the modal is kinda shaking";
//   2. "the modal will have two tabs, one is like custom and the other will
//      have options for presets. so lets say the quantity is 16 so it will
//      have options like 1x16, 16x1, 8x2 .. etc. and when we select it, it will
//      also be visually represented in the cells";
//   3. "there should be a confirm button, like we can select cells and they
//      remain at that orientation and then we press confirm and then the modal
//      closes".
//
// In the form, one button: the count as it is ("4 × 3 · 12 clouds") and
// Change…, opening the modal.
//
// NOTHING IN THE MODAL CHANGES SIZE. It is centred on the screen, so any
// change in its height moved all of it, up and down, as the pointer went over
// the squares: the reason under a red count came and went, a line or two of
// it. Now the dialog is one width, and the tab's tools, the line about the
// count and the reason under it each have a fixed height, the reason cut to
// two lines.
//
// THE GRID IS FIXED: `span` squares each way, the quantity where the product
// has one (the tiles') — "the rows and columns will be the same as the
// quantity i told u", so 24 is 24 × 24 and 100 is 100 × 100 — and the limit
// where it has none (pickerSpan in lib/xy.js). It is drawn as a pattern
// (Board). THE MODAL GROWS WITH IT: "make the modal expand if the rows are
// more". The squares are as big as fit the modal's 360 px, down to 15 px;
// a grid bigger than that widens and heightens the modal to show it whole, as
// far as the screen goes. Only a grid bigger than the screen scrolls, in what
// is left of it once the rest of the modal is drawn.
//
// TWO TABS, ONE GRID UNDER THEM, Presets on the left and Custom on the right.
// - CUSTOM: empty until it is used — no cells lit for the count set before or
//   a preset picked in the other tab ("remove the suggestion cells from
//   custom"). Move over the squares and the block from the top-left corner to
//   the pointer lights up, green when that count can be placed and red when
//   it can't (`eligible`), the line above saying which and, red, why (`why`).
//   A click on green SELECTS it; a click on red selects nothing.
// - PRESETS: a count — what is left of the quantity for the tiles, to start
//   with; the count set for the rest — and every block of exactly that many
//   that fits the grid, "1 × 16", "2 × 8", "4 × 4", "8 × 2", "16 × 1". Moved
//   over, one shows on the grid; clicked, it is selected, and the grid shows
//   it. The count steps through `counts` (the tiles': only what may go down).
//
// It OPENS ON PRESETS: "default mode is preset in this". And for now it is
// ONLY the Presets: "dont show custom for now" (CUSTOM_TAB). The Presets show
// the block picked as a picture of itself, not lit on the whole grid: "in
// presets, we dont have to show all cells, just show a visual representation
// of what it might look like" (BlockPreview). So the modal is one size again,
// whatever the Quantity; only the hidden Custom's grid made it grow.
//
// THE SELECTION STAYS until another is made, and nothing is set until
// CONFIRM: then the count is set, the modal closes and the form moves on to
// its next question (steps.chose), as a click on an option does. Cancel,
// Escape or a click on the dimmed page close it and set nothing. Cancel and
// Confirm sit at the top, beside the title: "have the confirm cancel button
// on top of modal".
//
// - KEYS: on the grid, the arrows move a lit block, Home goes back to 1 × 1,
//   Space selects it; Enter confirms (the lit block, if green). Tab stays
//   inside the modal.
// - IT IS A PORTAL, as the tiles' Range viewer is. React bubbles a portal's
//   events to the page behind it, so every press, click and focus change stops
//   at its edge — the form's section would read a click in here as its choice,
//   and focus moving in here as leaving it.

import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { StepsContext } from './bits.jsx'

const GAP = 3
// the modal's inside width at the least; a bigger grid makes it wider. 420:
// "the grid selector needs to be bigger" — it was 360
const CONTENT = 420
// the smallest a square gets (15 px and the gap): a grid that would need them
// smaller to fit grows the modal instead, so every square can be pointed at
const MIN_PITCH = 18
const MAX_PITCH = 39

/** The squares' pitch for a span × span grid: as large as fits, down to MIN_PITCH. */
export const pitchFor = (span) => Math.min(MAX_PITCH, Math.max(MIN_PITCH, Math.floor((CONTENT + GAP) / span)))

/**
 * THE GRID, DRAWN AS A PATTERN — not a node a square. The tiles' grid is the
 * Quantity each way ("the rows and columns will be the same as the quantity
 * i told u"), and the Quantity runs to 2,000: four million squares. So it is
 * one SVG whatever its size: the squares a repeating pattern over the whole
 * board, and the lit block one more rect over its corner, in a green or a red
 * pattern. Nothing in it grows with the span but its width and height.
 */
function Board({ span, pitch, shown, good, uid }) {
  const cell = pitch - GAP
  const size = span * pitch - GAP
  const square = (id, style) => (
    <pattern id={`${uid}-${id}`} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
      <rect x="0.5" y="0.5" width={cell - 1} height={cell - 1} rx="3" style={style} />
    </pattern>
  )
  return (
    <svg data-picker-board data-pitch={pitch} width={size} height={size} className="block" aria-hidden="true">
      <defs>
        {square('sq', { fill: 'hsl(var(--fill))', stroke: 'hsl(var(--line))' })}
        {/* emerald-500 and -600; red-500 and -600 */}
        {square('ok', { fill: '#10b981', stroke: '#059669' })}
        {square('no', { fill: '#ef4444', stroke: '#dc2626' })}
      </defs>
      <rect width={size} height={size} fill={`url(#${uid}-sq)`} />
      {shown && (
        <rect
          data-picker-lit={good ? 'ok' : 'no'}
          data-c={shown.c}
          data-r={shown.r}
          width={shown.c * pitch}
          height={shown.r * pitch}
          fill={`url(#${uid}-${good ? 'ok' : 'no'})`}
        />
      )}
    </svg>
  )
}
const upper = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/**
 * CUSTOM IS OFF: "dont show custom for now". The tab, its hover-and-click
 * grid (Board) and its keys are all still here, and come back by setting this
 * true; until then the modal is the Presets alone, with no tab bar for one tab.
 */
export const CUSTOM_TAB = false

// the Presets' picture: its frame's height, the room round the block in it,
// and the caption under the block with the gap above it
const PREVIEW_H = 260
const PREVIEW_PAD = 14
const CAPTION_H = 16
const CAPTION_GAP = 8

/**
 * THE PRESETS' PICTURE: the block itself, not the grid it sits in — "in
 * presets, we dont have to show all cells, just show a visual representation
 * of what it might look like". Its c × r squares, as big as the frame lets the
 * whole block be (up to 36 px), the gaps narrowing as they shrink and gone
 * once the squares are too small to draw apart — a 1 × 2000 is a line, not
 * two thousand dots. Green, or red when it can't be placed. Under it, how
 * many across and down, and what it measures where the product says (the
 * tiles': `measure`, off their module).
 */
export function previewPitch(c, r, w, h) {
  return Math.min(39, w / c, h / r)
}
function BlockPreview({ block, good, uid, measure, aspect = 1 }) {
  // nothing picked yet: the frame, saying so
  if (!block) {
    return (
      <div
        data-picker-preview
        data-empty=""
        className="flex shrink-0 items-center justify-center rounded-lg bg-fill/60 text-[12px] text-txt-3"
        style={{ height: PREVIEW_H, padding: PREVIEW_PAD }}
      >
        Pick a block above to see it here
      </div>
    )
  }
  const { c, r } = block
  const caption = [`${c} across`, `${r} down`, measure?.(c, r)].filter(Boolean).join(' · ')
  // THE BLOCK FITS ITS FRAME WHOLE. The height left for it is the frame's less
  // its padding AND the caption with the gap above it; it was reckoned with
  // less taken off than that, so a tall block — 12 × 10 — was drawn taller
  // than the room it had and the frame squeezed it, clipping its bottom row:
  // "some cells were being cut off from edges".
  const w = CONTENT - 2 * PREVIEW_PAD
  const h = PREVIEW_H - 2 * PREVIEW_PAD - CAPTION_H - CAPTION_GAP
  // IN THE PIECE'S OWN SHAPE: `aspect` is a cell's width over its depth —
  // 2 for a 600 × 1200 tile, laid long side across — so the block is c of
  // them across at `aspect` units each, and fits as a block that wide
  const py = previewPitch(c * aspect, r, w, h)
  const px = py * aspect
  // the gap and the outline go by the cell's shorter side
  const p = Math.min(px, py)
  const gap = p >= 14 ? 3 : p >= 7 ? 2 : p >= 4 ? 1 : 0
  const cw = px - gap
  const ch = py - gap
  const bw = c * px - gap
  const bh = r * py - gap
  const look = good ? { fill: '#10b981', stroke: '#059669' } : { fill: '#ef4444', stroke: '#dc2626' }
  const lined = Math.min(cw, ch) >= 6
  return (
    <div
      data-picker-preview
      data-c={c}
      data-r={r}
      data-good={good ? 'ok' : 'no'}
      data-pitch={Math.round(p * 100) / 100}
      data-aspect={Math.round(aspect * 100) / 100}
      className="flex shrink-0 flex-col items-center justify-center rounded-lg bg-fill/60"
      style={{ height: PREVIEW_H, padding: PREVIEW_PAD, gap: CAPTION_GAP }}
    >
      {/* and never squeezed: it keeps its size (shrink-0), and were it ever
          made smaller it would scale (the viewBox) rather than lose an edge */}
      <svg
        width={Math.max(1, bw)} height={Math.max(1, bh)}
        viewBox={`0 0 ${Math.max(1, bw)} ${Math.max(1, bh)}`}
        className="block max-h-full max-w-full shrink-0" aria-hidden="true"
      >
        {gap > 0 ? (
          <>
            <defs>
              <pattern id={`${uid}-pv`} width={px} height={py} patternUnits="userSpaceOnUse">
                <rect
                  x={lined ? 0.5 : 0} y={lined ? 0.5 : 0}
                  width={lined ? cw - 1 : cw} height={lined ? ch - 1 : ch}
                  rx={Math.min(3, Math.min(cw, ch) / 4)}
                  style={lined ? look : { fill: look.fill }}
                />
              </pattern>
            </defs>
            <rect width={bw + gap} height={bh + gap} fill={`url(#${uid}-pv)`} />
          </>
        ) : (
          // too small to draw the squares apart: the block's outline, solid
          <rect width={Math.max(1, bw)} height={Math.max(1, bh)} rx="1" style={{ fill: look.fill }} />
        )}
      </svg>
      <p data-picker-preview-caption className="shrink-0 truncate text-[11px] tabular-nums text-txt-3" style={{ height: CAPTION_H }}>{caption}</p>
    </div>
  )
}

/** Every block of exactly n, X across by Y down, that fits a span × span grid. */
export function blocksOf(n, span) {
  const out = []
  if (!(Number.isInteger(n) && n >= 1)) return out
  for (let c = 1; c <= span; c++) {
    if (n % c === 0 && n / c <= span) out.push({ c, r: n / c })
  }
  return out
}

/**
 * Without the single lines — 1 × n and n × 1 — where anything else is left.
 * The ceiling tiles' Presets: "remove the 1*X variant from X Y thing in
 * ceiling tiles". A count with no other way to lay it keeps its line, so the
 * tab is never empty (a tile count is a multiple of 4 or 8, so it always has
 * another).
 */
export function withoutLines(blocks) {
  const kept = blocks.filter((b) => b.c > 1 && b.r > 1)
  return kept.length ? kept : blocks
}

/**
 * The blocks in pairs, each with its turned twin: 1 × 16 and 16 × 1, 2 × 8 and
 * 8 × 2; a square one, 4 × 4, alone. In order of the shorter side, the one
 * fewer across first.
 */
export function pairsOf(blocks) {
  const has = new Set(blocks.map((b) => `${b.c}x${b.r}`))
  return blocks
    .filter((b) => b.c <= b.r || !has.has(`${b.r}x${b.c}`))
    .map((b) => (b.c !== b.r && has.has(`${b.r}x${b.c}`) ? [b, { c: b.r, r: b.c }] : [b]))
}

/** The counts the Presets tab steps through: min, min + step … up to max. */
function countsFrom({ min = 1, max, step = 1 }) {
  const top = max >= min ? min + Math.floor((max - min) / step) * step : null
  return {
    min, step, top,
    snap: (v) => (top == null ? null
      : Math.min(top, Math.max(min, min + Math.round((v - min) / step) * step))),
  }
}

/**
 * The small grid on the button: the count, drawn on four by four, none lit
 * until there is one. 44 px — "the grid selector needs to be bigger"; it was 30.
 */
function MiniGrid({ cols, rows, good }) {
  const N = 4
  return (
    <span aria-hidden="true" data-picker-mini className="grid shrink-0 grid-cols-4 gap-[3px]" style={{ width: 44 }}>
      {Array.from({ length: N * N }, (_, k) => {
        const c = (k % N) + 1
        const r = Math.floor(k / N) + 1
        const lit = cols != null && rows != null && c <= cols && r <= rows
        return (
          <span
            key={k}
            className={`block aspect-square rounded-[2px] ${lit ? (good ? 'bg-emerald-500' : 'bg-red-500') : 'bg-line'}`}
          />
        )
      })}
    </span>
  )
}

/** The Presets tab's count: − and + through the counts it may be, or typed. */
function CountField({ value, counts, unit, onChange }) {
  const [draft, setDraft] = useState(null)
  const commit = () => {
    if (draft == null) return
    const n = parseInt(draft, 10)
    setDraft(null)
    if (Number.isFinite(n)) onChange(counts.snap(n))
  }
  const btn = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-fill text-[14px] leading-none text-txt-2 '
    + 'transition-colors hover:bg-fill-2 hover:text-txt disabled:opacity-30 disabled:hover:bg-fill'
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" data-picker-count-down aria-label="Fewer" className={btn}
        disabled={value <= counts.min} onClick={() => onChange(counts.snap(value - counts.step))}>−</button>
      <input
        data-picker-count-input
        inputMode="numeric"
        aria-label={`How many ${unit}`}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } }}
        className="h-7 w-14 rounded-md border border-line bg-surface-2 px-2 text-center text-[13px] tabular-nums text-txt outline-none focus:border-accent/60"
      />
      <button type="button" data-picker-count-up aria-label="More" className={btn}
        disabled={value >= counts.top} onClick={() => onChange(counts.snap(value + counts.step))}>+</button>
      <span className="text-[11px] text-txt-3">{unit}</span>
    </div>
  )
}

function PickerModal({ cols, rows, span, one, many, label, note, eligible, why, counts: countRule, measure, aspect = 1, lines = true, onPick, onClose }) {
  const dialog = useRef(null)
  const grid = useRef(null)
  const pressed = useRef(false)
  const fit = (v) => Math.min(span, Math.max(1, v))
  const ok = (c, r) => !eligible || eligible(c, r)
  // PRESETS FIRST: "default mode is preset in this"
  const [tab, setTab] = useState('presets')
  // what is selected: what is set, to start with — nothing, where nothing is
  // yet (the tiles' brush asks it) — kept until another is chosen
  const [sel, setSel] = useState(cols == null || rows == null ? null : { c: fit(cols), r: fit(rows) })
  // a block lit but not chosen: under the pointer, a preset moved over, or the keys
  const [hover, setHover] = useState(null)
  const [keyed, setKeyed] = useState(null)
  // CUSTOM SHOWS ONLY WHAT IS DONE IN IT: "remove the suggestion cells from
  // custom". The block picked there, and nothing until one is: not the count
  // set before, not a preset picked in the other tab, and no tint of the
  // selection left under the block the pointer is on.
  const [mine, setMine] = useState(null)
  const counts = countsFrom(countRule ?? { min: 1, max: span * span, step: 1 })
  const [count, setCount] = useState(() => counts.snap(countRule?.start ?? (cols ?? 1) * (rows ?? 1)))
  // what the grid shows when nothing is lit: the selection on Presets; on
  // Custom, only its own pick
  const base = tab === 'custom' ? mine : sel
  const shown = hover ?? keyed ?? base
  const good = !shown || ok(shown.c, shown.r)
  const n = shown ? shown.c * shown.r : 0
  const selGood = !!sel && ok(sel.c, sel.r)
  const word = (k) => (k === 1 ? one : many)
  const previewing = !!shown && (!base || shown.c !== base.c || shown.r !== base.r)
  const changed = !!sel && (sel.c !== cols || sel.r !== rows)

  // The modal takes the keys from the start — the dialog, not the grid, so
  // the grid has no focus ring until Tab brings it there.
  useEffect(() => { dialog.current?.focus({ preventScroll: true }) }, [])

  // ESCAPE CLOSES THIS, and only this — heard ahead of the app's own Escape,
  // which would clear the selection or close the editor behind. Keys meant
  // for the page behind stop here too.
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(false); return }
      if (!dialog.current?.contains(e.target)) e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  const pitch = pitchFor(span)
  const size = span * pitch - GAP
  const uid = `xy${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const view = useRef(null)
  // Whether the grid is bigger than the screen lets the modal be, so its
  // window scrolls: measured, as the screen decides it, and again on a resize.
  const [scrolls, setScrolls] = useState(false)
  // The width a scrollbar down its side takes, added to the window's, so a
  // grid only too TALL for the screen doesn't scroll sideways as well.
  const [gutter, setGutter] = useState(0)
  useLayoutEffect(() => {
    const v = view.current
    if (!v) return undefined
    const check = () => {
      setScrolls(v.scrollWidth > v.clientWidth + 1 || v.scrollHeight > v.clientHeight + 1)
      setGutter(v.scrollHeight > v.clientHeight + 1 ? v.offsetWidth - v.clientWidth : 0)
    }
    check()
    const watch = new ResizeObserver(check)
    watch.observe(v)
    return () => watch.disconnect()
  }, [size, tab])
  const lastPt = useRef(null)
  const at = (e) => {
    const box = grid.current?.getBoundingClientRect()
    if (!box) return null
    const c = Math.min(span, Math.max(1, Math.floor((e.clientX - box.left) / pitch) + 1))
    const r = Math.min(span, Math.max(1, Math.floor((e.clientY - box.top) / pitch) + 1))
    return { c, r }
  }
  // Scrolled under a still pointer, the square under it is another one.
  const onViewScroll = () => {
    if (tab !== 'custom' || !lastPt.current) return
    const p = at(lastPt.current)
    if (p && (p.c !== hover?.c || p.r !== hover?.r)) setHover(p)
  }
  // The keys' block kept in sight: its far corner scrolled into the window.
  useEffect(() => {
    const v = view.current
    if (!v || !keyed) return
    const x = keyed.c * pitch
    const y = keyed.r * pitch
    if (x > v.scrollLeft + v.clientWidth) v.scrollLeft = x - v.clientWidth
    else if (x - pitch < v.scrollLeft) v.scrollLeft = x - pitch
    if (y > v.scrollTop + v.clientHeight) v.scrollTop = y - v.clientHeight
    else if (y - pitch < v.scrollTop) v.scrollTop = y - pitch
  }, [keyed, pitch])
  // A green block is selected; a red one is not.
  const select = (p) => {
    if (!p || !ok(p.c, p.r)) return false
    setSel({ c: p.c, r: p.r })
    // a pick on Custom is Custom's to show; a preset clears it
    setMine(tab === 'custom' ? { c: p.c, r: p.r } : null)
    setKeyed(null)
    return true
  }
  // CONFIRM: the selection is set, the modal closes, the form moves on.
  const confirm = (p = sel) => {
    if (!p || !ok(p.c, p.r)) return
    if (p.c !== cols || p.r !== rows) onPick({ cols: p.c, rows: p.r })
    onClose(true)
  }
  const openTab = (t) => { setTab(t); setHover(null); setKeyed(null) }

  const onKeyDown = (e) => {
    e.stopPropagation()
    // the count's box keeps its own keys
    if (e.target.tagName === 'INPUT') return
    if (e.key === 'Enter' && (e.target === dialog.current || e.target === grid.current)) {
      e.preventDefault()
      const p = keyed && ok(keyed.c, keyed.r) ? keyed : sel
      confirm(p)
      return
    }
    const from = keyed ?? hover ?? base ?? { c: 1, r: 1 }
    const move = tab === 'custom' && {
      ArrowRight: { c: from.c + 1, r: from.r },
      ArrowLeft: { c: from.c - 1, r: from.r },
      ArrowDown: { c: from.c, r: from.r + 1 },
      ArrowUp: { c: from.c, r: from.r - 1 },
      Home: { c: 1, r: 1 },
    }[e.key]
    if (move) {
      e.preventDefault()
      setHover(null)
      setKeyed({ c: fit(move.c), r: fit(move.r) })
      return
    }
    // Tab goes round the modal and not out of it, into the page behind.
    if (e.key !== 'Tab') return
    const all = [...dialog.current.querySelectorAll('button:not([disabled]), input')]
    if (!all.length) return
    const first = all[0]
    const last = all[all.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
      e.preventDefault(); last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus()
    }
  }
  const stop = (e) => e.stopPropagation()
  const reason = good || !shown ? null : upper(why?.(shown.c, shown.r) ?? `${n} ${word(n)} can't be placed`)
  // `lines` off: no 1 × n or n × 1 among them (withoutLines)
  const every = counts.top == null ? [] : blocksOf(count, span)
  const blocks = lines ? every : withoutLines(every)

  const verdict = !shown ? null
    : !good ? "Can't be placed"
      : previewing ? (keyed ? 'Space to select' : (tab === 'custom' ? 'Click to select' : 'Click to pick'))
        : 'Selected'
  const tabBtn = (t, text) => (
    <button
      type="button"
      role="tab"
      data-picker-tab={t}
      aria-selected={tab === t}
      onClick={() => openTab(t)}
      className={`h-7 flex-1 rounded-md text-[12px] font-medium transition-colors ${
        tab === t ? 'bg-surface text-txt shadow-sm' : 'text-txt-3 hover:text-txt'}`}
    >
      {text}
    </button>
  )
  const board = <Board span={span} pitch={pitch} shown={shown} good={good} uid={uid} />

  return createPortal(
    <div
      data-picker-modal
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/40 p-4"
      // a press, a click or a focus change in here is not one in the form behind
      onClick={(e) => {
        e.stopPropagation()
        if (pressed.current && e.target === e.currentTarget) onClose(false)
        pressed.current = false
      }}
      onPointerDown={(e) => { e.stopPropagation(); pressed.current = e.target === e.currentTarget }}
      onMouseDown={stop}
      onFocus={stop}
      onBlur={stop}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="xy-picker-title"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        // a column as high as the screen lets it be: everything in it keeps its
        // height but the grid's window, which gives way and scrolls
        className="flex max-h-[calc(100vh-32px)] flex-col overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-2xl outline-none"
      >
        {/* one width, whatever is lit or written in it: 360 px, or the grid's
            own where that is wider, as far as the screen goes */}
        <div
          data-picker-content
          className="flex min-h-0 flex-col"
          style={{ width: `min(${tab === 'custom' ? Math.max(CONTENT, size + gutter) : CONTENT}px, calc(100vw - 72px))` }}
        >
          <header className="flex shrink-0 items-center gap-3">
            <h2 id="xy-picker-title" className="min-w-0 flex-1 truncate font-display text-[15px] font-semibold text-txt">{label}</h2>
            {/* CANCEL AND CONFIRM AT THE TOP: "have the confirm cancel
                button on top of modal" — where the × was; Cancel closes it
                as the × did */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                data-picker-cancel
                onClick={() => onClose(false)}
                title="Close without changing it (Esc)"
                className="h-8 rounded-md border border-line px-3 text-[12px] font-medium text-txt-2 transition-colors hover:bg-fill hover:text-txt"
              >
                Cancel
              </button>
              <button
                type="button"
                data-picker-confirm
                disabled={!selGood}
                title={selGood ? (changed ? `Set ${sel.c} × ${sel.r}` : `Keep ${sel.c} × ${sel.r}`) : sel ? 'The selected block can\'t be placed' : 'Pick a block first'}
                onClick={() => confirm()}
                className="h-8 rounded-md bg-accent px-4 text-[12px] font-semibold text-on-accent shadow-sm transition-colors hover:bg-accent-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-accent"
              >
                Confirm
              </button>
            </div>
          </header>
          {/* the note on a line of its own, the width of the modal */}
          <p data-picker-note className="mb-3 mt-1 h-4 shrink-0 truncate text-[11px] text-txt-3">
            {note ?? `Up to ${span} across and ${span} down`}
          </p>

          {CUSTOM_TAB && (
            <div role="tablist" aria-label={`${label}: how to choose`} className="mb-2.5 flex shrink-0 gap-1 rounded-lg bg-fill p-1">
              {/* Presets on the left, Custom on the right: "keep presets tab
                  on the left and custom on right" */}
              {tabBtn('presets', 'Presets')}
              {tabBtn('custom', 'Custom')}
            </div>
          )}

          {/* THE TAB'S TOOLS, one height for both: the count and two rows of
              pairs (120's eight, in two rows of five and three), a row apart
              more than a pair's two are, so the pairs read as pairs; past
              two rows, they scroll */}
          <div data-picker-tools={tab} className="h-[168px] shrink-0 overflow-y-auto">
            {tab === 'custom' ? (
              <div className="space-y-2 text-[11px] leading-snug text-txt-3">
                <p>Move over the squares to see a block, and click to select it. It stays selected until you pick another; Confirm sets it.</p>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500" />Can be placed</span>
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[2px] bg-red-500" />Can&apos;t be placed</span>
                </p>
              </div>
            ) : counts.top == null ? (
              // NOTHING CAN GO DOWN NOW (the quantity is up): said in the room
              // the presets take, rather than a red line over an empty box
              <div data-picker-no-presets className="flex h-full flex-col items-center justify-center gap-1 rounded-lg bg-fill/60 px-6 text-center">
                <span className="text-[13px] font-semibold text-txt">{`No ${many} to place now`}</span>
                <span className="text-[12px] leading-snug text-txt-2">{upper(why?.(1, 1) ?? `No ${many} can be placed`)}.</span>
              </div>
            ) : (
              <div className="space-y-2">
                <CountField value={count} counts={counts} unit={many} onChange={(v) => { setCount(v); setHover(null) }} />
                {blocks.length ? (
                  // EACH BLOCK OVER ITS TURNED TWIN: "place the 1x80, and 80x1
                  // under or over each other, same for others" — a column a
                  // pair (pairsOf), 1 × 80 over 80 × 1, 2 × 40 over 40 × 2; a
                  // square one, 4 × 4, on its own
                  <div data-picker-presets className="flex flex-wrap items-start gap-x-1.5 gap-y-3">
                    {pairsOf(blocks).map((pair) => (
                      <div key={`${pair[0].c}x${pair[0].r}`} data-picker-pair={pair.map((b) => `${b.c}x${b.r}`).join(' ')} className="flex min-w-[64px] flex-col gap-1">
                        {pair.map((b) => {
                          const on = !!sel && sel.c === b.c && sel.r === b.r
                          const fine = ok(b.c, b.r)
                          return (
                            <button
                              key={`${b.c}x${b.r}`}
                              type="button"
                              data-picker-preset={`${b.c}x${b.r}`}
                              aria-pressed={on}
                              disabled={!fine}
                              title={fine ? `${b.c} across, ${b.r} down` : upper(why?.(b.c, b.r) ?? "Can't be placed")}
                              onPointerEnter={() => setHover(b)}
                              onPointerLeave={() => setHover(null)}
                              onClick={() => select(b)}
                              className={`h-7 w-full rounded-md border px-2.5 text-[12px] font-medium tabular-nums transition-colors disabled:opacity-40 ${
                                on ? 'border-emerald-600 bg-emerald-500 text-on-accent' : 'border-line bg-surface text-txt hover:border-emerald-500 hover:bg-emerald-500/10'}`}
                            >
                              {`${b.c} × ${b.r}`}
                            </button>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p data-picker-no-presets className="text-[11px] leading-snug text-txt-3">
                    No block of {count} fits {span} × {span}. Try another count.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* What is lit, and whether it can go down: one line, and two kept
              for the reason under it, so nothing below moves. */}
          <div className="mb-2 mt-2 h-[50px] shrink-0 overflow-hidden" aria-live="polite">
            <div className="flex h-5 items-baseline justify-between gap-3">
              {shown ? (
                <span data-picker-count className="whitespace-nowrap text-[14px] font-semibold tabular-nums text-txt">
                  {`${shown.c} × ${shown.r}`}
                  <span className="text-[12px] font-normal text-txt-3">{` · ${n} ${word(n)}`}</span>
                </span>
              ) : (
                // Custom before anything is done in it
                <span data-picker-count className="text-[12px] text-txt-3">Move over the squares</span>
              )}
              {verdict && (
                <span
                  data-picker-verdict={good ? 'ok' : 'no'}
                  className={`flex shrink-0 items-center gap-1 text-[11px] font-semibold ${good ? 'text-emerald-600' : 'text-red-500'}`}
                >
                  <span aria-hidden="true" className={`h-2 w-2 rounded-full ${good ? 'bg-emerald-500' : 'bg-red-500'}`} />
                  {verdict}
                </span>
              )}
            </div>
            {reason && <p data-picker-why className="mt-1 line-clamp-2 text-[11px] leading-[14px] text-red-500">{reason}</p>}
          </div>

          {/* PRESETS: the picture of the block, not the grid */}
          {tab !== 'custom' && <BlockPreview block={shown ?? sel} good={good} uid={uid} measure={measure} aspect={aspect} />}

          {/* THE GRID'S WINDOW, Custom's: the grid's own size, so the modal
              grows to show it; it gives way, and scrolls, only where the
              screen ends */}
          {tab === 'custom' && (
          <div
            ref={view}
            data-picker-viewport
            data-picker-scrolls={scrolls ? '' : undefined}
            onScroll={onViewScroll}
            className="mx-auto min-h-0 max-w-full overflow-auto overscroll-contain rounded-sm"
            style={{ width: size + gutter }}
          >
            {tab === 'custom' ? (
              <button
                type="button"
                ref={grid}
                data-picker-grid
                data-picker-span={span}
                aria-label={`${label}: ${shown ? `${shown.c} across, ${shown.r} down, ${n} ${word(n)}, ${good ? 'can be placed' : "can't be placed"}` : 'nothing lit'}. Arrow keys move it, Space selects it, Enter confirms.`}
                onPointerMove={(e) => {
                  if (e.pointerType === 'touch') return
                  lastPt.current = { clientX: e.clientX, clientY: e.clientY }
                  const p = at(e)
                  if (p && (p.c !== hover?.c || p.r !== hover?.r)) { setHover(p); setKeyed(null) }
                }}
                onPointerLeave={() => { lastPt.current = null; setHover(null) }}
                // a pointer's click (detail ≥ 1) selects the square it landed on;
                // Space (detail 0), the block the keys lit
                onClick={(e) => select(e.detail > 0 ? at(e) : (keyed ?? base))}
                className="block cursor-pointer rounded-sm p-0 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                style={{ width: size, height: size, touchAction: 'manipulation' }}
              >
                {board}
              </button>
            ) : null}
          </div>
          )}

          {/* what Confirm will set, under the grid */}
          <div className="mt-3 flex shrink-0 items-baseline justify-between gap-3 text-[11px] text-txt-3">
            <p data-picker-selected className="min-w-0 truncate">
              {sel ? (
                <>
                  Selected: <b className="font-semibold tabular-nums text-txt">{`${sel.c} × ${sel.r}`}</b>
                  {` · ${sel.c * sel.r} ${word(sel.c * sel.r)}`}
                </>
              ) : 'Nothing selected yet'}
            </p>
            {/* a window on a bigger grid: say there is more of it */}
            {tab === 'custom' && scrolls && <span data-picker-scroll-hint className="shrink-0 tabular-nums">{`${span} × ${span} · scroll for the rest`}</span>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default function TablePicker({
  cols, rows, span, onPick,
  one, many,
  label, note = null,
  eligible = null, why = null,
  counts = null,
  measure = null,
  // a cell's width over its depth, for the picture: the tiles' own shape
  aspect = 1,
  // false: the Presets leave out the single lines, 1 × n and n × 1 (the tiles')
  lines = true,
}) {
  const steps = useContext(StepsContext)
  const opener = useRef(null)
  const [open, setOpen] = useState(false)
  // nothing chosen yet (the tiles' brush asks it): the button says so
  const none = cols == null || rows == null
  const n = none ? 0 : cols * rows
  const good = none || !eligible || eligible(cols, rows)
  const close = (picked) => {
    setOpen(false)
    // a count confirmed: the form moves on, as a click on an option moves it
    if (picked) steps?.chose(label)
    else opener.current?.focus({ preventScroll: true })
  }
  return (
    <div data-table-picker>
      <button
        type="button"
        ref={opener}
        data-picker-open
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={none ? `${label}: nothing chosen yet. Choose it` : `${label}: ${cols} across, ${rows} down, ${n} ${n === 1 ? one : many}. Change it`}
        // opening the grid is not choosing: the section stays open
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); setOpen(true) }}
        // nor is focus moving into the modal leaving the section
        onBlur={(e) => { if (e.relatedTarget?.closest?.('[data-picker-modal]')) e.stopPropagation() }}
        // BIGGER: "the grid selector needs to be bigger" — a 44 px grid, 16 px
        // count, 12 px type (it was 30, 13 and 11) and more room round them
        className="flex min-h-[68px] w-full items-center gap-3.5 rounded-lg border border-line bg-surface px-3.5 py-3 text-left transition-colors hover:border-line-strong hover:bg-fill"
      >
        <MiniGrid cols={cols} rows={rows} good={good} />
        <span className="min-w-0 flex-1">
          <span data-picker-now className={`block truncate whitespace-nowrap font-semibold tabular-nums ${none ? 'text-[14px] text-txt-3' : 'text-[16px] text-txt'}`}>
            {none ? 'Not chosen' : `${cols} × ${rows}`}
          </span>
          <span className={`block truncate text-[12px] ${good ? 'text-txt-3' : 'text-red-500'}`}>
            {none ? 'Pick a block' : `${n} ${n === 1 ? one : many}`}{good ? '' : " · can't be placed"}
          </span>
        </span>
        <span className="shrink-0 text-[12px] font-medium text-accent">{none ? 'Choose…' : 'Change…'}</span>
      </button>
      {open && (
        <PickerModal
          cols={cols} rows={rows} span={span}
          one={one} many={many} label={label} note={note}
          eligible={eligible} why={why} counts={counts} measure={measure} aspect={aspect} lines={lines}
          onPick={onPick} onClose={close}
        />
      )}
    </div>
  )
}
