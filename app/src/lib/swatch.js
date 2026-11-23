// What a schedule row's finish is CALLED, and what its chip LOOKS like.
//
// Two things draw them: the Schedule tab, in CSS, and the downloaded sheet, on
// a canvas. One description of each, so the order a client is sent and the one
// on screen cannot name or colour a finish two ways. The swatch is described as
// data — a solid, a gradient, a photograph — and each drawer paints it its own
// way.

import { getSwatch } from './catalog.js'

/** The finish as an order line says it: "CL-04 Blue", "600×600 · WD-NC-05". */
export function finishName(row) {
  // A row that names its own finish wins: the tile range is not one of the
  // baffle colour families, so looking its code up there would silently return
  // that family's FIRST swatch and label every tile the same.
  if (row.finishLabel) return row.finishLabel
  if (row.model && !row.colour) return 'model materials'
  if (typeof row.colour === 'string' && row.colour.startsWith('fabric:')) return 'Uploaded fabric'
  const sw = getSwatch(row.family, row.colour)
  // `label` where a family has one. Cloud Series codes are a design and a
  // colour joined for storage — "CL-04_Blue" — and an order line should read
  // "CL-04 Blue", which is the same thing said to a person.
  return sw?.label ?? sw?.code ?? row.colour ?? '—'
}

/**
 * The chip for a row, as data:
 *   { kind: 'solid', hex } · { kind: 'gradient', from, to, angle }
 *   { kind: 'split', colours } — a mixed Pebble, its colours side by side
 *   { kind: 'photo', src, base, grain } · { kind: 'hatched' }
 */
export function swatchSpec(row) {
  // A PEBBLE OF MIXED COLOURS: its colours side by side, commonest first, up
  // to four — before the label check, since it names its own finish too
  // ("5 Teal, 3 Navy").
  if (row.mix?.length > 1) {
    const colours = row.mix.slice(0, 4).map((m) => getSwatch(row.family, m.colour)?.hex).filter(Boolean)
    if (colours.length > 1) return { kind: 'split', colours }
  }
  if (row.finishLabel) return { kind: 'solid', hex: '#8a6a4a' } // the tile range paints its own chips
  const sw = getSwatch(row.family, row.colour)
  if (!sw) return { kind: 'hatched' }
  if (sw.from) return { kind: 'gradient', from: sw.from, to: sw.to, angle: 90 }
  if (sw.hex) return { kind: 'solid', hex: sw.hex }
  // The photo itself, where a swatch is one (Univic Strip): the real face, with
  // the gradient beneath it for the moment before it has loaded.
  if (sw.thumb) return { kind: 'photo', src: sw.thumb, base: sw.base, grain: sw.grain }
  if (sw.base) return { kind: 'gradient', from: sw.base, to: sw.grain, angle: 160 }
  return { kind: 'solid', hex: '#5b6770' }
}

/** The same chip as a CSS style, for the Schedule tab. */
export function swatchCss(spec) {
  switch (spec.kind) {
    case 'hatched':
      return { background: 'repeating-linear-gradient(45deg,#5b6470 0 2px,#2c333c 2px 4px)' }
    case 'gradient':
      return { background: `linear-gradient(${spec.angle}deg, ${spec.from}, ${spec.to})` }
    case 'split': {
      const w = 100 / spec.colours.length
      return { background: `linear-gradient(90deg, ${spec.colours.map((c, i) => `${c} ${i * w}% ${(i + 1) * w}%`).join(', ')})` }
    }
    case 'photo':
      return {
        backgroundImage: `url(${spec.src}), linear-gradient(160deg, ${spec.base}, ${spec.grain})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    default:
      return { background: spec.hex }
  }
}
