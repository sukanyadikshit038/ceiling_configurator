// Layout presets as a carousel along the bottom of the canvas, each a picture
// of the layout seen from below.
//
// Asked for: "the layout preset ui will change, it will be removed from the
// left sidebar and be put into the bottom of the main preview screen like a
// carousel of previews of those presets in bottom view". Decided with the user,
// each "for now":
//   - the Preset / Custom toggle in the sidebar goes: the carousel is there for
//     every product that has presets, and the sidebar always asks its
//     questions;
//   - the pictures were DRAWN diagrams (lib/planPreview.js);
//   - the carousel takes the full width, and the bill of materials' lines lift
//     to sit above it (presetStrip in the store; see BomTiles).
// Then: "make the carousel smaller, maybe use bottom screenshot for the
// thumbs?" — smaller cards on a shorter strip, and each picture the real 3D
// view from straight below (lib/presetShots.js, three/PresetShooter). The
// drawing stays as what a card shows until its picture has been taken.
// Then a dial — a curved drum, the middle card enlarged (see Dial) — and then
// "reduce the container size, reduce the width too": centred and only as wide
// as the dial, rather than the full width, the cards the size they were. So
// the lines went back down into their corner, beside it, wherever it leaves
// them room (linesPlace in lib/bom.js).
//
// Everything the sidebar's Layout presets panel did, it does here: run a preset
// (it replaces the layout; Ctrl+Z restores it), and the saved
// layouts after the shipped ones — Save as preset, Delete, and for an admin
// Export and Import, the question before a saved layout replaces a ceiling
// with something on it,
// and the warning when a layout was saved on a bigger ceiling.
//
// A preset's picture is what a click lays down on THIS ceiling: drawn from
// presetPlacements, the same function applyPreset places with, at the ceiling
// size and with the obstructions there are now. A saved layout is drawn as it
// was saved, on this ceiling's grid.
//
// See lib/presets.js for what a built-in preset is, and lib/layouts.js for what
// a saved one is and why it lives in this browser.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useStore, roomZone, presetPlacements } from '../lib/store.js'
import { gridOf } from '../lib/grid.js'
import { presetsShownFor } from '../lib/presets.js'
import { planShapes } from '../lib/planPreview.js'
import { subscribe as subscribeShots, shotsVersion, shotOf, shotKey, wantShots } from '../lib/presetShots.js'
import {
  LAYOUTS, subscribe as subscribeLayouts, layoutsVersion, deleteLayout, layoutProducts,
  exportLayouts, importLayouts, zoneOf,
} from '../lib/layouts.js'
import { isAdmin, subscribe as subscribeAuth, authVersion } from '../lib/auth.js'
import { trackEvent } from '../lib/tracking.js'
import {
  PERSPECTIVE, SPACING, clampPos, clampTarget, indexAt, offsetOf, poseOf, transformOf, HOVER_SCALE, presetScale,
} from '../lib/dial.js'

const FOLD_KEY = 'ceiling.presetStrip.folded'
const readFolded = () => { try { return localStorage.getItem(FOLD_KEY) === '1' } catch { return false } }
const writeFolded = (v) => { try { localStorage.setItem(FOLD_KEY, v ? '1' : '0') } catch { /* private window */ } }

/**
 * A layout's picture, from below: the ceiling, and every set's parts in their
 * finish colours. In metres, so it scales to any card; strokes stay a hairline.
 */
export function PlanThumb({ plan }) {
  const { w, d, sets } = plan
  return (
    <svg data-plan-thumb viewBox={`0 0 ${w} ${d}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full" aria-hidden="true">
      {/* FROM BELOW: the plan from above, mirrored left to right. */}
      <g transform={`translate(${w} 0) scale(-1 1)`}>
        <rect x="0" y="0" width={w} height={d} fill="#eef1f4" stroke="#b9c1ca" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {sets.map((s) => (
          <g key={s.id} data-plan-set={s.type} transform={`translate(${s.x} ${s.z}) rotate(${-s.rot})`}>
            {s.parts.map((p, k) => {
              const common = { fill: p.fill, stroke: 'rgba(0,0,0,0.28)', strokeWidth: 0.6, vectorEffect: 'non-scaling-stroke' }
              if (p.kind === 'ellipse') return <ellipse key={k} cx={p.x} cy={p.z} rx={p.rx} ry={p.rz} {...common} />
              if (p.kind === 'poly') return <polygon key={k} points={p.points.map(([x, z]) => `${x},${z}`).join(' ')} {...common} />
              return <rect key={k} x={p.x} y={p.z} width={p.w} height={p.d} rx={p.round ? Math.min(p.w, p.d) * 0.12 : 0} {...common} />
            })}
            {s.joints && (() => {
              const b = s.parts[0]
              const lines = []
              for (let c = 1; c < s.joints.cols; c++) lines.push([b.x + (b.w * c) / s.joints.cols, b.z, b.x + (b.w * c) / s.joints.cols, b.z + b.d])
              for (let r = 1; r < s.joints.rows; r++) lines.push([b.x, b.z + (b.d * r) / s.joints.rows, b.x + b.w, b.z + (b.d * r) / s.joints.rows])
              return lines.map(([x1, y1, x2, y2], k) => (
                <line key={`j${k}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(0,0,0,0.35)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
              ))
            })()}
          </g>
        ))}
      </g>
    </svg>
  )
}

