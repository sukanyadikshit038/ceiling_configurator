// The one decision a Pebble is made of: its finish. Then the height it hangs at.
//
// Shorter even than the Fly's: there is one Pebble, so no size. The finish is
// a series and a colour in it — Solid Coloured PET, as the PET baffles offer
// it, or Designer Textiles, the Fly's ten FB3 shades, asked for as "in fly
// series, there are some textures, can you apply the same textures for
// pebbles too". PET to start with, as every Pebble was before there was a
// choice, so the series is no extra question.
//
// Then STATEMENT SOLUTION, which is the PRESETS: finished designs, every
// pebble's texture set (lib/pebblePresets.js). Asked for: "put them all under
// statement solutions for both pebble and fly … the finishes we already have
// in statement solutions — we dont want that for now" — so the hand-picked
// Statement Solution textures (one for the whole Pebble, then a pebble at a
// time) are not offered, and a Pebble mixed that way is reset
// (reconcilePebble). Chosen here before placing, as a colour is. Once placed a
// preset is LOCKED — its textures are set — and it was not offered in the
// editor at all: a preset Pebble showed its design and asked only its height.
// THEN IN THE EDITOR TOO: "in pebble edit modal, there is no statement
// solution, it should be there". The editor offers the series as the sidebar
// does: a placed Pebble can be given a preset, or another; and leaving
// Statement Solution gives it the new series' first colour rather than none.
// Choosing it there writes nothing until a preset is picked.
//
// NO SOLID PET: "in pebble, no solid pet" — Designer Textiles is the one
// series of colours (PEBBLE_OWN_FAMILIES).

import { useEffect, useState, useSyncExternalStore } from 'react'
import { Field, Note, Select, HeightStepper, SWATCHES, SWATCH } from './bits.jsx'
import {
  PEBBLE_DROP, PEBBLE_MODELS, PEBBLE_OWN_FAMILIES, pebbleFor, subscribePebbleModel, pebbleColours,
  pebbleColourOf, pebbleRequired,
} from '../lib/pebble.js'
import { COLOUR_FAMILIES, PAINT_OFFERED } from '../lib/catalog.js'
import { gateOf } from '../lib/gate.js'
import { subscribeTextile, textileVersion } from '../lib/textiles.js'
import PebblePresetPicker, { offeredPebblePresets } from './PebblePresetPicker.jsx'
import StatementViewer, { StatementDetailButton } from './StatementViewer.jsx'
import FinishViewer, { DetailButton } from './FinishViewer.jsx'
import DirectionField from './DirectionField.jsx'
import { textileSwatchStyle } from '../lib/textileClose.js'
import { panelFor } from '../lib/textiles.js'
import { pebblePresetFor, presetName, presetParts, PRESET_MODELS } from '../lib/pebblePresets.js'

/**
 * The Series choice's value for Statement Solution, which is the presets —
 * not a colour family an ordinary Pebble can wear (PEBBLE_OWN_FAMILIES).
 */
export const PRESET_SERIES = 'presets'

/** Re-renders when a Pebble finishes loading. */
function usePebbleModels() {
  return useSyncExternalStore(
    subscribePebbleModel,
    () => PEBBLE_MODELS.length,
    () => PEBBLE_MODELS.length
  )
}

