// The decisions a Fly is made of: size, and its finish.
//
// Shorter than the cloud panel on purpose. There is no shape — the shape IS the
// product. The finish is a SERIES and a face of it: Designer Textiles, the ten
// FB3 shades out of the 275 panels that arrived with the models — every Fly
// starts there; or STATEMENT SOLUTION, which is the PRESETS: finished designs,
// every wing's texture set (lib/flyPresets.js), the Pebble's presets for the
// Fly. Asked for: "put them all under statement solutions for both pebble and
// fly … the finishes we already have in statement solutions — we dont want
// that for now" — so the hand-picked Statement Solution textures are not
// offered, and a Fly mixed that way is reset (reconcileFly). Chosen here
// before placing; a preset sets the size it was designed for.
//
// THE SERIES IN THE EDITOR TOO: "add options to change series in edit modal".
// A placed Fly (`placed`) was kept in its series — a preset locked to its
// design, an ordinary Fly not offered Statement Solution — so the editor had
// no Series row. Now it has one: Designer Textiles or Statement Solution, both
// ways. In the editor the series is a VIEW until something in it is picked
// (`seriesView`): choosing it shows that series' fabrics or presets, and the
// Fly changes only when a fabric or a preset is chosen, so it is never left
// half-finished. A preset still keeps its wings' textures (no wing of it is
// recoloured — FlyPicker, the paint tool); another preset may replace it. Not
// for a placed single fly, which stays in its batch's finish and size.
//
// "add a disclaimer saying u can double click on individual fly and rotate
// it": the tip (TurnTip) — a double-click on one fly of a placed Fly puts the
// turn handles on it (FlySet, TurnHandles). Here it heads the Fly's fields in
// the EDITOR. The sidebar had it too, until "the tip is on sidebar, very few
// people could see it, put it somewhere else": it is over the ceiling now,
// under the selection bar whenever a Fly is selected (SelectionBar).

import { useState, useSyncExternalStore } from 'react'
import { Field, Choice, Note, Select, HeightStepper, Stepper, SWATCHES, SWATCH } from './bits.jsx'
// the turn handles' own icon, so the tip and the handles' buttons look alike
import { TurnIcon } from './PieceTurnFields.jsx'
import {
  FLY_DROP, FLY_MODELS, flySizesOffered, flyFor, subscribeFlyModel,
  FLY_FABRICS, FLY_WING_M2, flyRequired, FLY_OWN_FAMILIES, flyColourOf,
  flyName, isSingleFly, SINGLE_FLY_MAX, SINGLE_FLY_INC, singleFlyCount, singleFlyBatchMin, singleFliesOn,
} from '../lib/fly.js'
import { useStore } from '../lib/store.js'
import { flyPresetFor, FLY_PRESETS } from '../lib/flyPresets.js'
import { COLOUR_FAMILIES, PAINT_OFFERED } from '../lib/catalog.js'
import { gateOf } from '../lib/gate.js'
import { panelFor, textileReady } from '../lib/textiles.js'
import FlyPresetPicker from './FlyPresetPicker.jsx'
import StatementViewer, { StatementDetailButton } from './StatementViewer.jsx'
import FinishViewer, { DetailButton } from './FinishViewer.jsx'
import DirectionField from './DirectionField.jsx'
import { textileSwatchStyle } from '../lib/textileClose.js'

/**
 * The Series choice's value for Statement Solution, which is the presets —
 * not a colour family an ordinary Fly can wear (FLY_OWN_FAMILIES).
 */
export const FLY_PRESET_SERIES = 'presets'

/**
 * The tip: a fly of a placed Fly is turned on its own by double-clicking it.
 * First in the editor's Fly fields, where no unanswered question above it can
 * hide it. (Over the ceiling, SelectionBar says the same.)
 */
function TurnTip() {
  return (
    <p data-fly-turn-tip className="flex items-start gap-1.5 rounded-md bg-fill/70 px-2.5 py-2 text-[11px] leading-relaxed text-txt-2">
      <span className="mt-[2px] text-accent"><TurnIcon /></span>
      <span>
        <b className="font-semibold text-txt">Tip:</b> double-click any single fly of a placed Fly to rotate it on its
        own. Handles appear on it to turn it.
      </span>
    </p>
  )
}

