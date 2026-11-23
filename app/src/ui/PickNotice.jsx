// Says so, over the canvas, whenever the sets CANNOT be picked — and offers the
// way back.
//
// Reported: "sometimes I can't select the models on the ceiling; when I hover
// it doesn't even show the outline … it works when I reload". Two states turn
// hovering and picking off on purpose, and neither survives a reload:
//
//   Preview     — sets stop taking clicks, so a drag on one orbits the camera.
//                 Its button sits right beside Walls, Outline and Measure, and
//                 nothing on the canvas said it was on.
//   Space-pan   — while Space is held, a drag pans and sets are not picked. If
//                 the key-up is ever missed, it stays on with nothing held.
//
// A long session of every other action left picking working, so these are
// the states to make impossible to miss. Each notice names its state and has
// the button that ends it.
//
// PLACE, TOO. Asked for as "remove the select button from the tool section —
// for place, we just need an info tile like the preview one: whenever we are
// in place mode, it will say you are in Place, either press Esc or click the
// button". A click on a set in Place does not pick it either — it places, or
// is refused — so it is the same kind of state, said the same way, and its
// button is now the way out that the Select button was. Last of the three:
// Preview and a held Space each say why a click is not doing what it would.
// Short, in the words asked for: what to click to place is on the Place button.
//
// CLEAR OF THE BILL OF MATERIALS. The totals run along the top-left at the
// same height, and on a canvas not wide enough for both the notice sat on
// them — found with a baffle on the ceiling, where "Baffle run" was cut off.
// Place is where the app opens, so that would be most of the time. Where they
// would meet, the notice drops below the totals; where there is room, it
// stays level with them. The Current product card under the totals is passed
// the same way, on a canvas narrow enough to reach it.
//
// AND THE SELECTION BAR, top right. Placing a set selects it, and Place stays
// on, so the bar and this notice are up together — and on a laptop-width
// canvas they met, the bar over the notice's end (reported on a screenshot:
// "you see the overlap"). It is passed the same way: where they would meet,
// the notice drops below the bar, notes and all.

import { useLayoutEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store.js'

const GAP = 8

export default function PickNotice() {
  const preview = useStore((s) => s.preview)
  const setPreview = useStore((s) => s.setPreview)
  const spacePan = useStore((s) => s.spacePan)
  const setSpacePan = useStore((s) => s.setSpacePan)
  const placing = useStore((s) => s.tool === 'place')
  const setTool = useStore((s) => s.setTool)
  const box = useRef(null)
  const [drop, setDrop] = useState(null)

  const [kind, text, action, act] = preview
    ? ['preview', 'Preview is on — sets can\'t be hovered, selected or moved.', 'Turn off Preview', () => setPreview(false)]
    : spacePan
      ? ['space', 'Space is held — dragging pans the view, and sets can\'t be selected.', 'Release', () => setSpacePan(false)]
      : placing
        ? ['place', 'You\'re in Place mode — press Esc or', 'Exit Place', () => setTool('select')]
        : [null]

  // Measured, not guessed: the totals are as wide as their numbers, they come
  // and go with the sets (and with their own hide button), and the notice is
  // as wide as its words. Worked out from where the notice WOULD sit, 12 px
  // down, never from where it is, so moving it cannot move the answer: it
  // starts there and steps below each thing in its way, top to bottom.
  useLayoutEffect(() => {
    const me = box.current
    const main = me?.parentElement
    if (!me || !main) return undefined
    const seen = new Set()
    const fit = () => {
      // The totals are BomTiles' own top-level elements, children of the
      // canvas; the product card is the scene's; the selection bar is a child
      // of the canvas that comes and goes with the selection.
      const near = [...main.querySelectorAll(':scope > [data-bom-totals], :scope > [data-bom-show], [data-product-switcher], [data-selection-bar]')]
      for (const e of near) if (!seen.has(e)) { seen.add(e); ro.observe(e) }
      const a = me.getBoundingClientRect()
      const m = main.getBoundingClientRect()
      const home = m.top + 12
      let y = home
      for (const r of near.map((e) => e.getBoundingClientRect()).sort((p, q) => p.top - q.top)) {
        const across = r.right + GAP > a.left && r.left < a.right + GAP
        if (across && r.top < y + a.height + GAP && r.bottom + GAP > y) y = r.bottom + GAP
      }
      setDrop(y === home ? null : Math.round(y - m.top))
    }
    const ro = new ResizeObserver(fit)
    ro.observe(main)
    ro.observe(me)
    const mo = new MutationObserver(fit)
    mo.observe(main, { childList: true })
    fit()
    return () => { ro.disconnect(); mo.disconnect() }
  }, [kind])

  if (!kind) return null

  return (
    <div
      ref={box}
      data-pick-notice={kind}
      data-dropped={drop != null ? '' : undefined}
      role="status"
      style={drop != null ? { top: drop } : undefined}
      className="absolute left-1/2 top-3 z-[15] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface/95 py-1 pl-3 pr-1 text-[11px] text-txt-2 shadow-md"
    >
      <span>{text}</span>
      <button
        type="button"
        data-pick-notice-action
        onClick={act}
        title={kind === 'place' ? 'Leave Place (Esc)' : undefined}
        className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-on-accent hover:bg-accent-600"
      >
        {action}
      </button>
    </div>
  )
}
