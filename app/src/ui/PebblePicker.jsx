// ONE PEBBLE AT A TIME, in the editor of a placed Pebble.
//
// Asked for: "in pebble, we want to be able to edit individual pebble", and
// decided with the user: picked in the editor modal, off a small plan of the
// eight — each shape in its own colour, a click chooses it, and its colour is
// set below; "Back to the Pebble's colour" takes its own away. Colour only:
// height, turning and fixings stay the whole Pebble's.
//
// The plan is the Pebble SEEN FROM BELOW, AS THE ROOM SEES IT: left and right
// as on screen, the front of the room at the top — looking up at a ceiling,
// what is overhead is high in the view and what is far is low. Measured
// against the Home view with the real model: drawn this way the eight agree
// with their order on screen in 36 of 44 pairs (39 of 50 turned a quarter),
// where the plan from above managed 30 and mirrored 8. And turned as the
// Pebble is placed. The pebble chosen here is lit on the ceiling too
// (pebblePick in the store), so which one it is never rests on the drawing.
//
// FIRST IN THE EDITOR, AND SMALL: "this section needs to be at the top of the
// modal and smaller". The plan's longer side is PLAN_PX, not the panel's
// width, with its note beside it rather than under it — the eight are easy to
// tell apart at that size, and the numbers are drawn larger to stay legible.

import { useSyncExternalStore } from 'react'
import { useStore, useAccent } from '../lib/store.js'
import { Field, Note, SWATCHES, SWATCH } from './bits.jsx'
import {
  pebbleModel, subscribePebbleModel, pebbleColours, pebbleColourOf, pebbleColourAt, pebblePlanPoint,
} from '../lib/pebble.js'
import { pebblePresetFor, presetName, PRESET_MODELS } from '../lib/pebblePresets.js'
import { pieceTurnAt, turnedRing } from '../lib/pieceTurns.js'
import PieceTurnFields from './PieceTurnFields.jsx'

/** The plan's longer side, in pixels; the other follows the Pebble's shape. */
const PLAN_PX = 180

