// The product chooser, over the canvas's top-LEFT corner, under the bill of
// materials' totals.
//
// Asked for: "the product selector button would be above the angle cube at top
// right corner. there will be two lines: current product and below it will the
// add product button on clicking which we will get a drop down and side panel
// will change according to that". Then, on a screenshot with the spot ringed:
// "move the product thing from right to the left at the marked position" —
// under the totals (Units · Ceiling · Covered). Decided with the user:
//   - it REPLACES the sidebar's Product section, which is gone;
//   - "current product" is the one being set up — the product the sidebar is
//     showing — not every product on the ceiling;
//   - Add product lists the OTHER products, a coming-soon one greyed.
//
// Picking one goes through setProduct, exactly as the sidebar's dropdown did:
// the sidebar's form becomes that product's, starting blank, and what is
// already on the ceiling stays.

import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store.js'
import { PRODUCT_TYPES } from '../lib/catalog.js'

export default function ProductSwitcher() {
  const type = useStore((s) => s.brush.type)
  const setProduct = useStore((s) => s.setProduct)
  // GONE IN PREVIEW, with the sidebar and the presets: asked for on a
  // screenshot with this card ringed, "hide that too in preview mode". It is
  // the sidebar's question — which product it is setting up — so it goes the
  // way the sidebar does, off to the left, and comes back with it.
  const preview = useStore((s) => s.preview)
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const btn = useRef(null)

  // Its list does not wait open behind Preview.
  useEffect(() => { if (preview) setOpen(false) }, [preview])

  // Shut on a press anywhere else, or Esc — the top bar's menus' rule.
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const current = PRODUCT_TYPES[type]
  const others = Object.values(PRODUCT_TYPES).filter((t) => t.id !== type)
  const choose = (t) => {
    if (t.comingSoon) return
    setOpen(false)
    setProduct(t.id)
  }

  return (
    <div
      ref={box}
      data-product-switcher={preview ? 'away' : ''}
      // Away: slid out past the left edge, faded, inert and taking no
      // clicks — at the sidebar's pace, so the two leave together.
      inert={preview ? true : undefined}
      // 12 px in from the left, like the totals; 44 px down, under them. The
      // totals are one row of 24 px tiles from 12 px down, and folded away
      // they are one 24 px button in the same place — so 12 + 24 + 8 either
      // way.
      className={`absolute left-3 top-[44px] z-20 w-[168px] rounded-xl border border-line bg-surface/95 p-2 shadow-md transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
        preview ? 'pointer-events-none -translate-x-[calc(100%+24px)] opacity-0' : 'pointer-events-auto translate-x-0 opacity-100'}`}
    >
      {/* LINE ONE: the product being set up. */}
      <div data-current-product className="px-1 pb-1.5" title={current?.hint}>
        <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-txt-3">Current product</div>
        <div className="truncate text-[13px] font-semibold text-txt">{current?.label ?? '—'}</div>
      </div>

      {/* LINE TWO: Add product, and its list under it. */}
      <button
        ref={btn}
        type="button"
        data-add-product
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Set up another product — the sidebar changes to it; what is on the ceiling stays"
        // RED, the accent, whether open or not — asked for as "make the bg of
        // the add button red instead of white". Open, it takes the darker
        // hover step, so open still looks different from shut.
        className={`flex h-7 w-full items-center gap-1.5 rounded-md border px-2 text-[11px] font-semibold text-on-accent transition-colors ${
          open
            ? 'border-accent-600 bg-accent-600'
            : 'border-accent bg-accent hover:border-accent-600 hover:bg-accent-600'
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M8 3v10M3 8h10" />
        </svg>
        <span className="flex-1 text-left">Add product</span>
        <span aria-hidden="true" className={`text-[9px] transition-transform ${open ? 'rotate-180' : ''}`}>&#9660;</span>
      </button>

      {open && (
        <div
          role="menu"
          data-product-menu
          // Hung from its LEFT edge, so the wider list opens over the canvas
          // and not back over the sidebar.
          className="absolute left-0 top-[calc(100%+6px)] w-[220px] rounded-lg border border-line bg-surface-2 p-1.5 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.45)]"
        >
          {others.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitem"
              data-product-option={t.id}
              aria-disabled={t.comingSoon ? 'true' : undefined}
              onClick={() => choose(t)}
              className={`flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors ${
                t.comingSoon ? 'cursor-not-allowed opacity-50' : 'hover:bg-fill'}`}
            >
              <span className="text-[12px] font-medium text-txt">{t.label}</span>
              <span className="text-[11px] text-txt-3">{t.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
