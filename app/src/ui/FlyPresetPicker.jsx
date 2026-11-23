// The Fly presets, as swatches to choose from — and, with `onPick` left out,
// the one a placed preset Fly wears, shown with its name and not offered. See
// lib/flyPresets.js; the swatches themselves are PresetCards, shared with the
// Pebble's.

import { FLY_PRESETS, flyPresetFor } from '../lib/flyPresets.js'
import PresetCards from './PresetCards.jsx'

/**
 * The presets to choose from (`onPick`), or the one a placed Fly wears (no
 * `onPick`: shown, not offered).
 */
export default function FlyPresetPicker({ value, onPick }) {
  const list = onPick ? FLY_PRESETS : [flyPresetFor(value)].filter(Boolean)
  return (
    <PresetCards
      list={list} value={value} onPick={onPick} dataAttr="data-fly-presets"
      codesOf={(preset) => preset.wings} meta={(preset) => `Fly ${preset.size}`}
    />
  )
}
