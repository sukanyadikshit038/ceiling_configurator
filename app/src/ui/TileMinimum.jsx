// THE CEILING'S TILES, SHORT OF THEIR MINIMUM — a reminder over the canvas.
//
// A ceiling's tiles of either size are 8 at least — 600 x 600 in eights,
// 600 x 1200 in fours (see
// lib/tiles: "we want minimum 8 and if there are 8 total ceiling ones on the
// ceiling then only u can do stuff like 2x2"). Placing is held to it, but a
// delete is not: "they can delete, but there will be reminder saying place X
// more to continue". So, while the ceiling has some tiles of a size and not a
// total it may be — under the minimum, or (a tile deleted on its own) not in
// fours — this says how many more, and goes when they are up, or when the
// last of them is taken down.

import { useStore } from '../lib/store.js'
import { tileShortfall } from '../lib/tiles.js'
import { aboveStrip } from '../lib/bom.js'

export default function TileMinimum() {
  // the items, then the sum: a selector handing back a new list each time
  // would never settle
  const items = useStore((s) => s.items)
  // Just above the layout presets, as tall as they are drawn (they grow with
  // the canvas); 150 px up while they are not drawn.
  const strip = useStore((s) => s.presetStrip)
  const short = tileShortfall(items)
  if (!short.length) return null
  return (
    <div
      data-tile-minimum
      role="status"
      style={{ bottom: aboveStrip(strip, 150) }}
      className="pointer-events-none absolute left-1/2 z-[16] flex -translate-x-1/2 flex-col items-center gap-1"
    >
      {short.map((t) => (
        <div
          key={t.size}
          data-tile-minimum-size={t.size}
          className="whitespace-nowrap rounded-full border border-amber-400/60 bg-surface/95 px-3 py-1 text-[11px] text-txt-2 shadow-md"
        >
          Ceiling tiles: {t.onCeiling} of {t.label} on the ceiling —{' '}
          <span className="font-semibold text-txt">place {t.more} more to continue</span> ({t.min} at least, in multiples of {t.step}).
        </div>
      ))}
    </div>
  )
}
