// The Paint tool's button: a paint bucket on the right of the canvas, under
// Ortho, in the column under the view cube.
//
// Asked for: "keep the paint button as a bucket icon on the right side under
// ortho button". It was a button in the Tool panel with its options in a panel
// under it; now the bucket picks the tool up, and its options — Pick from a
// set, or Custom — open beside it, to its left, over the canvas. That is the
// first ask too: "a paint icon and on clicking it, it will show u option for
// either custom or pick an existing paint".
//
// One button, three states:
//   - not painting: a click picks the tool up and opens the options;
//   - painting, options open: a click puts the tool down (as Esc and Done do);
//   - painting, options hidden: a click opens them again.
// The options can be hidden while painting so they are not over the sets being
// clicked; the bar at the top of the canvas still says what is in hand.

import { useState } from 'react'
import { useStore } from '../lib/store.js'
import { PaintOptions } from './PaintPanel.jsx'

/** A tipped paint bucket with a drip — the ISC-licensed Lucide "paint-bucket". */
export function BucketIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      viewBox="0 0 24 24" className={className} aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    >
      <path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z" />
      <path d="m5 2 5 5" />
      <path d="M2 13h15" />
      <path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z" />
    </svg>
  )
}

export default function PaintButton() {
  const tool = useStore((s) => s.tool)
  const setTool = useStore((s) => s.setTool)
  // Nothing on the ceiling can be picked in Preview, so there is nothing to
  // paint; the bucket goes with the pick boxes.
  const preview = useStore((s) => s.preview)
  const painting = tool === 'paint'
  const [open, setOpen] = useState(true)
  if (preview) return null

  const onClick = () => {
    if (!painting) { setTool('paint'); setOpen(true); return }
    if (!open) { setOpen(true); return }
    setTool('select')
  }

  return (
    <div className="relative">
      <button
        type="button"
        data-view-paint
        onClick={onClick}
        aria-pressed={painting}
        aria-label={painting ? 'Paint — put the tool down' : 'Paint — copy a finish onto sets'}
        title={painting
          ? (open ? 'Painting. Click to put the tool down (Esc).' : 'Painting. Click for the paint options.')
          : 'Paint: pick a finish off a set, or choose one, then click sets to paint them'}
        className={`pointer-events-auto flex h-8 w-8 items-center justify-center rounded-md border shadow-sm transition-colors ${
          painting
            ? 'border-accent bg-accent text-on-accent'
            : 'border-line bg-surface/90 text-txt-2 hover:border-accent hover:text-accent'
        }`}
      >
        <BucketIcon />
      </button>

      {painting && open && (
        // To the LEFT of the column, its top level with the bucket, and never
        // taller than the canvas below it: the custom picker scrolls inside.
        <div
          data-paint-popover
          className="pointer-events-auto absolute right-[calc(100%+10px)] top-0 flex max-h-[calc(100vh-300px)] w-[280px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
        >
          <header className="flex shrink-0 items-center justify-between border-b border-line-soft px-3.5 py-2">
            <span className="font-display text-[12px] font-semibold uppercase tracking-[0.12em] text-txt-2">Paint</span>
            <button
              type="button"
              data-paint-hide
              onClick={() => setOpen(false)}
              aria-label="Hide the paint options"
              title="Hide the options — keep painting. The bucket brings them back."
              className="flex h-6 w-6 items-center justify-center rounded-md text-txt-3 transition-colors hover:bg-fill hover:text-txt"
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </header>
          <div className="min-h-0 overflow-y-auto px-3.5 py-3">
            <PaintOptions />
          </div>
        </div>
      )}
    </div>
  )
}
