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
// before placing; a preset sets the size it was designed for. Once placed a
// preset is LOCKED, so in the editor (`placed`) a preset Fly shows its design
// and asks only its height, and an ordinary Fly is not offered Statement
// Solution — which leaves it one series, so the Series row is not shown.

import { useSyncExternalStore } from 'react'
import { Field, Choice, Note, Select, HeightStepper, SWATCHES, SWATCH } from './bits.jsx'
import {
  FLY_DROP, FLY_MODELS, flySizes, flyFor, subscribeFlyModel,
  FLY_FABRICS, FLY_WING_M2, flyRequired, FLY_OWN_FAMILIES, flyColourOf,
} from '../lib/fly.js'
import { flyPresetFor } from '../lib/flyPresets.js'
import { COLOUR_FAMILIES } from '../lib/catalog.js'
import { gateOf } from '../lib/gate.js'
import { panelFor, textileReady } from '../lib/textiles.js'
import FlyPresetPicker from './FlyPresetPicker.jsx'

/**
 * The Series choice's value for Statement Solution, which is the presets —
 * not a colour family an ordinary Fly can wear (FLY_OWN_FAMILIES).
 */
export const FLY_PRESET_SERIES = 'presets'

/** Re-renders when a Fly finishes loading, so the measured size can appear. */
function useFlyModels() {
  return useSyncExternalStore(
    subscribeFlyModel,
    () => FLY_MODELS.length,
    () => FLY_MODELS.length
  )
}

export default function FlyFields({ params: p, onChange, placed = false }) {
  useFlyModels()
  const sizes = flySizes()
  const entry = p.size != null ? flyFor(p.size) : null
  const ready = textileReady()
  const family = p.family ?? 'designer-textiles'
  const chosen = flyColourOf(p.colour, family)
  // '' is Statement Solution with no preset chosen yet; an id is that preset.
  const presetSeries = p.preset != null
  const preset = flyPresetFor(p.preset)
  const fixed = placed && !!preset

  // One question at a time — see lib/gate.js. Two fields deep, so the whole
  // staircase is Size, then Fabric, then the height it hangs at.
  const gate = gateOf(p, flyRequired(p))
  const waits = { colour: gate.before('colour'), drop: gate('colour') }
  const first = ['colour', 'drop'].find((k) => waits[k])
  const lock = (k) => (waits[k] ? (k === first ? waits[k] : true) : null)

  // Every series but Statement Solution is a colour family; leaving it says
  // so, or the preset would put its textures straight back (reconcileFly).
  const series = [
    ...FLY_OWN_FAMILIES.map((f) => ({ value: f, label: COLOUR_FAMILIES[f]?.label ?? f })),
    ...(placed ? [] : [{ value: FLY_PRESET_SERIES, label: COLOUR_FAMILIES['statement-solution']?.label ?? 'Statement Solution' }]),
  ]
  const pickSeries = (v) => onChange(v === FLY_PRESET_SERIES ? { preset: '' } : { family: v, preset: null })

  const height = (
    <Field label="Suspension height" help="Slab to the top of the assembly."
      locked={fixed ? null : lock('drop')} summary={p.drop == null ? null : `${Math.round(p.drop * 1000)} mm`}>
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

  // A PLACED PRESET: the design, shown, and nothing about it to change.
  if (fixed) {
    return (
      <div className="space-y-3" data-fly-fields data-fly-preset-fixed={preset.id}>
        <Field label="Preset" hint={preset.name}>
          <FlyPresetPicker value={preset.id} />
          <Note>
            A preset: every wing&apos;s texture is set, and stays as it is. It can still be moved, turned,
            copied, hung higher or lower, and removed.
          </Note>
        </Field>
        {height}
      </div>
    )
  }

  return (
    <div className="space-y-3" data-fly-fields>
      <Field label="Size" hint={entry ? `${entry.feltMeshes} felt panels` : '—'}
        summary={p.size != null ? `Fly ${p.size}` : null}>
        {/* From the models on disk, not a list here — the day a Fly 6 is added
            it appears by being built. A preset is made for one size, and
            sets it. */}
        {preset ? (
          <Note>Fly {preset.size} — the size {preset.name} is made for.</Note>
        ) : (
          <Choice
            cols={2}
            value={p.size}
            options={sizes.map((s) => ({ value: s, label: `Fly ${s}` }))}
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

      {/* Its own row, so changing it is plain: a colour of the other series
          does not carry over unless that series has it too. Not shown with
          one series to choose from — an ordinary Fly, placed. */}
      {series.length > 1 && (
      <Field label="Series" hint={COLOUR_FAMILIES[presetSeries ? 'statement-solution' : family]?.label} locked={lock('colour')}>
        <div data-fly-series>
          {/* A dropdown, as every product's finish series is ("when we are
              selecting finishes series, have it dropdown instead of buttons"). */}
          <Select
            value={presetSeries ? FLY_PRESET_SERIES : family ?? ''}
            options={[{ value: '', label: 'Choose a series…' }, ...series]}
            onChange={pickSeries}
          />
        </div>
      </Field>
      )}

      {presetSeries ? (
        <Field label="Preset" hint={preset?.name ?? '—'} locked={lock('colour')}>
          <FlyPresetPicker value={p.preset} onPick={(id) => onChange({ preset: id })} />
          <Note>
            Finished designs: a Statement Solution texture on every wing. Once placed, a preset keeps its
            textures — it can be moved, turned, hung higher or lower, and removed, but not recoloured.
          </Note>
        </Field>
      ) : (
      <Field label="Fabric" hint={chosen?.label ?? p.colour ?? '—'} locked={lock('colour')}>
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
                  onClick={() => onChange({ colour: key })}
                  style={{ background: panel?.hex ?? '#888' }}
                  className={`${SWATCH} ${
                    p.colour === key ? 'ring-2 ring-accent' : 'ring-1 ring-line'
                  }`}
                />
              )
            })}
          </div>
        )}
        <Note>
          Ten Designer Textile shades, all FB3. The same cloth the baffles and clouds are offered in, so a Fly
          and a baffle in one shade match. The fabric of the whole Fly; once placed, any wing can have its
          own — in the pencil&apos;s editor, or with the paint tool.
        </Note>
      </Field>
      )}

      {height}

      {/* Said rather than left to be discovered. The two numbers people get
          wrong about this product are that it is 363 mm DEEP — ten times a
          cloud panel — and that its felt area is not its footprint. */}
      {entry && (
        <Note>
          Fly {entry.size} occupies {Math.round(entry.plan.x * 1000)} ×{' '}
          {Math.round(entry.plan.z * 1000)} mm and hangs {entry.heightMm} mm deep.
          Its wings are {(FLY_WING_M2 * entry.size).toFixed(1)} m² of felt — more
          than the rectangle it sits in, because they overlap.
        </Note>
      )}
    </div>
  )
}
