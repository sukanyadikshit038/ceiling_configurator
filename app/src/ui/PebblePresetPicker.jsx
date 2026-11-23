// The Pebble presets, as swatches to choose from — and, with `onPick` left
// out, the one a placed preset Pebble wears, shown with its name and not
// offered. See lib/pebblePresets.js; the swatches themselves are PresetCards,
// shared with the Fly's.
//
// The Pebble's own designs only. Those on a model of their own — the Flower
// and the 2 and 3 Formations — are the Fly's ("all these four are of fly"):
// cards in the Fly's layout presets (lib/presets.js), not swatches here.

import { PEBBLE_PRESETS, pebblePresetFor, presetName, presetParts } from '../lib/pebblePresets.js'
import { presetOnlyModel } from '../lib/pebble.js'
import PresetCards from './PresetCards.jsx'

/** The presets this panel offers: the Pebble's own. */
export const offeredPebblePresets = () => PEBBLE_PRESETS.filter((p) => !presetOnlyModel(p.model))

/**
 * The presets to choose from (`onPick`), or the one a placed Pebble wears
 * (no `onPick`: shown, not offered).
 */
export default function PebblePresetPicker({ value, onPick }) {
  const list = onPick ? offeredPebblePresets() : [pebblePresetFor(value)].filter(Boolean)
  return (
    <PresetCards
      list={list} value={value} onPick={onPick} dataAttr="data-pebble-presets"
      codesOf={(preset) => preset.pebbles} meta={presetParts} nameOf={presetName}
    />
  )
}