export default function PebbleFields({ params: p, onChange, placed = false }) {
  // The Statement Solution viewer, open or not — see StatementViewer.
  const [viewing, setViewing] = useState(false)
  // the colours' "View in detail" (FinishViewer), as Statement Solution has its own
  const [viewingColours, setViewingColours] = useState(false)
  usePebbleModels()
  // The ten shades take their colours from the fabric map, when it lands.
  useSyncExternalStore(subscribeTextile, textileVersion, textileVersion)
  const entry = pebbleFor(p.model)
  const family = p.family ?? 'designer-textiles'
  const cloth = family === 'designer-textiles'
  const colours = pebbleColours(family)
  const chosen = pebbleColourOf(p.colour, family)
  // '' is Statement Solution with no preset chosen yet; an id is that preset.
  // In the editor, Statement Solution chosen for a Pebble that has no preset
  // yet is held here until one is picked: a placed Pebble keeps its finish
  // meanwhile, rather than going bare.
  const [wantsPresets, setWantsPresets] = useState(false)
  useEffect(() => { if (p.preset) setWantsPresets(false) }, [p.preset])
  const presetSeries = p.preset != null || (placed && wantsPresets)
  const preset = pebblePresetFor(p.preset)

  // One question at a time — see lib/gate.js. The model is answered for you
  // when there is one; the colour waits on it only when there is none.
  const gate = gateOf(p, pebbleRequired(p))
  // Direction first, the Pebble's one question of shape (lib/direction.js):
  // not one to answer — it opens as the Pebble is drawn — so nothing below
  // waits on it.
  const waits = { rot: gate('model'), colour: gate.before('colour'), drop: gate('colour') }
  const first = ['rot', 'colour', 'drop'].find((k) => waits[k])
  const lock = (k) => (waits[k] ? (k === first ? waits[k] : true) : null)

  // Every series but Statement Solution is a colour family; leaving it says
  // so, or the preset would put its textures straight back (reconcilePebble).
  const series = [
    ...PEBBLE_OWN_FAMILIES.map((f) => ({ value: f, label: COLOUR_FAMILIES[f]?.label ?? f })),
    { value: PRESET_SERIES, label: COLOUR_FAMILIES['statement-solution']?.label ?? 'Statement Solution' },
  ]
  // On the brush, Statement Solution is asked as a colour is (preset ''). In
  // the editor it waits for a preset (wantsPresets), and a colour series
  // chosen there starts at its first colour, so a placed Pebble is never bare.
  const pickSeries = (v) => {
    if (v === PRESET_SERIES) return placed ? setWantsPresets(true) : onChange({ preset: '' })
    setWantsPresets(false)
    return onChange(placed
      ? { family: v, preset: null, colour: pebbleColours(v)[0]?.code ?? null, pebbleOverrides: {} }
      : { family: v, preset: null })
  }

  const height = (
    <Field label="Suspension height" help="Slab to the top of the assembly."
      locked={placed ? null : lock('drop')} summary={p.drop == null ? null : `${Math.round(p.drop * 1000)} mm`}>
      <HeightStepper
        value={Math.round((p.drop ?? PEBBLE_DROP.default) * 1000)}
        min={Math.round(PEBBLE_DROP.min * 1000)}
        max={Math.round(PEBBLE_DROP.max * 1000)}
        step={10}
        unit="mm"
        onChange={(v) => onChange({ drop: v / 1000 })}
      />
    </Field>
  )

  return (
    <div className="space-y-3" data-pebble-fields>
      {!PEBBLE_MODELS.length && (
        <Note tone="warn">
          No Pebble model found — run <b>node scripts/build-pebble.mjs</b>, then{' '}
          <b>npm run manifest</b>.
        </Note>
      )}

      {/* DIRECTION: "pebble and fly also needs to have direction buttons" —
          Vertical or Horizontal, as the baffles' (DirectionField). */}
      <DirectionField type="pebble" params={p} onChange={onChange} locked={placed ? null : lock('rot')} />

      {/* Its own row, so changing it is plain: a colour of the other series
          does not carry over, and the colour is asked again. */}
      <Field label="Series" hint={COLOUR_FAMILIES[presetSeries ? 'statement-solution' : family]?.label} locked={lock('colour')}>
        <div data-pebble-series>
          {/* A dropdown, as every product's finish series is ("when we are
              selecting finishes series, have it dropdown instead of buttons"). */}
          <Select
            value={presetSeries ? PRESET_SERIES : family ?? ''}
            options={[{ value: '', label: 'Choose a series…' }, ...series]}
            onChange={pickSeries}
          />
        </div>
      </Field>

      {presetSeries ? (
        <Field label="Preset" hint={preset ? presetName(preset) : '—'} locked={placed ? null : lock('colour')}>
          <PebblePresetPicker value={p.preset} onPick={(id) => onChange({ preset: id })} />
          {/* Each design seen from below — see StatementViewer. */}
          <StatementDetailButton count={offeredPebblePresets().length} onOpen={() => setViewing(true)} />
          {viewing && (
            <StatementViewer
              type="pebble" label="Pebble" presets={offeredPebblePresets()} value={p.preset}
              nameOf={presetName} metaOf={presetParts} codesOf={(preset) => preset.pebbles}
              onPick={(id) => onChange({ preset: id })} onClose={() => setViewing(false)}
            />
          )}
          <Note>
            Finished designs: a Statement Solution texture on every pebble. Once placed, a preset keeps its
            textures — it can be moved, turned, copied, hung higher or lower, removed, or given another preset
            here, but not recoloured a pebble at a time.
          </Note>
        </Field>
      ) : (
      <Field label={cloth ? 'Fabric' : 'Colour'} hint={chosen?.label ?? chosen?.code ?? '—'} locked={lock('colour')}>
        <div className={SWATCHES} data-pebble-colours>
          {colours.map((sw) => (
            <button
              key={sw.code}
              type="button"
              title={sw.code}
              data-colour={sw.code}
              onClick={() => onChange({ colour: sw.code })}
              style={{ background: sw.hex }}
              className={`${SWATCH} ${
                p.colour === sw.code ? 'ring-2 ring-accent' : 'ring-1 ring-line'
              }`}
            />
          ))}
        </div>
        {/* VIEW IN DETAIL: "we want a view in detail modal for every product" */}
        {colours.length > 0 && (
          <DetailButton name="pebble" hint={`${colours.length} ${cloth ? 'Designer Textile shades' : 'colours'}`} onOpen={() => setViewingColours(true)} />
        )}
        {viewingColours && (
          <FinishViewer
            kind="pebble"
            title={`Pebble — ${COLOUR_FAMILIES[family]?.label ?? family}`}
            subtitle="Every colour a Pebble comes in, big. Click one to choose it."
            groups={[{ id: family, label: COLOUR_FAMILIES[family]?.label ?? family, items: colours.map((sw) => {
              const pn = cloth ? panelFor(sw.code) : null
              // the weave, close (lib/textileClose); a plain colour where it is one
              return { code: sw.code, name: String(sw.label ?? sw.code).replace(/^FB3_/, '').replace(/_/g, ' '), sub: sw.code, style: pn ? textileSwatchStyle(pn) : { background: sw.hex }, textile: pn ? sw.code : undefined }
            }) }]}
            value={p.colour}
            onPick={(code) => onChange({ colour: code })}
            onClose={() => setViewingColours(false)}
          />
        )}
        <Note>
          {cloth
            ? 'The ten Designer Textile shades the Fly comes in, all FB3 — the same cloth, laid flat across the Pebble at true scale, so a Pebble and a Fly in one shade match.'
            : ''}
          {' '}The {cloth ? 'fabric' : 'colour'} of the whole Pebble; once placed, any pebble can have
          its own of the same series — in the pencil&apos;s editor{PAINT_OFFERED ? ', or with the paint tool' : ''}.
        </Note>
      </Field>
      )}

      {height}

      {entry && (
        <Note>
          {/* The Flower's own words: it has wings and no rails. */}
          {PRESET_MODELS[entry.id]?.presetOnly ? `The ${PRESET_MODELS[entry.id].name}` : 'A Pebble'} occupies{' '}
          {Math.round(entry.plan.x * 1000)} × {Math.round(entry.plan.z * 1000)} mm and hangs{' '}
          {Math.round(entry.heightMm)} mm deep:{' '}
          {PRESET_MODELS[entry.id]?.presetOnly
            ? `${entry.pebbles} felt ${PRESET_MODELS[entry.id].parts} round a centre.`
            : `${entry.pebbles} pebbles on two rails, hung from four fixings.`}
        </Note>
      )}
    </div>
  )
}