/**
 * One card: the picture, and the name under it. The picture is the shot from
 * below once it has been taken, and the drawing until then.
 *
 * Stood on the dial's drum by the Dial, which places it — `wrapRef` — every
 * frame it turns, without React. A saved layout carries a tag saying so, in
 * place of the caption that stood between the two kinds in the flat row: on
 * a drum, a caption standing between two cards turns with them.
 */
function Card({ id, kind, label, plan, shot, on, tag, wrapRef, onPick, onHover, onDelete }) {
  return (
    <div ref={wrapRef} className="absolute left-1/2 top-1/2 will-change-transform" data-preset-card-wrap>
      {/* ENLARGED UNDER THE POINTER — the hovered card alone, grown up from
          its foot over the canvas: see the Dial's `magnify` and HOVER_SCALE
          in lib/dial. On this inner box, not the wrap: the Dial writes the
          wrap's transform every frame it turns. */}
      <div data-preset-zoom className="relative origin-bottom transition-transform duration-100 ease-out">
      <button
        type="button"
        data-preset-card={id}
        data-preset-kind={kind}
        // How many sets it shows — the drawing's count, which the shot is of.
        data-preset-sets={plan.sets.length}
        aria-pressed={on}
        title={label}
        onClick={onPick}
        onPointerEnter={() => onHover?.(id)}
        onPointerLeave={() => onHover?.(null)}
        onFocus={() => onHover?.(id)}
        onBlur={() => onHover?.(null)}
        // SMALLER: 92 px across, the picture 60 px high — it was 148 and 84. Not
        // much wider than high, as a ceiling seen from below usually is, so the
        // picture nearly fills it — and wide enough for every preset's name.
        className={`flex w-[92px] flex-col gap-0.5 rounded-md border bg-surface p-1 text-left transition-colors ${
          on ? 'border-accent ring-2 ring-accent' : 'border-line hover:border-accent'
        }`}
      >
        <span className="relative block h-[60px] w-full overflow-hidden rounded-[4px] bg-fill">
          {shot
            ? <img data-preset-shot src={shot} alt="" draggable={false} className="h-full w-full select-none object-contain" />
            : <PlanThumb plan={plan} />}
          {tag && (
            <span data-preset-tag className="absolute bottom-0.5 left-0.5 rounded-[3px] bg-surface/90 px-1 text-[8px] font-semibold uppercase leading-[11px] tracking-wider text-txt-3">
              {tag}
            </span>
          )}
        </span>
        <span className={`block truncate px-0.5 text-[10px] font-medium leading-tight ${on ? 'text-accent' : 'text-txt'}`}>{label}</span>
      </button>
      {onDelete && (
        <button
          type="button"
          data-preset-delete={id}
          onClick={onDelete}
          aria-label={`Delete ${label}`}
          title={`Delete “${label}”`}
          className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-surface/90 text-[11px] leading-none text-txt-3 shadow-sm transition-colors hover:text-danger"
        >
          &times;
        </button>
      )}
      </div>
    </div>
  )
}

const btn = 'h-5 shrink-0 rounded-md border px-1.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40'
const outline = `${btn} border-line bg-surface text-txt-2 hover:border-accent hover:text-accent`
// A word in the header on a chip of its own — the carousel has no panel.
const chip = 'rounded-md bg-surface/90 px-1.5 leading-[18px] shadow-sm'

/**
 * THE QUESTION A PRESET ASKS, IN A POPUP: "when u select a preset, u have two
 * options right, replace or place them, have it like when u select a preset it
 * poopus up with those options rather than those buttons just being there
 * where they are right now". The clouds' Replace or Add, and a saved layout's
 * Replace, were a strip of small buttons over the carousel's header; now they
 * are a dialog over the view, with the preset's picture.
 *
 * - DRAWN ON document.body: the strip is scaled by a transform, and a fixed
 *   box inside a transformed one is fixed to it, not to the window.
 * - THE PAGE BEHIND IS INERT while it is up (#root), so Tab stays in it, and
 *   no key reaches the ceiling's shortcuts: a Delete on a focused button
 *   would have deleted the selection behind it.
 * - Escape, Cancel or a click on the backdrop leaves the ceiling as it was;
 *   focus goes back to the card that asked.
 */
