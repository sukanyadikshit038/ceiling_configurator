// A preset's SWATCH: a normal-sized swatch split into one compartment per
// texture the preset uses — the Pebble's presets and the Fly's alike.
//
// Asked for: "the thumbnails for statements solutions needs to be refactored,
// rn its showing the whole pebble but we want it in form of normal size
// swatches but the swatches will be compartmentalized … three finishes - A, B
// and C - so the swatch will have three compartments … if 4 finishes, 4
// compartments". Decided with the user:
//   - GRID TILES, not strips or wedges: 3 in a row, 2 × 2 for 4, 3 over 2 for
//     5, 3 over 3 for 6 — each compartment squarer, so a print shows more;
//   - ALL EQUAL: one compartment a texture, however many parts wear it (a row
//     shorter than the first is spread to the swatch's width, so 5 fills it);
//   - the name on hover and in the field's header, as a colour's is.
// Then: "in textures like ABC-01-a or ABC-01-b, consider them only 1 texture
// and show any one of them in the swatch (swatches only), cause they are very
// similar" — so A PRINT IS ONE COMPARTMENT, however many of its cuts the
// preset wears, shown by one of them. Only here: the presets, the parts list
// and the textures on the ceiling keep every cut as it is.
//
// Pure, so the order and the grid are checked without a renderer.

import { statementTexture } from './pebbleStatement.js'

/**
 * The print a texture is a cut of — "WP-OR-02" for WP-OR-02_A — or null for a
 * plain. From the built manifest; before it has landed, from the key: a print's
 * cut is one capital letter at its end (a plain's like TP-NE-14_Straw is not).
 */
export function printOf(code) {
  const t = statementTexture(code)
  if (t) return t.kind === 'print' ? t.code : null
  return /^(.+)_[A-Z]$/.exec(code ?? '')?.[1] ?? null
}

/** A print's cut letter: "A" for WP-OR-02_A. */
const cutOf = (code) => statementTexture(code)?.cut ?? /_([A-Z])$/.exec(code ?? '')?.[1] ?? ''

/**
 * The textures a preset's swatch shows: its PRINTS first, ONE EACH — by the
 * first of its cuts the preset wears, A before B, the cuts being "very similar"
 * — then its plains in the order its parts first wear them. A collection reads
 * that way (the print, then the fabrics made to go with it). `codes` is the
 * preset's parts' textures.
 */
export function presetCompartments(codes) {
  const once = [...new Set(codes ?? [])]
  const byPrint = new Map()
  for (const c of [...once].sort()) {
    const pr = printOf(c)
    if (pr && !byPrint.has(pr)) byPrint.set(pr, c)
  }
  return [...[...byPrint.values()].sort(), ...once.filter((c) => !printOf(c))]
}

/**
 * How many compartments go in each row: [n] for up to three, then two rows,
 * the first the longer — [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]; past eight,
 * rows as near square as they come.
 */
export function presetGridRows(n) {
  if (n <= 0) return []
  if (n <= 3) return [n]
  const rowCount = n <= 8 ? 2 : Math.ceil(Math.sqrt(n))
  const rows = []
  let left = n
  for (let r = rowCount; r > 0; r--) {
    const take = Math.ceil(left / r)
    rows.push(take)
    left -= take
  }
  return rows
}

/** The compartments in their rows: [[code, code, code], [code, code]]. */
export function presetGrid(codes) {
  const order = presetCompartments(codes)
  const out = []
  let i = 0
  for (const k of presetGridRows(order.length)) {
    out.push(order.slice(i, i + k))
    i += k
  }
  return out
}

/**
 * The swatch's hover text, a compartment at a time, each with how many parts
 * wear it — a print with the cuts it is worn in: "Sage & Slate — WP-YL-01
 * (A, B) ×2, FB-PT-58 ×2, FB-GR-08 ×2, FB2_Blue_2 ×2".
 */
export function presetTitle(name, codes) {
  const say = (c) => {
    const pr = printOf(c)
    const worn = codes.filter((x) => (pr ? printOf(x) === pr : x === c))
    const times = worn.length > 1 ? ` ×${worn.length}` : ''
    if (!pr) return `${c}${times}`
    const cuts = [...new Set(worn)].sort().map(cutOf)
    return `${pr}${cuts.length > 1 ? ` (${cuts.join(', ')})` : ` ${cuts[0]}`}${times}`
  }
  return `${name} — ${presetCompartments(codes).map(say).join(', ')}`
}
