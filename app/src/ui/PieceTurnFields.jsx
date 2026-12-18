// ONE PIECE TURNED — the angle boxes for one pebble or wing. See
// lib/pieceTurns.js: "both horizontally and vertically", then "multidirection
// tilt" with Fusion as the reference — TILT X (tips it front to back), TILT Z
// (side to side) and SPIN (about its hanging point, in plan).
//
// Two places, one component:
//   - the set's editor, for the piece chosen on its plan — with a way out to
//     the handles on the ceiling ("Turn with handles");
//   - under the selection bar while the turn handles are on a piece
//     (TurnPanel below), as Fusion's Move/Copy dialog sits beside its
//     manipulator, the same three angles as boxes.
// Each box wears its handle's colour, so the box and the arc it matches are
// one thing.
//
// Offered on a preset too: a preset's textures are fixed, not how its pieces
// hang.

import { useState, useEffect } from 'react'
import { useStore } from '../lib/store.js'
import { turnTouches } from '../three/pieceRegistry.js'
import { Field, Stepper } from './bits.jsx'
import { PIECE_STEP, TURN_KEYS, LEVEL, PIECE_SLOPE_MAX, UP, pieceTurnAt, withPieceTurn, turnSaid, heldAngle, slopeOf } from '../lib/pieceTurns.js'
import { pieceBase } from '../lib/pieceBase.js'
import { pebblePresetFor, PRESET_MODELS } from '../lib/pebblePresets.js'

/** The three boxes and "Back to level" — no frame of their own. */
export function TurnBoxes({ item, index, noun = 'Pebble' }) {
  const update = useStore((s) => s.update)
  const turns = item.params.pieceTurns ?? {}
  const t = pieceTurnAt(item.params, index)
  // A tilt typed is held as a dragged one is: the face no more than
  // PIECE_SLOPE_MAX from the ceiling, its own lean counted (heldAngle).
  const base = pieceBase(item, index) ?? UP
  // NOT INTO THE HARDWARE: "when we do rotate the individual fly pebble from
  // + - buttons, it is hitting the hardware sometimes, its not hitting when we
  // do it from handle". A step or a typed angle is tested as a drag is (the
  // same clash test, three/pieceRegistry), from where the piece is now; one
  // that would touch a rail, a rod, a fitting or another piece is not taken,
  // and the box says so — as a drag let go red goes back.
  const [refused, setRefused] = useState(null)
  useEffect(() => { setRefused(null) }, [item.id, index])
  const set = (patch) => {
    const [key, v] = Object.entries(patch)[0]
    const angle = heldAngle(t, key, v, base)
    if (angle !== t[key] && turnTouches(item, index, { ...t, [key]: angle }, t)) {
      setRefused({ key, angle })
      return
    }
    setRefused(null)
    update(item.id, { params: { pieceTurns: withPieceTurn(turns, index, { [key]: angle }) } })
  }
  const turned = !!(t.spin || t.tilt || t.roll)
  const slope = Math.round(slopeOf(t, base))
  return (
    <>
      <div data-piece-turn={index} className="flex flex-col gap-1.5">
        {TURN_KEYS.map((k) => (
          <div key={k.key} data-piece-angle={k.key} {...{ [`data-piece-${k.key}`]: '' }} className="flex items-center gap-2">
            {/* The handle's colour: the arc this box is the number for. */}
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: k.colour }} />
            <div className="min-w-0 flex-1">
              <Stepper
                prefix={k.label} ariaLabel={`${noun} ${index + 1} ${k.label.toLowerCase()}, degrees`} unit="°"
                value={t[k.key]}
                min={k.limit == null ? -360 : -k.limit} max={k.limit == null ? 360 : k.limit} step={PIECE_STEP}
                onChange={(v) => set({ [k.key]: v })}
              />
            </div>
          </div>
        ))}
      </div>
      {refused && (
        <p data-piece-refused={refused.key} role="status" className="mt-1 text-[10px] font-medium leading-snug text-red-500">
          {TURN_KEYS.find((k) => k.key === refused.key)?.label} {refused.angle}° would touch the hardware or
          another {noun.toLowerCase()} — it stays at {t[refused.key]}°.
        </p>
      )}
      <p data-piece-slope className="mt-1 text-[10px] leading-snug text-txt-3">
        Its face slopes {slope}° from the ceiling — {PIECE_SLOPE_MAX}° at most, both tilts together.
      </p>
      {turned && (
        <button
          type="button"
          data-piece-level
          onClick={() => update(item.id, { params: { pieceTurns: withPieceTurn(turns, index, LEVEL) } })}
          className="mt-1 text-[11px] font-medium text-accent hover:underline"
        >
          Back to level
        </button>
      )}
    </>
  )
}

export default function PieceTurnFields({ item, index, noun = 'Pebble' }) {
  const setTurnPick = useStore((s) => s.setTurnPick)
  const t = pieceTurnAt(item.params, index)
  return (
    <Field label={`Turn ${noun.toLowerCase()} ${index + 1}`} hint={turnSaid(t)}>
      <TurnBoxes item={item} index={index} noun={noun} />
      <p className="mt-1.5 text-[11px] leading-snug text-txt-3">
        Tilt X tips it front to back, Tilt Z side to side; spin turns it about where it hangs.
      </p>
      {/* Out to the ceiling, where the handles are — as a double-click on the
          piece there does. Closes this editor: the handles are on the ceiling. */}
      <button
        type="button"
        data-piece-handles
        onClick={() => setTurnPick({ id: item.id, index })}
        className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2 py-1 text-[11px] font-medium text-txt-2 transition-colors hover:border-accent/60 hover:text-txt"
      >
        <TurnIcon /> Turn with handles on the ceiling
      </button>
    </Field>
  )
}

/** What a piece of a set is called — "Pebble", "Wing", or a preset's own. */
export function pieceNoun(item) {
  if (item?.type === 'fly') return 'Wing'
  const preset = pebblePresetFor(item?.params?.preset)
  const part = preset ? (PRESET_MODELS[preset.model]?.part ?? 'pebble') : 'pebble'
  return part.replace(/^./, (c) => c.toUpperCase())
}

/**
 * Under the selection bar while a piece has the turn handles on it: which
 * piece, its three angles as boxes, and Done — Fusion's dialog beside its
 * manipulator.
 */
export function TurnPanel() {
  const pick = useStore((s) => s.turnPick)
  const item = useStore((s) => (s.turnPick ? s.items.find((i) => i.id === s.turnPick.id) : null))
  const setTurnPick = useStore((s) => s.setTurnPick)
  if (!pick || !item) return null
  const noun = pieceNoun(item)
  return (
    <div
      data-turn-panel={pick.index}
      className="pointer-events-auto w-[248px] rounded-xl border border-line bg-surface/95 p-2.5 shadow-lg backdrop-blur"
    >
      <div className="mb-2 flex items-center gap-2">
        <TurnIcon />
        <span className="flex-1 truncate text-[12px] font-semibold text-txt">Turn {noun.toLowerCase()} {pick.index + 1}</span>
        <button
          type="button"
          data-turn-done
          onClick={() => setTurnPick(null)}
          title="Take the handles off (Esc)"
          className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-on-accent transition-colors hover:bg-accent-600"
        >
          Done
        </button>
      </div>
      <TurnBoxes item={item} index={pick.index} noun={noun} />
      <p className="mt-1.5 text-[10px] leading-snug text-txt-3">
        Drag a round handle on the ceiling, or type an angle. Shift snaps to 15°.
      </p>
    </div>
  )
}

export function TurnIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" strokeLinecap="round" />
      <path d="M12.3 1.8v2.6H9.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  )
}