const qbtn = 'inline-flex h-8 shrink-0 items-center justify-center rounded-md px-3 text-[12px] font-medium transition-colors'
function PresetQuestion({ id, card, title, children, actions, onCancel, ...data }) {
  const cancel = useRef(onCancel)
  cancel.current = onCancel
  // What had focus before it (the card): read while rendering, before the
  // dialog's own button takes focus.
  const [back] = useState(() => document.activeElement)
  const box = useRef(null)
  // Its default button focused HERE, after the page is made inert, not by
  // autoFocus: React's development run mounts an effect twice, and the
  // cleanup between handed focus back to the card.
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    if (root) root.inert = true
    box.current?.querySelector('[data-preset-default]')?.focus({ preventScroll: true })
    const onKey = (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') { e.preventDefault(); cancel.current() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (root) root.inert = false
      if (back?.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true })
    }
  }, [back])
  return createPortal(
    <div
      data-preset-question={id}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-scrim/40 px-4"
      // A portal's events still bubble through the React tree it is written
      // in (the strip, the view): they end here.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      onMouseDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) cancel.current() }}
    >
      <div
        ref={box} role="alertdialog" aria-modal="true" aria-labelledby="preset-question-title" aria-describedby="preset-question-text"
        className="w-full max-w-[360px] rounded-xl border border-line bg-surface p-4 shadow-xl"
        {...data}
      >
        {/* The preset's picture: the shot at its own shape (no grey band
            either side of it), or the drawing, until the shot is taken. */}
        {card && (
          <div data-preset-question-picture className="mb-3 flex h-[132px] justify-center">
            {card.shot
              ? <img src={card.shot} alt="" draggable={false} className="h-full w-auto max-w-full select-none rounded-lg border border-line object-contain" />
              : <div className="h-full w-full overflow-hidden rounded-lg bg-fill"><PlanThumb plan={card.plan} /></div>}
          </div>
        )}
        <h2 id="preset-question-title" className="font-display text-[15px] font-semibold text-txt">{title}</h2>
        <div id="preset-question-text" className="mt-1.5 text-[12px] leading-relaxed text-txt-2">{children}</div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" data-preset-cancel className={`${qbtn} border border-line text-txt-2 hover:bg-fill hover:text-txt`} onClick={() => cancel.current()}>
            Cancel
          </button>
          {actions}
        </div>
      </div>
    </div>,
    document.body,
  )
}
const arrow = 'absolute top-1/2 z-[120] flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/95 text-[12px] text-txt-2 shadow-sm transition-colors hover:border-accent hover:text-accent'

/**
 * THE DIAL: the cards round a drum that turns, the middle one a little larger
 * — see lib/dial.js for the geometry and what was asked.
 *
 * TURNING ONLY BROWSES: the arrows, the wheel, a drag, the dots and the arrow
 * keys bring a card to the middle and change nothing on the ceiling. A CLICK
 * on a card turns it to the middle and applies it (`onPick`).
 *
 * The turn is drawn straight onto the cards' styles, a frame at a time, not
 * through React: a render of every card sixty times a second to move them is
 * work for nothing. React draws the cards; `paint` stands them on the drum.
 */
