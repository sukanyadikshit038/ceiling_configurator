// What the paint tool is holding, and what the last click did — over the canvas,
// top centre, where the clicking is. The panel on the left is where a paint is
// chosen; this is where somebody painting looks.
//
// The note says why a click did nothing ("Picked from a cloud — it paints
// clouds only") as well as when it worked, and fades after a few seconds. It is
// keyed on the store's counter, so the same refusal twice shows twice.

import { useEffect, useState } from 'react'
import { useStore } from '../lib/store.js'
import { paintLabel } from '../lib/paint.js'
import { PaintSwatch } from './PaintPanel.jsx'

const NOTE_MS = 4000

/** The paint in hand and the last note — on the ceiling, or in Isolate's header. */
export function PaintStatus({ onDone = null, part = null }) {
  const paint = useStore((s) => s.paint)
  const paintMode = useStore((s) => s.paintMode)
  const note = useStore((s) => s.paintNote)
  // SHOWN FOR NOTE_MS FROM WHEN IT WAS SAID, worked out from the note's own
  // time rather than held in state here: a copy kept here and cleared by a
  // timer went missing a second after the click in the browser test, with the
  // store still holding it. Now the only state is a tick to re-render when the
  // time is up.
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!note?.at) return undefined
    const left = NOTE_MS - (Date.now() - note.at)
    if (left <= 0) return undefined
    const t = setTimeout(() => setTick((k) => k + 1), left + 20)
    return () => clearTimeout(t)
  }, [note?.n, note?.at]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = note?.at && Date.now() - note.at < NOTE_MS ? note : null

  const what = paint
    ? paintLabel(paint)
    : part || paintMode === 'pick'
      ? `Click a ${part ?? 'set'} to pick up its finish`
      : 'Choose a finish in the Paint panel'

  return (
    <div className="pointer-events-none flex flex-col items-center gap-1">
      <div
        data-paint-bar
        className="pointer-events-auto flex h-8 items-center gap-2 rounded-full border border-line bg-surface/95 py-1 pl-1.5 pr-1 text-[11px] text-txt-2 shadow-md"
      >
        <PaintSwatch paint={paint} className="h-5 w-5" />
        <span className="max-w-[300px] truncate font-medium text-txt" title={what}>{what}</span>
        {onDone && (
          <button
            type="button"
            data-paint-done
            onClick={onDone}
            title="Put the paint tool down (Esc)"
            className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-semibold text-txt-2 transition-colors hover:border-accent hover:text-accent"
          >
            Done
          </button>
        )}
      </div>
      {shown && (
        <span
          key={shown.n}
          data-paint-note={shown.ok ? 'ok' : 'refused'}
          className={`max-w-[420px] rounded-full bg-surface/95 px-2.5 py-0.5 text-center text-[10px] shadow-sm ${shown.ok ? 'text-txt-2' : 'text-danger'}`}
        >
          {shown.text}
        </span>
      )}
    </div>
  )
}

export default function PaintBar() {
  const tool = useStore((s) => s.tool)
  const focusId = useStore((s) => s.focusId)
  const setTool = useStore((s) => s.setTool)
  if (tool !== 'paint' || focusId) return null
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-[15] -translate-x-1/2">
      <PaintStatus onDone={() => setTool('select')} />
    </div>
  )
}
