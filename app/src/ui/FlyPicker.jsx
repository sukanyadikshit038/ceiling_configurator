// ONE WING AT A TIME, in the editor of a placed Fly — "same like pebble".
//
// The Pebble's picker (PebblePicker), for wings: a small plan of the Fly's four
// or eight wings, first in the editor, each in its own colour; a click
// chooses one and it is lit on the ceiling too (the store's part pick, shared
// with the Pebble's); its colour is set below, of the Fly's own series; "Back
// to the Fly's colour" takes its own away. Colour only.
//
// Seen from below, as the room sees it, and turned as the Fly is placed — the
// same drawing as the Pebble's (pebblePlanPoint).

import { useSyncExternalStore } from 'react'
import { useStore, useAccent } from '../lib/store.js'
import { Field, Note, SWATCHES, SWATCH } from './bits.jsx'
import {
  flyFor, flyModel, subscribeFlyModel, flyColours, flyColourOf, flyColourAt,
} from '../lib/fly.js'
import { pebblePlanPoint } from '../lib/pebble.js'
import { flyPresetFor } from '../lib/flyPresets.js'
import { pieceTurnAt, turnedRing } from '../lib/pieceTurns.js'
import PieceTurnFields from './PieceTurnFields.jsx'

/** The plan's longer side, in pixels; the other follows the Fly's shape. */
const PLAN_PX = 180

export default function FlyPicker({ item }) {
  const id = flyFor(item.params.size)?.id ?? null
  useSyncExternalStore(subscribeFlyModel, () => (id ? flyModel(id) : null), () => null)
  const model = id ? flyModel(id) : null
  const update = useStore((s) => s.update)
  const accent = useAccent()
  const picked = useStore((s) => (s.pebblePick?.id === item.id ? s.pebblePick.index : null))
  const setPick = useStore((s) => s.setPebblePick)
  const p = item.params
  const family = p.family ?? 'designer-textiles'
  const own = p.wingOverrides ?? {}
  const owned = Object.keys(own).length
  // A PRESET keeps every wing's texture (lib/flyPresets.js): a wing of one is
  // chosen only to turn it (PieceTurnFields), never recoloured.
  const preset = flyPresetFor(p.preset)
  const turnedCount = Object.keys(p.pieceTurns ?? {}).length

  if (!model?.outlines?.length) return <Note>The Fly is still loading — its wings can be chosen once it has.</Note>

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
    update(item.id, { params: { wingOverrides: next } })
  }
  const current = picked != null ? flyColourAt(p, picked) : null

  return (
    <div className="space-y-3" data-fly-picker>
      <Field label="Wings" hint={preset ? preset.name : owned ? `${owned} in a colour of ${owned === 1 ? 'its' : 'their'} own` : 'click one'}>
        <div className="flex items-center gap-3">
        <svg
          data-fly-plan
          viewBox={`${x0} ${z0} ${w} ${h}`}
          className="block shrink-0 rounded-md bg-fill"
          style={w >= h
            ? { width: PLAN_PX, aspectRatio: `${w} / ${h}` }
            : { height: PLAN_PX, aspectRatio: `${w} / ${h}` }}
          role="group"
          aria-label="The Fly from below — click a wing to choose it"
        >
          {shapes.map((s) => {
            const on = s.index === picked
            return (
              <g
                key={s.index}
                data-wing={s.index}
                {...({
                  role: 'button',
                  'aria-pressed': on,
                  'aria-label': `Wing ${s.index + 1}`,
                  tabIndex: 0,
                  className: 'cursor-pointer outline-none',
                  onClick: () => setPick(on ? null : { id: item.id, index: s.index }),
                  onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(on ? null : { id: item.id, index: s.index }) } },
                })}
              >
                <polygon
                  points={s.ring.map((q) => q.join(',')).join(' ')}
                  fill={flyColourOf(flyColourAt(p, s.index), family)?.hex ?? '#c9c9c9'}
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
        <p data-fly-plan-note className="text-[11px] leading-snug text-txt-3">
          {preset
            ? `${preset.name} is a preset: its wings keep their textures — click one to turn it. Seen from below, front of the room at the top.`
            : 'Seen from below, front of the room at the top. The wing chosen is lit on the ceiling — or double-click one there to turn it with handles.'}
        </p>
        </div>
      </Field>

      {!preset && picked != null && (
        <Field label={`Wing ${picked + 1}`} hint={current ?? '—'}>
          {/* Of the Fly's own series, as one pebble keeps its Pebble's. */}
          <div className={SWATCHES} data-fly-colours-one>
            {flyColours(family).map((sw) => (
              <button
                key={sw.code}
                type="button"
                title={sw.code === p.colour ? `${sw.code} — the Fly's colour` : sw.code}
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
              data-wing-reset
              onClick={() => setOwn(picked, null)}
              className="mt-2 text-[11px] font-medium text-accent hover:underline"
            >
              Back to the Fly&apos;s colour
            </button>
          )}
        </Field>
      )}

      {picked != null && <PieceTurnFields item={item} index={picked} noun="Wing" />}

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
          data-wing-reset-all
          onClick={() => update(item.id, { params: { wingOverrides: {} } })}
          className="text-[11px] font-medium text-txt-3 hover:text-accent hover:underline"
        >
          All {owned} back to the Fly&apos;s colour
        </button>
      )}
    </div>
  )
}
