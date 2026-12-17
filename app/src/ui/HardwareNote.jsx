// The suspension drawn on the ceiling is a guide, not the hardware supplied —
// said in the canvas's bottom-right corner.
//
// Asked for, from the testers' notes: "Show info box of how the hardware will
// be different in reality", then "it will be on the right bottom". The wires,
// rods, rails, grids and fixings drawn are modelled to show how each product
// hangs; what goes up on site is specified for the job.
//
// FOLDED to one line, a chip with an ⓘ, so it does not sit over the ceiling
// at full length all the time; pressed, the explanation opens above it, and
// pressed again it shuts. Only once something is placed: on an empty ceiling
// there is no hardware to explain. Shown in Preview too — a client is who it
// is for.
//
// In the corner, beside the layout presets where they leave it room, else
// lifted above them (notePlace in lib/bom.js), as the bill of materials is in
// the other corner.

import { useId, useState } from 'react'
import { useStore } from '../lib/store.js'
import { notePlace, NOTE_W } from '../lib/bom.js'

/** What the note says: the chip's line, and the explanation behind it. */
export const HARDWARE_NOTE = Object.freeze({
  chip: 'Hardware shown is indicative',
  title: 'About the hardware',
  lines: Object.freeze([
    'The wires, rods, rails, grids and fixings drawn here show how each product hangs. They are a guide, not the exact hardware that will be supplied.',
    'The real hardware — its type, length and finish, and the number and position of its fixing points — depends on the product, the ceiling it hangs from and the site.',
    'Confirm the hardware specification with UniVicoustic before ordering or installing.',
  ]),
})

export default function HardwareNote() {
  const placed = useStore((s) => s.items.length > 0)
  const strip = useStore((s) => s.presetStrip)
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!placed) return null
  return (
    <div
      data-hardware-note={open ? 'open' : 'folded'}
      // Clicks go through all but the chip and the open note, as they do round
      // the presets: a box nobody can see should not stop a drag on the view.
      className="pointer-events-none absolute right-3 z-[14] flex max-w-[calc(100%-24px)] flex-col items-end gap-1.5"
      style={{ bottom: notePlace(strip) }}
    >
      {open && (
        <div
          id={id}
          role="note"
          data-hardware-note-panel
          className="pointer-events-auto w-[280px] max-w-full rounded-lg border border-line bg-surface/95 p-3 text-[11px] leading-relaxed text-txt-2 shadow-md"
        >
          <div className="mb-1 font-semibold text-txt">{HARDWARE_NOTE.title}</div>
          <ul className="space-y-1">
            {HARDWARE_NOTE.lines.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
      )}
      <button
        type="button"
        data-hardware-note-chip
        aria-expanded={open}
        aria-controls={id}
        title={open ? 'Hide the note about the hardware' : 'What the hardware shown means'}
        onClick={() => setOpen((v) => !v)}
        style={{ maxWidth: NOTE_W }}
        className={`pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-full border bg-surface/95 py-1 pl-1.5 pr-3 text-[11px] shadow-sm transition-colors ${
          open ? 'border-accent text-txt' : 'border-line text-txt-2 hover:border-accent hover:text-txt'}`}
      >
        <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current font-serif text-[10px] font-semibold italic leading-none">i</span>
        <span className="truncate">{HARDWARE_NOTE.chip}</span>
      </button>
    </div>
  )
}