function Dial({ cards, start = 0, onPick, onHover }) {
  const n = cards.length
  const list = useRef(cards)
  list.current = cards
  const els = useRef(new Map())
  const stage = useRef(null)
  // Where the dial stands and where it is going, in cards — from the first
  // card (0) to the last; it does not go round.
  const pos = useRef(start)
  const target = useRef(start)
  const raf = useRef(0)
  const drag = useRef(null)
  const wheel = useRef({ sum: 0, at: 0, last: 0 })
  // The card in the middle, for the dots — and its id, to keep it there when
  // a saved layout comes or goes.
  const [centre, setCentre] = useState(() => indexAt(start, n))
  const centreId = useRef(cards[indexAt(start, n)]?.id ?? null)

  const paint = () => {
    const now = list.current
    now.forEach((c, i) => {
      const el = els.current.get(c.id)
      if (!el) return
      const o = offsetOf(i, pos.current)
      const pose = poseOf(o)
      el.style.transform = transformOf(pose)
      el.style.opacity = pose.opacity.toFixed(3)
      el.style.zIndex = String(pose.layer)
      // what a hovered card grows from, and goes back to (applyHover)
      el.dataset.baseLayer = String(pose.layer)
      el.dataset.baseOpacity = pose.opacity.toFixed(3)
      el.inert = pose.hidden
      el.dataset.dialOffset = o.toFixed(2)
    })
    // turned under a pointer that has not moved: the card now under it
    if (hoverAt.current) magnify(hoverAt.current)
  }

  // THE CARD UNDER THE POINTER, ENLARGED. First "layout presets needs to
  // enlarge on hovering"; then "like the dock of the mac", every card near
  // the pointer growing by how near it was; then "only the one which is being
  // hovered will be enlarged, make it a little more less enlarged". So the
  // one card under the pointer grows (HOVER_SCALE) — up from its foot, in
  // front of its neighbours, and solid, a faded one off the middle of the drum
  // too — and the rest stay as they are. Written straight onto the cards, as
  // the turn is, so a turn under a still pointer enlarges the card it brings
  // there. A mouse only: a tap on a phone would leave one stuck large. Not
  // while a drag is turning the drum.
  const hoverAt = useRef(null)
  const applyHover = (el, on) => {
    const zoom = el.querySelector('[data-preset-zoom]')
    if (zoom) zoom.style.transform = on ? `scale(${HOVER_SCALE})` : ''
    el.style.zIndex = on ? '400' : (el.dataset.baseLayer ?? el.style.zIndex)
    el.style.opacity = on ? '1' : (el.dataset.baseOpacity ?? el.style.opacity)
    el.dataset.hovered = on ? 'true' : 'false'
  }
  // The card under the pointer: the topmost there — the enlarged one itself
  // while the pointer is still on any of it, so it does not flicker at its
  // edge.
  function magnify(at) {
    const under = document.elementFromPoint(at.x, at.y)?.closest?.('[data-preset-card-wrap]') ?? null
    for (const el of els.current.values()) applyHover(el, el === under && !el.inert)
  }
  const unmagnify = () => {
    hoverAt.current = null
    for (const el of els.current.values()) applyHover(el, false)
  }
  const dockMove = (e) => {
    if (e.pointerType !== 'mouse' || drag.current?.moved) { if (hoverAt.current) unmagnify(); return }
    hoverAt.current = { x: e.clientX, y: e.clientY }
    magnify(hoverAt.current)
  }

  // Every render stands the cards again — a new card arrives unplaced, and
  // React never touches the styles this writes.
  useLayoutEffect(paint)

  // A card added or taken away: the one in the middle stays there.
  const ids = cards.map((c) => c.id).join('|')
  useLayoutEffect(() => {
    const at = cards.findIndex((c) => c.id === centreId.current)
    const i = at >= 0 ? at : indexAt(target.current, n)
    cancelAnimationFrame(raf.current)
    pos.current = target.current = i
    setCentre(i)
    centreId.current = cards[i]?.id ?? null
    paint()
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  // EASED TO A STOP, a little quicker the further it has to go. Straight
  // there for anybody who has asked the system for less motion.
  const settle = () => {
    cancelAnimationFrame(raf.current)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { pos.current = target.current; paint(); return }
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.min(64, now - last)
      last = now
      pos.current += (target.current - pos.current) * (1 - Math.exp(-dt / 70))
      if (Math.abs(target.current - pos.current) < 0.002) pos.current = target.current
      paint()
      if (pos.current !== target.current) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }
  // NEVER PAST AN END — "carousel shouldnt be endless scrolling". A turn past
  // the last card stays on it; a drag past it springs back (clampPos).
  const turnTo = (t) => {
    target.current = clampTarget(t, n)
    const i = indexAt(target.current, n)
    setCentre(i)
    centreId.current = list.current[i]?.id ?? null
    settle()
  }
  const turn = (d) => turnTo(target.current + d)
  const turnToCard = (i) => turnTo(i)

  // A CLICK APPLIES — unless it ended a drag, which only turned.
  const pick = (i) => {
    if (drag.current?.moved) return
    turnToCard(i)
    onPick(list.current[i].id)
  }

  // DRAGGED ROUND. Held only once it has moved, so a plain click still lands
  // on the card it was meant for.
  const down = (e) => {
    if (e.button !== 0 || e.target.closest?.('[data-preset-delete], [data-preset-prev], [data-preset-next]')) return
    // A card's SPACING as drawn on screen: the whole strip is scaled with the
    // canvas (presetScale), so a drag of one card's width on screen is one
    // card, and the card under the pointer stays under it.
    const el = stage.current
    const k = el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1
    drag.current = { x: e.clientX, from: pos.current, moved: false, id: e.pointerId, step: SPACING * (k > 0 ? k : 1) }
  }
  const move = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (!d.moved) {
      if (Math.abs(dx) < 5) return
      d.moved = true
      stage.current?.setPointerCapture?.(e.pointerId)
      cancelAnimationFrame(raf.current)
    }
    pos.current = clampPos(d.from - dx / d.step, n)
    paint()
  }
  const up = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moved) { drag.current = null; return }
    turnTo(Math.round(pos.current))
    // Kept a moment, so the click a drag ends with is not taken for a pick.
    setTimeout(() => { if (drag.current === d) drag.current = null }, 0)
  }

  // THE WHEEL turns a card a notch — sideways or down, whichever it was
  // turned. A trackpad's stream of small turns adds up to one, and no faster
  // than one card in 90 ms.
  const onWheel = (e) => {
    const w = wheel.current
    const now = performance.now()
    if (now - w.at > 250) w.sum = 0
    w.at = now
    w.sum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
    if (Math.abs(w.sum) >= 40 && now - w.last > 90) {
      turn(Math.sign(w.sum))
      w.sum = 0
      w.last = now
    }
  }

  // THE ARROW KEYS turn it, and keep the keyboard on the card in the middle.
  // Handled here so they never reach the shortcut that nudges a set on the
  // ceiling — App stands down for a key already dealt with.
  const onKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const onCard = !!e.target.closest?.('[data-preset-card]')
    turn(e.key === 'ArrowLeft' ? -1 : 1)
    if (onCard) {
      const id = centreId.current
      requestAnimationFrame(() => els.current.get(id)?.querySelector('[data-preset-card]')?.focus({ preventScroll: true }))
    }
  }

  // An arrow only where there is more that way: none ‹ on the first card, none
  // › on the last.
  const ends = { prev: centre > 0, next: centre < n - 1 }
  return (
    <div data-preset-dial={n} className="relative">
      <div
        ref={stage}
        data-preset-cards
        role="group"
        aria-roledescription="carousel"
        aria-label="Layout presets — arrow keys turn, a click applies"
        onPointerDown={down}
        onPointerMove={(e) => { move(e); dockMove(e) }}
        onPointerLeave={unmagnify}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        // As tall as the enlarged middle card and no taller, and CLIPPED AT ITS
        // SIDES ONLY: the ring on a card just applied stands a couple of
        // pixels proud of it, and `overflow: hidden` would cut it off top and
        // bottom. Well clear above: a card under the pointer grows up out of
        // the strip to twice its size (see Card).
        style={{ perspective: `${PERSPECTIVE}px`, clipPath: 'inset(-200px 0 -8px 0)' }}
        className="relative h-[96px] touch-pan-y select-none"
      >
        {cards.map((c, i) => (
          <Card
            key={c.id}
            {...c}
            wrapRef={(el) => { if (el) els.current.set(c.id, el); else els.current.delete(c.id) }}
            onPick={() => pick(i)}
            onHover={c.kind === 'saved' ? onHover : undefined}
          />
        ))}
        {/* Either side of the drum, just clear of its last card. */}
        {ends.prev && (
          <button type="button" data-preset-prev onClick={() => turn(-1)} aria-label="Turn to the previous layout"
            style={{ left: 'max(6px, calc(50% - 262px))' }} className={arrow}>&#8249;</button>
        )}
        {ends.next && (
          <button type="button" data-preset-next onClick={() => turn(1)} aria-label="Turn to the next layout"
            style={{ right: 'max(6px, calc(50% - 262px))' }} className={arrow}>&#8250;</button>
        )}
      </div>
      {/* A DOT A CARD, the middle one's long and red. A dot turns to its card;
          it does not apply it. */}
      {n > 1 && (
        // Down at the foot of their row: clear of the ring on a middle card
        // just applied, which stands a couple of pixels below the drum.
        <div data-preset-dots className="flex h-3 items-end justify-center gap-1.5 pb-[2px]">
          {cards.map((c, i) => (
            <button
              key={c.id}
              type="button"
              data-preset-dot={c.id}
              aria-label={`Turn to ${c.label}`}
              aria-current={i === centre ? 'true' : undefined}
              onClick={() => turnToCard(i)}
              className={`h-1.5 rounded-full transition-all duration-200 ${i === centre ? 'w-3.5 bg-accent' : 'w-1.5 bg-line hover:bg-txt-3'}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function PresetCarousel() {
  const applyPreset = useStore((s) => s.applyPreset)
  const applyLayout = useStore((s) => s.applyLayout)
  const saveLayout = useStore((s) => s.saveLayout)
  const setStrip = useStore((s) => s.setPresetStrip)
  const product = useStore((s) => s.brush.type)
  const brushParams = useStore((s) => s.brush.params)
  const items = useStore((s) => s.items)
  const obstructions = useStore((s) => s.obstructions)
  const room = useStore((s) => s.room())
  // Nothing on the ceiling can be picked in Preview, and nothing is set up
  // there either; the carousel goes with the rest of the editing. It SLIDES
  // down out of the view rather than vanishing — asked for as "in preview
  // mode, collapse the sidebar and presets" — so it goes with the sidebar,
  // which slides off to the left at the same pace.
  const preview = useStore((s) => s.preview)
  // Subscribe to the VERSION, then read the list — see layouts.js. Watching
  // the array itself says "unchanged" forever, because it is mutated in place.
  useSyncExternalStore(subscribeLayouts, layoutsVersion, layoutsVersion)
  // SAVED LAYOUTS ARE EVERYONE'S. They were admin-only — a gate on the screen,
  // never enforcement — until, told they live in each browser's own storage:
  // "if it stays only on your machine then just make this available for
  // everyone". Whoever saves a layout is the only one who ever sees it, so
  // there is nothing to keep from anybody.
  //
  // EXCEPT EXPORT AND IMPORT, which went back to admins: "keep the import
  // export only for admin". Read through the session, so signing in or out
  // redraws the header.
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const admin = isAdmin()
  //
  // FILTERED BY PRODUCT, like the shipped presets: shown where the current
  // product is one the layout HOLDS. Export still takes everything — it is a
  // backup, not a view.
  const allLayouts = LAYOUTS
  const layouts = allLayouts.filter((l) => layoutProducts(l).includes(product))
  // The bar's own: a hidden bar (the Fly's, for now) offers none — lib/presets.js.
  const mine = presetsShownFor(product)
  const hasBuiltIns = mine.length > 0

  const [msg, setMsg] = useState(null)
  // What was last RUN: its card is ringed. A preset key means nothing on
  // another product, and a saved layout belongs to none — see `ranShown`.
  const [ran, setRan] = useState(null)
  // The card under the pointer or the keyboard, for the smaller-ceiling warning.
  const [over, setOver] = useState(null)
  // The saved layout waiting on a yes.
  const [confirming, setConfirming] = useState(null)
  // A CLOUDS PRESET waiting on Replace or Add: "when they are clicking a
  // preset, it should ask if you want to replace the enitre ceiling with it or
  // u just want to add it as another set with the existing ceiling". Asked
  // only when there is something up to replace.
  const [asking, setAsking] = useState(null)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [folded, setFolded] = useState(readFolded)
  const fileRef = useRef()
  const box = useRef(null)
  // The strip as drawn, scaled (see `scale`): what is measured for presetStrip.
  const drawn = useRef(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const say = (t) => { setMsg(t); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(null), 6000) }

  // THE PICTURES. A preset's: what a click would place here and now — drawn at
  // once, and shot from below as soon as the shooter gets to it. The brush
  // changes a preset only by the model it arranges, so only that is in the key.
  const presetPlans = useMemo(() => {
    const g = gridOf(room)
    const blocked = new Set(obstructions)
    return mine.map((p) => {
      const { items } = presetPlacements(p.key, room, g, brushParams, blocked)
      return { p, items, plan: planShapes(items, g), key: shotKey(`p:${p.key}`, room, obstructions, brushParams?.model ?? '') }
    })
  }, [room, product, brushParams, obstructions]) // eslint-disable-line react-hooks/exhaustive-deps
  const layoutPlans = useMemo(() => {
    const g = gridOf(room)
    return layouts.map((l) => ({ l, items: l.doc?.items ?? [], plan: planShapes(l.doc?.items ?? [], g), key: shotKey(`l:${l.id}`, room) }))
  }, [room, layouts.map((l) => l.id).join('|'), layoutsVersion()]) // eslint-disable-line react-hooks/exhaustive-deps

  // ON EVERY PRODUCT: Save as preset is everyone's now, and there is a
  // ceiling to save on any product — as it was an admin's. A product with no
  // shipped presets and nothing saved shows the line saying how to start one.
  // In Preview it is away — still mounted, so it can slide out and back
  // rather than blink.
  const shows = !preview

  // Ask for the pictures not yet taken — only while the cards are showing.
  useSyncExternalStore(subscribeShots, shotsVersion, shotsVersion)
  const wanted = [...presetPlans, ...layoutPlans].map((x) => x.key).join('\n')
  useEffect(() => {
    if (!shows || folded) { wantShots([]); return }
    wantShots([...presetPlans, ...layoutPlans]
      .filter((x) => x.items.length)
      .map((x) => ({ key: x.key, items: x.items, room })))
  }, [shows, folded, wanted]) // eslint-disable-line react-hooks/exhaustive-deps

  // HOW LARGE IT IS DRAWN: by the canvas's size — "it should not appear very
  // small on big screen sizes, it should scale according to screen sizes".
  // The whole strip is scaled up from its foot (presetScale, lib/dial), so
  // every part keeps its place; the canvas is watched, as it widens and
  // narrows with the window and the sidebar.
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const host = box.current?.parentElement
    if (!host) return undefined
    const measure = () => {
      const k = presetScale(host.clientWidth, host.clientHeight)
      setScale((was) => (was === k ? was : k))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(host)
    return () => ro.disconnect()
  }, [])

  // WHERE IT STANDS — how tall, and how far in from the canvas's left edge —
  // for the bill of materials' lines to sit beside it, or above it. The canvas
  // is watched too: it widening moves the carousel along without changing its
  // size.
  useLayoutEffect(() => {
    if (!shows || !box.current || !drawn.current) { setStrip(null); return undefined }
    // The strip as DRAWN — the scaled box inside it — against the canvas.
    const el = drawn.current
    const canvas = box.current.parentElement
    const report = () => {
      const r = el.getBoundingClientRect()
      const host = canvas.getBoundingClientRect()
      const next = { h: Math.round(r.height), left: Math.round(r.left - host.left) }
      const was = useStore.getState().presetStrip
      if (!was || was.h !== next.h || was.left !== next.left) setStrip(next)
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    ro.observe(canvas)
    return () => { ro.disconnect(); setStrip(null) }
  // `scale`: drawn larger or smaller, it stands taller or shorter, and further
  // in — which a ResizeObserver does not see, the transform not being layout.
  }, [shows, setStrip, scale])

  const ranShown = (mine.some((p) => p.key === ran) || layouts.some((l) => l.id === ran)) ? ran : null
  const hovered = layouts.find((l) => l.id === over) ?? null
  const zone = roomZone(room)
  const saved = hovered ? zoneOf(hovered) : null
  // Worth saying BEFORE anything is dropped: a layout laid out in a bigger
  // ceiling is the usual reason half of it does not arrive.
  const smaller = saved && (saved.w > zone.w + 0.01 || saved.l > zone.l + 0.01)

  const runPreset = (k, add = false) => {
    const p = mine.find((x) => x.key === k)
    setAsking(null)
    if (!p) return
    // Ringed once it is run, not when it asks: Cancel places nothing.
    setRan(k)
    // Analytics (lib/tracking): which preset, and whether it went onto an
    // empty ceiling, beside what was up, or in its place.
    const mode = add ? 'add' : useStore.getState().items.length ? 'replace' : 'new'
    const { placed, skipped } = applyPreset(k, { add })
    trackEvent('preset_applied', { preset: k, preset_name: p.label, kind: 'preset', product, mode, placed, skipped })
    say(placed
      ? `${p.label}${add ? ' added' : ''}: ${placed} set${placed === 1 ? '' : 's'}${skipped ? `, ${skipped} did not fit` : ''}`
      : add ? `${p.label} has no room beside what is up` : `${p.label} does not fit this ceiling`)
  }
  const commitLayout = (id) => {
    setRan(id)
    const mode = useStore.getState().items.length ? 'replace' : 'new'
    const { placed, skipped } = applyLayout(id)
    const l = layouts.find((x) => x.id === id)
    trackEvent('preset_applied', { preset: id, preset_name: l?.name ?? null, kind: 'saved', product, mode, placed, skipped })
    say(placed
      ? `${l?.name ?? 'Layout'}: ${placed} set${placed === 1 ? '' : 's'}${skipped ? `, ${skipped} did not fit` : ''}`
      : `${l?.name ?? 'That layout'} does not fit this ceiling`)
    setConfirming(null)
  }
  const run = (k) => {
    setConfirming(null)
    setAsking(null)
    if (mine.some((p) => p.key === k)) {
      // the clouds' presets ask, with something up: replace it, or add to it
      if (product === 'clouds' && items.length) { setAsking(k); return }
      runPreset(k)
      return
    }
    if (!layouts.some((l) => l.id === k)) return
    // ASKED ONLY OF THE LIST YOU CAN ADD TO. The shipped presets replace
    // without a question, which is fine for a list nobody can change; a
    // mis-click on your own layout costs a ceiling you built.
    if (!items.length) commitLayout(k)
    else setConfirming(k)
  }
  const doSave = () => {
    const l = saveLayout(name)
    setNaming(false)
    setName('')
    if (!l) say('This browser refused to store it — private window, or storage full')
    else { setRan(l.id); say(`Saved as “${l.name}”`) }
  }
  const doExport = () => {
    const blob = new Blob([exportLayouts()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'univicoustic-layouts.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const onFile = (e) => {
    const f = e.target.files?.[0]
    e.target.value = '' // so the same file can be picked twice
    if (!f) return
    const r = new FileReader()
    r.onload = () => {
      try {
        const { added, skipped } = importLayouts(String(r.result))
        say(`${added} layout${added === 1 ? '' : 's'} added${skipped ? `, ${skipped} unreadable` : ''}`)
      } catch (err) {
        say(err.message)
      }
    }
    r.readAsText(f)
  }
  const fold = (v) => { setFolded(v); writeFolded(v) }

  // ONE ROW ROUND THE DIAL: the shipped presets, then the saved layouts —
  // each of those tagged, where there are both.
  const cards = [
    ...presetPlans.map(({ p, plan, key }) => ({
      id: p.key, kind: 'preset', label: p.label, plan, shot: shotOf(key), on: ranShown === p.key,
    })),
    ...layoutPlans.map(({ l, plan, key }) => ({
      id: l.id, kind: 'saved', label: l.name, plan, shot: shotOf(key), on: ranShown === l.id,
      tag: hasBuiltIns ? 'Saved' : null,
      onDelete: () => {
        const gone = l.name
        deleteLayout(l.id)
        if (ran === l.id) setRan(null)
        if (confirming === l.id) setConfirming(null)
        say(`Deleted “${gone}”`)
      },
    })),
  ]
  // It opens on what was last applied, if that is here, else on the first.
  const start = Math.max(0, cards.findIndex((c) => c.on))

  // THE QUESTIONS, IN A POPUP (PresetQuestion): a clouds preset with sets up
  // asks Replace or Add; a saved layout over sets up asks before it replaces
  // them. Only while the strip is showing: in Preview it is away.
  const asked = shows && asking ? mine.find((x) => x.key === asking) ?? null : null
  const confirmed = shows && confirming ? layouts.find((l) => l.id === confirming) ?? null : null
  const n = items.length
  const sets = `${n} set${n === 1 ? '' : 's'}`
  const them = n === 1 ? 'it' : 'them'
  const question = asked ? (
    <PresetQuestion
      id={asked.key} data-preset-ask={asked.key}
      card={cards.find((c) => c.id === asked.key)}
      title={asked.label}
      onCancel={() => setAsking(null)}
      actions={(
        <>
          <button type="button" data-preset-add data-preset-default className={`${qbtn} bg-accent text-on-accent hover:bg-accent-600`} onClick={() => runPreset(asked.key, true)}>Add</button>
          {/* Replace in the danger colour's soft form (bits' Button
              "danger"): in the light theme the accent is the brand red, and
              two solid reds side by side read as one button twice. */}
          <button type="button" data-preset-replace className={`${qbtn} bg-danger/15 text-danger hover:bg-danger/25`} onClick={() => runPreset(asked.key)}>Replace</button>
        </>
      )}
    >
      There {n === 1 ? 'is' : 'are'} {sets} on the ceiling. Replace {them} with this preset, or add it beside {them}?
      <span className="mt-1 block text-[11px] text-txt-3">Ctrl+Z undoes either.</span>
    </PresetQuestion>
  ) : confirmed ? (
    <PresetQuestion
      id={confirmed.id} data-preset-confirm={confirmed.id}
      card={cards.find((c) => c.id === confirmed.id)}
      title={confirmed.name}
      onCancel={() => setConfirming(null)}
      actions={(
        <button type="button" data-preset-confirm-replace data-preset-default className={`${qbtn} bg-danger text-on-accent hover:bg-danger/90`} onClick={() => commitLayout(confirmed.id)}>Replace</button>
      )}
    >
      It replaces the {sets} on the ceiling. Ctrl+Z undoes it.
      {(() => {
        const z = zoneOf(confirmed)
        return z && (z.w > zone.w + 0.01 || z.l > zone.l + 0.01) ? (
          <span data-preset-question-smaller className="mt-1 block text-[11px] text-amber-500">
            This ceiling is smaller than the one it was laid out in: expect some sets not to fit.
          </span>
        ) : null
      })()}
    </PresetQuestion>
  ) : null
  // One line at the top, for whatever answers what was just done.
  // Each on a chip of its own: there is no panel behind them any more.
  const line = smaller ? (
    <span data-preset-smaller className={`inline-block max-w-full truncate align-middle text-[11px] text-amber-400/80 ${chip}`}>
      This ceiling is smaller than the one it was laid out in — expect some sets not to fit.
    </span>
  ) : msg ? (
    <span data-preset-msg className={`inline-block max-w-full truncate align-middle text-[11px] text-amber-400/80 ${chip}`}>{msg}</span>
  ) : null

  return (
    // CENTRED, AND ONLY AS WIDE AS THE DIAL — asked for as "reduce the
    // container size, reduce the width too", the cards kept as they are. It
    // ran the canvas's full width, most of it empty either side of the drum;
    // 490 px holds the drum, its arrows and the header line. Never wider than
    // the canvas, less 12 px a side.
    //
    // NO PANEL BEHIND IT — asked for as "make the carousel background
    // transparent": no fill, no outline, no shadow, so the cards stand over
    // the 3D view. And CLICKS GO THROUGH what is not a control: a box nobody
    // can see should not stop a drag on the view behind it. Every button and
    // field in it takes its own clicks; a drag or a wheel that starts on a
    // card still reaches the dial, by bubbling.
    <div
      ref={box}
      data-preset-strip={!shows ? 'away' : folded ? 'folded' : 'open'}
      data-preset-scale={scale}
      // Away: below the bottom edge, faded, and out of reach — inert, and
      // its controls no longer taking clicks.
      inert={shows ? undefined : true}
      // SCALED by --preset-k (see `scale` above), on the box inside, from
      // its foot. Laid out 1/k as wide, so drawn it still fits the canvas less
      // 12 px a side; sent away by its height as DRAWN, or a scaled strip
      // would still show its top.
      style={{ '--preset-k': scale }}
      className={`pointer-events-none absolute bottom-3 left-1/2 z-[15] w-[min(490px,calc((100%-24px)/var(--preset-k)))] -translate-x-1/2 transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
        shows
          ? 'translate-y-0 opacity-100 [&_button]:pointer-events-auto [&_input]:pointer-events-auto'
          : 'translate-y-[calc(100%*var(--preset-k)+24px)] opacity-0'}`}
    >
      {/* The scale on a box of its own, with no transition: on the strip
          itself, the slide's transition eased every change of size in — a
          grow on every load — and the strip was measured mid-way. */}
      <div ref={drawn} data-preset-drawn className="origin-bottom" style={{ transform: `scale(${scale})` }}>
        {question}
        {/* THE HEADER'S WORDS ON CHIPS, like its buttons beside them: with no
            panel behind them they stood on whatever the view showed there, and
            the dark theme's pale text was faint on a light ceiling. A halo was
            tried first; dark round pale letters on a light view read as a
            smudge. */}
        <div className="flex h-[22px] items-center gap-2 px-1">
          <button
            type="button"
            data-preset-fold
            aria-expanded={!folded}
            onClick={() => fold(!folded)}
            // the walkthrough review's tooltip: "Choose a ready-made layout,
            // or save your own as a preset"
            title={`${folded ? 'Show' : 'Hide'} the layout presets. Choose a ready-made layout, or save your own as a preset.`}
            className={`flex shrink-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-txt-2 transition-colors hover:text-accent ${chip}`}
          >
            Layout presets
            <span aria-hidden="true" className={`text-[9px] transition-transform ${folded ? '' : 'rotate-180'}`}>&#9650;</span>
          </button>
          <div className="min-w-0 flex-1">{line}</div>
          {naming ? (
            <span className="flex shrink-0 items-center gap-1.5">
              <input
                autoFocus
                value={name}
                placeholder="Name this preset"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); doSave() }
                  else if (e.key === 'Escape') { e.preventDefault(); setNaming(false); setName('') }
                }}
                className="h-5 w-40 rounded-md border border-line bg-surface-2 px-2 text-[10px] text-txt outline-none focus:border-accent/60"
              />
              <button type="button" className={`${btn} border-accent bg-accent text-on-accent`} onClick={doSave}>Save</button>
              <button type="button" className={outline} onClick={() => { setNaming(false); setName('') }}>Cancel</button>
            </span>
          ) : (
            <span className="flex shrink-0 items-center gap-1.5">
              {/* "Save as preset", as asked — it was "Save this ceiling", which
                  read as Save draft, the Drafts save. */}
              <button
                type="button" data-preset-save className={outline}
                disabled={!items.length}
                title={items.length ? 'Save the ceiling as it stands, as a preset of your own' : 'Place something first'}
                onClick={() => { setName(''); setNaming(true); fold(false) }}
              >
                Save as preset
              </button>
              {/* Export and Import stay an ADMIN's: "keep the import export
                  only for admin". Moving presets between browsers in a file is
                  the curator's job; saving and using them is everyone's. */}
              {admin && (
                <>
                  <button type="button" data-preset-export className={outline} disabled={!allLayouts.length} onClick={doExport}>Export</button>
                  <input ref={fileRef} type="file" accept="application/json" onChange={onFile} className="hidden" />
                  <button type="button" data-preset-import className={outline} onClick={() => fileRef.current?.click()}>Import</button>
                </>
              )}
            </span>
          )}
        </div>

        {!folded && (cards.length ? (
          // A fresh dial for each product, opened on what was last applied.
          <Dial key={product} cards={cards} start={start} onPick={run} onHover={setOver} />
        ) : (
          <div className="flex h-[78px] items-center px-1 text-[11px] text-txt-3">
            <span className={chip}>No presets for this product yet — Save as preset keeps one here.</span>
          </div>
        ))}
      </div>
    </div>
  )
}
