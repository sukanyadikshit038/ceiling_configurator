// Preset SWATCHES, for any product made of parts that each wear a texture —
// the Pebble's presets (PebblePresetPicker) and the Fly's (FlyPresetPicker).
// One drawing for both, so a fix to it is made once.
//
// Each preset is a normal-sized swatch, in the grid the colour swatches use,
// split into one compartment per texture it uses (lib/presetSwatch.js) — asked
// for in place of the plan of the whole Pebble: "we want it in form of normal
// size swatches but the swatches will be compartmentalized". Its name on
// hover and in the field's header, as a colour's is. A print's cuts are one
// compartment ("they are very similar").

import { useSyncExternalStore } from 'react'
import { SWATCHES, SWATCH } from './bits.jsx'
import { presetCompartments, presetGrid, presetTitle } from '../lib/presetSwatch.js'
import { statementThumbUrl, statementTexture, subscribeStatement, statementVersion } from '../lib/pebbleStatement.js'

/**
 * The compartments, filling whatever box they are put in: rows of equal
 * height, each row's compartments of equal width, a hairline between. Each
 * compartment its texture's picture — a print whole, a fabric as a patch —
 * on its average colour while the picture loads.
 */
export function PresetCompartments({ codes }) {
  useSyncExternalStore(subscribeStatement, statementVersion, statementVersion)
  const rows = presetGrid(codes)
  return (
    <span className="flex h-full w-full flex-col gap-px bg-surface" data-preset-swatch>
      {rows.map((row, r) => (
        <span key={r} className="flex min-h-0 flex-1 gap-px">
          {row.map((code) => {
            const thumb = statementThumbUrl(code)
            return (
              <span
                key={code}
                data-preset-part
                data-texture={code}
                className="min-w-0 flex-1"
                style={{
                  backgroundColor: statementTexture(code)?.hex ?? '#c9c4ba',
                  backgroundImage: thumb ? `url(${thumb})` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
            )
          })}
        </span>
      ))}
    </span>
  )
}

/** "3 textures" — and "1 texture", for a design in one fabric (the Flower's). */
const textures = (n) => `${n} texture${n === 1 ? '' : 's'}`

/**
 * The presets to choose from (`onPick`): a grid of swatches. Or, with no
 * `onPick`, the one a placed set wears — its swatch and its name beside it,
 * shown, not offered. `codesOf` is a preset's parts' textures; `meta` is said
 * under the name ("8 pebbles", "Fly 8"); `nameOf` is the name it goes by,
 * its own unless said ("Flower · Pale Blue" among the Pebble's).
 */
export default function PresetCards({ list, value, onPick, codesOf, meta, dataAttr, nameOf = (preset) => preset.name }) {
  if (!onPick) {
    return (
      <div {...{ [dataAttr]: '' }}>
        {list.map((preset) => (
          <div key={preset.id} data-preset={preset.id} className="flex items-center gap-3" title={presetTitle(nameOf(preset), codesOf(preset))}>
            <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-md ring-1 ring-line">
              <PresetCompartments codes={codesOf(preset)} />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[12px] font-semibold text-txt">{nameOf(preset)}</span>
              <span className="block text-[10px] text-txt-3">{meta(preset)} · {textures(presetCompartments(codesOf(preset)).length)}</span>
            </span>
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className={SWATCHES} {...{ [dataAttr]: '' }}>
      {list.map((preset) => {
        const on = preset.id === value
        return (
          <button
            key={preset.id}
            type="button"
            data-preset={preset.id}
            aria-pressed={on}
            aria-label={nameOf(preset)}
            title={presetTitle(nameOf(preset), codesOf(preset))}
            onClick={() => onPick(preset.id)}
            className={`${SWATCH} block overflow-hidden p-0 ${on ? 'ring-2 ring-accent' : 'ring-1 ring-line'}`}
          >
            <PresetCompartments codes={codesOf(preset)} />
          </button>
        )
      })}
    </div>
  )
}