/** Re-renders when a Fly finishes loading, so the measured size can appear. */
function useFlyModels() {
  return useSyncExternalStore(
    subscribeFlyModel,
    () => FLY_MODELS.length,
    () => FLY_MODELS.length
  )
}

export default function FlyFields({ params: p, onChange, placed = false }) {
  // The Statement Solution viewer, open or not — see StatementViewer.
  const [viewing, setViewing] = useState(false)
  // the fabrics' "View in detail" (FinishViewer), as Statement Solution has its own
  const [viewingFabrics, setViewingFabrics] = useState(false)
  // In the editor, the series being looked at before anything in it is
  // picked; null is the Fly's own. See the top of this file.
  const [seriesView, setSeriesView] = useState(null)
  useFlyModels()
  // SINGLE FLIES: how many are up already decides how few the next batch may
  // be — 6 for the first, 2 once there are 6 or more (lib/fly.js).
  const onCeiling = useStore((s) => singleFliesOn(s.items, s.flyBatch?.id))
  const batchMin = singleFlyBatchMin(onCeiling)
  const batch = singleFlyCount(p.batch, batchMin)
  // The single fly is hidden for now (FLY_SIZES_HIDDEN, lib/fly.js).
  const sizes = flySizesOffered()
  const entry = p.size != null ? flyFor(p.size) : null
  const ready = textileReady()
  const family = p.family ?? 'designer-textiles'
  const chosen = flyColourOf(p.colour, family)
  // '' is Statement Solution with no preset chosen yet; an id is that preset.
  const isPreset = p.preset != null
  const preset = flyPresetFor(p.preset)
  // The series shown: the Fly's own, or in the editor the one chosen to look
  // at. Statement Solution shows the presets; the rest, fabrics.
  const ownSeries = isPreset ? FLY_PRESET_SERIES : family
  const shownSeries = placed && seriesView ? seriesView : ownSeries
  const presetSeries = shownSeries === FLY_PRESET_SERIES
  // a placed single fly keeps its batch's finish and size: no presets for it
  const singlePlaced = placed && isSingleFly(p)

  // One question at a time — see lib/gate.js. Two fields deep, so the whole
  // staircase is Size, then Fabric, then the height it hangs at.
  const gate = gateOf(p, flyRequired(p))
  // Direction after the Size (lib/direction.js): not a question to answer —
  // it opens as the Fly is drawn — so nothing below waits on it.
  const waits = { rot: gate('size'), colour: gate.before('colour'), drop: gate('colour') }
  const first = ['rot', 'colour', 'drop'].find((k) => waits[k])
  const lock = (k) => (waits[k] ? (k === first ? waits[k] : true) : null)

  // Every series but Statement Solution is a colour family; leaving it says
  // so, or the preset would put its textures straight back (reconcileFly).
  const series = [
    ...FLY_OWN_FAMILIES.map((f) => ({ value: f, label: COLOUR_FAMILIES[f]?.label ?? f })),
    ...(singlePlaced ? [] : [{ value: FLY_PRESET_SERIES, label: COLOUR_FAMILIES['statement-solution']?.label ?? 'Statement Solution' }]),
  ]
  // On the brush the series is answered at once. In the editor it only shows
  // that series until a fabric or preset in it is picked (seriesView).
  const pickSeries = (v) => {
    if (placed) return setSeriesView(v && v !== ownSeries ? v : null)
    onChange(v === FLY_PRESET_SERIES ? { preset: '' } : { family: v, preset: null })
  }
  // A fabric: on a preset Fly, or one looked at from another series, it
  // brings the Fly into that series as well (its wings' own go with it — the
  // store's `update`).
  const pickFabric = (key) => {
    setSeriesView(null)
    onChange(placed && (isPreset || shownSeries !== family)
      ? { family: shownSeries, preset: null, colour: key, wingOverrides: {} }
      : { colour: key })
  }
  const pickPreset = (id) => {
    setSeriesView(null)
    onChange({ preset: id })
  }

  const height = (
    <Field label="Suspension height" help="Slab to the top of the assembly."
      locked={placed ? null : lock('drop')} summary={p.drop == null ? null : `${Math.round(p.drop * 1000)} mm`}>
      <HeightStepper
        value={Math.round((p.drop ?? FLY_DROP.default) * 1000)}
        min={Math.round(FLY_DROP.min * 1000)}
        max={Math.round(FLY_DROP.max * 1000)}
        step={10}
        unit="mm"
        onChange={(v) => onChange({ drop: v / 1000 })}
      />
    </Field>
  )

  return (
    <div className="space-y-3" data-fly-fields data-fly-preset-placed={placed && preset ? preset.id : undefined}>
      {/* the brush's is over the ceiling, in SelectionBar */}
      {placed && <TurnTip />}

      <Field label="Size" hint={entry ? `${entry.feltMeshes} felt panels` : '—'}
        summary={p.size != null ? flyName(p.size) : null}>
        {/* From the models on disk, not a list here — the day a Fly 6 is added
            it appears by being built. A preset is made for one size, and
            sets it. */}
        {preset ? (
          <Note>Fly {preset.size} — the size {preset.name} is made for.</Note>
        ) : placed && isSingleFly(p) ? (
          // A placed single fly is one of a batch, half of it mirrored: its
          // size and its side stay as placed, or the batch would not add up.
          <Note>
            {flyName(1, !!p.mirrored)} — one of a batch of single flies, half of them mirrored. Its size and side stay as
            placed.
          </Note>
        ) : (
          <Choice
            cols={sizes.length > 2 ? 3 : 2}
            value={p.size}
            options={sizes.map((s) => ({ value: s, label: flyName(s) }))}
            onChange={(size) => onChange({ size })}
          />
        )}
        {!sizes.length && (
          <Note tone="warn">
            No Fly models found — run <b>node scripts/build-fly.mjs</b>, then{' '}
            <b>npm run manifest</b>.
          </Note>
        )}
      </Field>

      {/* SINGLE FLIES, IN BATCHES: how many — the first batch 6 or more, in
          twos; with 6 or more up, 2 or more — then each placed with a click.
          Not on a placed one — placed, each is a fly of its own (lib/fly.js).
          Always even, so it halves: half mirrored. */}
      {isSingleFly(p) && !placed && (
        <Field label="How many" hint={`${batch} single flies`}
          summary={`${batch}`}
          help="A ceiling has at least 6 single flies: the first batch is 6, 8, 10 and so on. With 6 or more up, add more in twos: 2, 4, 6 and so on. Each click places one; they count once all of them are placed.">
          <Stepper
            value={batch}
            min={batchMin} max={SINGLE_FLY_MAX} step={SINGLE_FLY_INC}
            unit="flies"
            ariaLabel="How many single flies"
            onChange={(n) => onChange({ batch: singleFlyCount(n, batchMin) })}
          />
          {onCeiling > 0 && (
            <Note>
              {onCeiling} on the ceiling already
              {onCeiling >= batchMin && batchMin < 6 ? ', so you can add as few as 2 more' : ''}: {onCeiling + batch} with these.
            </Note>
          )}
          <Note>
            Half of them are the mirrored fly: {batch / 2} plain and{' '}
            {batch / 2} mirrored, which the bar over the ceiling lets you choose between as you go.
            Place them one at a time, all in the finish below. They only count once all{' '}
            {batch} are placed — stop part-way and you&apos;ll be asked, then the ones placed are
            removed. Placed, each can be moved, turned, hung and finished on its own; deleting one removes its batch.
          </Note>
        </Field>
      )}

      {/* DIRECTION: "pebble and fly also needs to have direction buttons" —
          Vertical or Horizontal, as the baffles' (DirectionField). */}
      <DirectionField type="fly" params={p} onChange={onChange} locked={placed ? null : lock('rot')} />

      {/* Its own row, so changing it is plain: a colour of the other series
          does not carry over unless that series has it too. Not shown with
          one series to choose from — a placed single fly. */}
      {series.length > 1 && (
      <Field label="Series" hint={COLOUR_FAMILIES[presetSeries ? 'statement-solution' : shownSeries]?.label} locked={lock('colour')}>
        <div data-fly-series>
          {/* A dropdown, as every product's finish series is ("when we are
              selecting finishes series, have it dropdown instead of buttons"). */}
          <Select
            value={shownSeries ?? ''}
            options={[{ value: '', label: 'Choose a series…' }, ...series]}
            onChange={pickSeries}
          />
          {placed && seriesView && (
            <Note>
              <span data-fly-series-pending>
                Pick {presetSeries ? 'a preset' : 'a fabric'} below to change this Fly to{' '}
                {COLOUR_FAMILIES[presetSeries ? 'statement-solution' : shownSeries]?.label}.
              </span>
            </Note>
          )}
        </div>
      </Field>
      )}

      {presetSeries ? (
        <Field label="Preset" hint={(seriesView ? null : preset?.name) ?? '—'} locked={lock('colour')}>
          <FlyPresetPicker value={seriesView ? null : p.preset} onPick={pickPreset} />
          {/* Each design seen from below — see StatementViewer. */}
          <StatementDetailButton count={FLY_PRESETS.length} onOpen={() => setViewing(true)} />
          {viewing && (
            <StatementViewer
              type="fly" label="Fly" presets={FLY_PRESETS} value={p.preset}
              nameOf={(preset) => preset.name} metaOf={(preset) => `Fly ${preset.size}`} codesOf={(preset) => preset.wings}
              onPick={pickPreset} onClose={() => setViewing(false)}
            />
          )}
          <Note>
            Finished designs: a Statement Solution texture on every wing. Once placed, a preset keeps its
            textures — it can be moved, turned, hung higher or lower, removed, or swapped for another design
            or series here, but no wing of it is recoloured.
          </Note>
        </Field>
      ) : (
      <Field label="Fabric" hint={(isPreset || shownSeries !== family ? null : chosen?.label ?? p.colour) ?? '—'} locked={lock('colour')}>
        {!ready ? (
          <Note tone="warn">The Designer Textile map has not loaded.</Note>
        ) : (
          <div className={SWATCHES} data-fly-colours>
            {FLY_FABRICS.map((key) => {
              const panel = panelFor(key)
              return (
                <button
                  key={key}
                  type="button"
                  title={key}
                  data-colour={key}
                  onClick={() => pickFabric(key)}
                  style={{ background: panel?.hex ?? '#888' }}
                  className={`${SWATCH} ${
                    p.colour === key && !isPreset && shownSeries === family ? 'ring-2 ring-accent' : 'ring-1 ring-line'
                  }`}
                />
              )
            })}
          </div>
        )}
        {/* VIEW IN DETAIL: "we want a view in detail modal for every product" —
            the ten shades, big, as the cloth itself */}
        {ready && <DetailButton name="fly" hint={`${FLY_FABRICS.length} Designer Textile shades`} onOpen={() => setViewingFabrics(true)} />}
        {viewingFabrics && (
          <FinishViewer
            kind="fly"
            title="Fly — Designer Textiles"
            subtitle="The ten shades a Fly comes in, all FB3. Click one to choose it."
            groups={[{ id: 'fb3', label: 'Designer Textiles', items: FLY_FABRICS.map((key) => {
              const pn = panelFor(key)
              // the weave, close (lib/textileClose); its colour until the map has loaded
              return { code: key, name: key.replace(/^FB3_/, '').replace(/_/g, ' '), sub: key, style: pn ? textileSwatchStyle(pn) : { background: '#888' }, textile: pn ? key : undefined }
            }) }]}
            value={!isPreset && shownSeries === family ? p.colour : null}
            onPick={(key) => pickFabric(key)}
            onClose={() => setViewingFabrics(false)}
          />
        )}
        <Note>
          Ten Designer Textile shades, all FB3. The same cloth the baffles and clouds are offered in, so a Fly
          and a baffle in one shade match. The fabric of the whole Fly; once placed, any wing can have its
          own — in the pencil&apos;s editor{PAINT_OFFERED ? ', or with the paint tool' : ''}.
        </Note>
      </Field>
      )}

      {height}

      {/* Said rather than left to be discovered. The two numbers people get
          wrong about this product are that it is 363 mm DEEP — ten times a
          cloud panel — and that its felt area is not its footprint. */}
      {entry && (
        <Note>
          {flyName(entry.size)} occupies {Math.round(entry.plan.x * 1000)} ×{' '}
          {Math.round(entry.plan.z * 1000)} mm and hangs {entry.heightMm} mm deep.
          Its wings are {(FLY_WING_M2 * entry.size).toFixed(1)} m² of felt — more
          than the rectangle it sits in, because they overlap.
        </Note>
      )}
    </div>
  )
}
