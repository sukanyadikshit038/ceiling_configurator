// Two buttons by the X × Y — "fill rest of the ceiling, fill whole ceiling" —
// that lay the brush's product across the ceiling in one go. How they lay it
// is the store's: see fillPlacements. On the BRUSH only, as the X × Y is.
//
// Faded until the product is fully chosen, as Place is: a fill is a lot of
// sets, and every one of them would be the half-specified thing. Each says
// what it did, under the two, for a few seconds — the sets land wherever the
// ceiling is free, which is not always where anyone is looking.

import { useEffect, useRef, useState } from 'react'
import { Button } from './bits.jsx'
import { useStore, productMissing } from '../lib/store.js'
import { XY_WORDS } from './XYField.jsx'

const TILES = { one: 'tile block', many: 'tile blocks' }

export default function FillButtons({ type }) {
  const brush = useStore((s) => s.brush)
  const fillCeiling = useStore((s) => s.fillCeiling)
  const missing = productMissing(brush)
  const ready = !missing.length
  const words = type === 'tiles' ? TILES : XY_WORDS[type] ?? { one: 'set', many: 'sets' }
  const [said, setSaid] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const say = (t) => { setSaid(t); clearTimeout(timer.current); timer.current = setTimeout(() => setSaid(null), 5000) }

  const run = (e, whole) => {
    // In the sidebar's form a button in a step is a choice, and this is not one.
    e.stopPropagation()
    e.preventDefault()
    const { placed } = fillCeiling(whole)
    const n = `${placed} ${placed === 1 ? words.one : words.many}`
    say(placed
      ? (whole ? `Filled the ceiling: ${n}` : `Filled the rest: ${n}`)
      : (whole ? `No ${words.one} fits this ceiling` : `No room left for another ${words.one}`))
  }
  const why = ready ? null : `Choose ${missing[0].toLowerCase()} first`

  return (
    <div data-fill className="mt-2">
      {/* Side by side, the same height: "Fill rest of the ceiling" takes two
          lines at the sidebar's width, and its neighbour stretches to match. */}
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          variant="outline"
          data-fill-rest
          disabled={!ready}
          title={why ?? `Lay ${words.many} across the free ceiling, in line, as the X × Y lays them`}
          onClick={(e) => run(e, false)}
          className="min-h-8 px-2 py-1 text-center text-[11px] leading-tight"
        >
          Fill rest of the ceiling
        </Button>
        <Button
          variant="outline"
          data-fill-whole
          disabled={!ready}
          title={why ?? `Replace everything on the ceiling with ${words.many}, wall to wall. Undo brings it back.`}
          onClick={(e) => run(e, true)}
          className="min-h-8 px-2 py-1 text-center text-[11px] leading-tight"
        >
          Fill whole ceiling
        </Button>
      </div>
      {said && <p data-fill-said className="mt-1 text-[11px] text-txt-3" role="status">{said}</p>}
    </div>
  )
}
