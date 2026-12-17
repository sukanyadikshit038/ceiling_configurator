// SINGLE FLIES, IN SIXES — what the user sees of a batch besides the progress
// in the Place notice (PickNotice): the question when leaving part-way, and a
// passing word when a batch is finished, deleted whole, or refused a copy.
//
// Asked for: "if they doesnt place them in the number they have decided,
// nothing would be applied". Decided with the user: ask, then remove.
// See flyBatch in the store and "single flies, in batches" in lib/fly.js.

import { useEffect, useState } from 'react'
import { useStore } from '../lib/store.js'
import { Button } from './bits.jsx'
import { aboveStrip } from '../lib/bom.js'

/** How long a passing word stays up. */
export const FLY_NOTE_MS = 4000

export default function SingleFlyBatch() {
  const ask = useStore((s) => s.batchLeave)
  const answer = useStore((s) => s.answerBatchLeave)
  const note = useStore((s) => s.flyNote)
  // Just above the layout presets, as tall as they are drawn; 112 px up
  // while they are not drawn.
  const strip = useStore((s) => s.presetStrip)
  const [, tick] = useState(0)
  // The note goes after its time, from when it was said.
  useEffect(() => {
    if (!note) return undefined
    const t = setTimeout(() => tick((n) => n + 1), Math.max(0, FLY_NOTE_MS - (Date.now() - note.at)) + 30)
    return () => clearTimeout(t)
  }, [note])
  const shown = note && Date.now() - note.at < FLY_NOTE_MS ? note : null

  // Escape keeps placing: the safe answer, and what Escape means in a dialog.
  useEffect(() => {
    if (!ask) return undefined
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); answer(false) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [ask, answer])

  return (
    <>
      {shown && (
        <div
          data-fly-note
          role="status"
          style={{ bottom: aboveStrip(strip, 112) }}
          className="pointer-events-none absolute left-1/2 z-[16] -translate-x-1/2 whitespace-nowrap rounded-full border border-line bg-surface/95 px-3 py-1 text-[11px] text-txt-2 shadow-md"
        >
          {shown.text}
        </div>
      )}
      {ask && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-scrim/40 px-4" data-fly-batch-leave>
          <div role="alertdialog" aria-modal="true" aria-labelledby="fly-batch-leave-title"
            className="w-[340px] rounded-xl border border-line bg-surface p-4 shadow-xl">
            <h2 id="fly-batch-leave-title" className="font-display text-[14px] font-semibold text-txt">
              Leave the single flies part-placed?
            </h2>
            <p className="mt-2 text-[12px] leading-relaxed text-txt-2">
              You&apos;ve placed {ask.placed} of {ask.total}. Single flies only count once all {ask.total} are
              placed — leaving now removes the {ask.placed} placed.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" className="h-8 px-3" data-fly-batch-keep onClick={() => answer(false)}>
                Keep placing
              </Button>
              <Button variant="solid" className="h-8 px-3" data-fly-batch-remove onClick={() => answer(true)}>
                Remove them and leave
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