export default function PebblePicker({ item }) {
  useSyncExternalStore(subscribePebbleModel, () => pebbleModel(item.params.model), () => null)
  const model = pebbleModel(item.params.model)
  const update = useStore((s) => s.update)
  const accent = useAccent()
  const picked = useStore((s) => (s.pebblePick?.id === item.id ? s.pebblePick.index : null))
  const setPick = useStore((s) => s.setPebblePick)
  const p = item.params
  const own = p.pebbleOverrides ?? {}
  const owned = Object.keys(own).length
  // A PRESET'S TEXTURES ARE FIXED (see lib/pebblePresets.js): a piece of one
  // is chosen only to turn it (PieceTurnFields), never recoloured.
  const preset = pebblePresetFor(p.preset)
  const noun = preset ? (PRESET_MODELS[preset.model]?.part ?? 'pebble').replace(/^./, (c) => c.toUpperCase()) : 'Pebble'
  const turnedCount = Object.keys(p.pieceTurns ?? {}).length

  if (!model?.outlines?.length) return <Note>The Pebble is still loading — its pebbles can be chosen once it has.</Note>

  const rot = p.rot ?? 0
  const shapes = model.outlines.map((o) => ({
    index: o.index,
    // As it is turned (pieceTurns), so the plan shows what the ceiling does.
    ring: turnedRing(o.ring, o.centre, pieceTurnAt(p, o.index), o).map((q) => pebblePlanPoint(q, rot)),
    centre: pebblePlanPoint(o.centre, rot),
  }))
  const xs = shapes.flatMap((s) => s.ring.map((q) => q[0]))
  const zs = shapes.flatMap((s) => s.ring.map((q) => q[1]))
  const pad = 0.06
  const x0 = Math.min(...xs) - pad
  const z0 = Math.min(...zs) - pad
  const w = Math.max(...xs) - x0 + pad
  const h = Math.max(...zs) - z0 + pad

  const setOwn = (index, colour) => {
    const next = { ...own }
    if (colour == null || colour === p.colour) delete next[index]
    else next[index] = { colour }
    update(item.id, { params: { pebbleOverrides: next } })
  }
  const current = picked != null ? pebbleColourAt(p, picked) : null

  return (
    <div className="space-y-3" data-pebble-picker>
      <Field label={preset ? `${PRESET_MODELS[preset.model]?.parts ?? 'pebbles'}`.replace(/^./, (c) => c.toUpperCase()) : 'Pebbles'}
        hint={preset ? presetName(preset) : owned ? `${owned} in a colour of ${owned === 1 ? 'its' : 'their'} own` : 'click one'}>
        <div className="flex items-center gap-3">
        <svg
          data-pebble-plan
          viewBox={`${x0} ${z0} ${w} ${h}`}
          className="block shrink-0 rounded-md bg-fill"
          style={w >= h
            ? { width: PLAN_PX, aspectRatio: `${w} / ${h}` }
            : { height: PLAN_PX, aspectRatio: `${w} / ${h}` }}
          role="group"
          aria-label="The Pebble from below — click a pebble to choose it"
        >
          {shapes.map((s) => {
            const on = s.index === picked
            return (
              <g
                key={s.index}
                data-pebble={s.index}
                {...({
                  role: 'button',
                  'aria-pressed': on,
                  'aria-label': `${noun} ${s.index + 1}`,
                  tabIndex: 0,
                  className: 'cursor-pointer outline-none',
                  onClick: () => setPick(on ? null : { id: item.id, index: s.index }),
                  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(on ? null : { id: item.id, index: s.index }) } },
                })}
              >
                <polygon
                  points={s.ring.map((q) => q.join(',')).join(' ')}
                  fill={pebbleColourOf(pebbleColourAt(p, s.index), p.family)?.hex ?? '#b0aca3'}
                  stroke={on ? accent : 'rgba(0,0,0,0.35)'}
                  strokeWidth={on ? 3 : 1}
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={s.centre[0]} y={s.centre[1]} textAnchor="middle" dominantBaseline="central"
                  fontSize={Math.min(w, h) * 0.15} fontWeight="600"
                  fill="#fff" stroke="rgba(0,0,0,0.45)" strokeWidth={0.6} paintOrder="stroke"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                >
                  {s.index + 1}
                </text>
              </g>
            )
          })}
        </svg>
        <p data-pebble-plan-note className="text-[11px] leading-snug text-txt-3">
          {preset
            ? `${presetName(preset)} is a preset: its ${PRESET_MODELS[preset.model]?.parts ?? 'pebbles'} keep their textures — click one to turn it. Seen from below, front of the room at the top.`
            : 'Seen from below, front of the room at the top. The pebble chosen is lit on the ceiling — or double-click one there to turn it with handles.'}
        </p>
        </div>
      </Field>

      {!preset && picked != null && (
        <Field label={`Pebble ${picked + 1}`} hint={current ?? '—'}>
          {/* Of the Pebble's own series, as one tile keeps its block's range.
              Never Statement Solution: that is presets only, for now, and a
              preset's pebbles are not picked. */}
          <div className={SWATCHES} data-pebble-colours-one>
            {pebbleColours(p.family).map((sw) => (
              <button
                key={sw.code}
                type="button"
                title={sw.code === p.colour ? `${sw.code} — the Pebble's colour` : sw.code}
                data-colour={sw.code}
                onClick={() => setOwn(picked, sw.code)}
                style={{ background: sw.hex }}
                className={`${SWATCH} ${current === sw.code ? 'ring-2 ring-accent' : 'ring-1 ring-line'}`}
              />
            ))}
          </div>
          {own[picked] && (
            <button
              type="button"
              data-pebble-reset
              onClick={() => setOwn(picked, null)}
              className="mt-2 text-[11px] font-medium text-accent hover:underline"
            >
              Back to the Pebble&apos;s colour
            </button>
          )}
        </Field>
      )}

      {picked != null && <PieceTurnFields item={item} index={picked} noun={noun} />}

      {turnedCount > 1 && (
        <button
          type="button"
          data-piece-level-all
          onClick={() => update(item.id, { params: { pieceTurns: {} } })}
          className="text-[11px] font-medium text-txt-3 hover:text-accent hover:underline"
        >
          All {turnedCount} back to level
        </button>
      )}

      {!preset && owned > 1 && (
        <button
          type="button"
          data-pebble-reset-all
          onClick={() => update(item.id, { params: { pebbleOverrides: {} } })}
          className="text-[11px] font-medium text-txt-3 hover:text-accent hover:underline"
        >
          All {owned} back to the Pebble&apos;s colour
        </button>
      )}
    </div>
  )
}
