// What a placed set is called: its name, and the design code of what it wears.
//
// Said in one place because three things say it — the chip that appears over a
// set on hover, the editor that chip opens, and the right panel — and the same
// product spelled two ways is how a client comes to ask whether they are two
// products.
//
// The code is read off the schedule, not worked out again here. The schedule is
// what gets ordered, so a chip that named a finish the order did not would be
// the chip that is wrong.

import { buildSchedule } from './store.js'
import { baffleLabel, PRODUCT_TYPES, designCode } from './catalog.js'
import { tileTypeOf, TILE_SIZES, patternSetOf, patternPanelName } from './tiles.js'
import { pebblePresetFor, presetLabel } from './pebblePresets.js'
import { flyPresetFor } from './flyPresets.js'
import { flyName } from './fly.js'

const title = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '')

/** The product and its size: "Hexagon cloud 1200", "Univic Strip 600 × 600". */
export function itemName(item) {
  const p = item?.params ?? {}
  if (item?.type === 'tiles') {
    // tileTypeOf falls back to the default range for a key it does not know,
    // which would name an unchosen range after one that was never picked.
    const range = p.ttype ? tileTypeOf(p.ttype).label : PRODUCT_TYPES.tiles.label
    return [range, TILE_SIZES[p.size]?.label].filter(Boolean).join(' ')
  }
  if (item?.type === 'clouds') {
    return [p.shape ? `${title(p.shape)} cloud` : 'Cloud', p.size].filter((x) => x != null).join(' ')
  }
  // A preset by its design's name: it is that design, not a Pebble or a Fly
  // that happens to wear these textures. See lib/pebblePresets.js and
  // lib/flyPresets.js.
  if (item?.type === 'fly') {
    const fly = flyName(p.size ?? null, !!p.mirrored)
    const preset = flyPresetFor(p.preset)
    return preset ? `${fly} · ${preset.name}` : fly
  }
  if (item?.type === 'pebble') {
    const preset = pebblePresetFor(p.preset)
    return preset ? presetLabel(preset) : 'Pebble'
  }
  return baffleLabel(p)
}

/**
 * The ground a set takes, in millimetres: "1046 × 1208 mm".
 *
 * Not its cell count. A cell is a millimetre at the default pitch and something
 * else in a room with its own, and "1046 × 1208 cells" told nobody anything in
 * either — so it goes through the pitch the grid actually has.
 */
export const footprintLabel = (item, pitch) =>
  `${Math.round(item.ci * pitch * 1000)} × ${Math.round(item.cj * pitch * 1000)} mm`

/**
 * { name, code, more } for one placed set.
 *
 * `code` is the finish MOST of it wears — a block with one accent tile is still
 * named for the other eleven — and `more` counts the other finishes in it, so
 * the chip can say "+1" rather than pretend the accent is not there. Null code
 * when no finish has been chosen yet, or when a model wears its own materials.
 */
export function itemLabel(item) {
  const rows = item ? buildSchedule([item]).rows : []
  const main = rows.reduce((best, r) => (!best || r.qty > best.qty ? r : best), null)
  const p = item?.params ?? {}
  const family = item?.type === 'tiles' ? tileTypeOf(p.ttype)?.family : null

  // A WHOLE SET is one design, not four finishes: "Pattern 1 · CT5-NC-01", with
  // `more` counting only what is not one of its quarters — a tile given its own.
  if (family && p.patternSet) {
    const set = patternSetOf(family, p.patternSet)
    const own = (r) => r.code?.startsWith(`${p.patternSet}_`)
    return {
      name: itemName(item),
      code: set ? `${set.name} · ${set.id}` : p.patternSet,
      more: rows.filter((r) => !own(r)).length,
    }
  }
  // A PEBBLE OF MIXED COLOURS is one line on the schedule, so it is named for
  // the colour most of its pebbles wear, and `more` counts the others.
  if ((item?.type === 'pebble' || item?.type === 'fly') && main?.mix?.length > 1) {
    return { name: itemName(item), code: designCode(main.family, main.mix[0].colour), more: main.mix.length - 1 }
  }
  // One quarter of a set says which: "Pattern 1 · A · CT5-NC-01_1".
  const named = family ? patternPanelName(family, main?.code) : null
  return {
    name: itemName(item),
    code: named ? `${named} · ${main.code}` : main?.code ?? null,
    more: Math.max(0, rows.length - 1),
  }
}
