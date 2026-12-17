// A layout drawn as a small diagram, seen from below — the preset carousel's
// pictures (see PresetCarousel).
//
// Asked for: "the layout preset ui will change, it will be removed from the
// left sidebar and be put into the bottom of the main preview screen like a
// carousel of previews of those presets in bottom view". Decided with the user:
// DRAWN diagrams, for now — flat shapes in each part's finish colour — rather
// than rendered pictures.
//
// Drawn from the sets themselves, not from a picture of them: every fin of a
// baffle run, every cloud in its outline, a tile block with its joints, a Fly
// or a Pebble by its footprint. The geometry is the scene's own — the fin
// pitch and sizes the renderer spaces by, a cloud's measured extent, the
// footprint a set is placed by — so a diagram cannot disagree with the 3D view
// about where anything is.
//
// FROM BELOW, as the bottom of the view cube and the downloaded sheet are:
// the plan from above, mirrored left to right.
//
// Pure: items and a grid in, shapes out. No DOM, so it is checked without a
// browser.

import { footprint, footprintCentre } from './grid.js'
import { MM, getSwatch, finPitch, modelPitch, finSizeMm, finFinish } from './catalog.js'
import { cloudExtent } from './clouds.js'
import { panelFor } from './textiles.js'
import { seriesHex } from './cloudSeries.js'

/** The colour of a part with no finish to read — a model's own, say. */
export const NO_FINISH = '#9aa0a6'

/**
 * The flat colour a finish is drawn in: its swatch's hex, the first of a fade's
 * two, a photo swatch's base colour — then a Designer Textile panel's, then a
 * Cloud Series design's.
 */
export function fillOf(family, colour) {
  if (!colour) return NO_FINISH
  const sw = family ? getSwatch(family, colour) : null
  if (sw && sw.code === colour) {
    if (sw.hex) return sw.hex
    if (sw.from) return sw.from
    if (sw.base) return sw.base
  }
  const panel = panelFor(colour)
  if (panel?.hex) return panel.hex
  // Cloud Series: a design and a colour joined, CL-04_Blue.
  const cut = colour.indexOf('_')
  if (cut > 0) {
    const hex = seriesHex(colour.slice(0, cut), null, colour.slice(cut + 1))
    if (hex) return hex
  }
  return sw?.hex ?? sw?.from ?? sw?.base ?? NO_FINISH
}

/**
 * One set's parts, in metres, about its own centre and unturned — x along its
 * length, z across, as the 3D set is built.
 */
export function partsOf(item) {
  const p = item.params ?? {}
  if (item.type === 'clouds') {
    const e = cloudExtent(p)
    const fill = fillOf(p.family, p.colour)
    const L = e.length, W = e.width
    if (p.shape === 'circle') return [{ kind: 'ellipse', x: 0, z: 0, rx: L / 2, rz: W / 2, fill }]
    if (p.shape === 'hexagon') {
      return [{ kind: 'poly', fill, points: [[-L / 2, 0], [-L / 4, -W / 2], [L / 4, -W / 2], [L / 2, 0], [L / 4, W / 2], [-L / 4, W / 2]] }]
    }
    if (p.shape === 'triangle') return [{ kind: 'poly', fill, points: [[-L / 2, W / 2], [L / 2, W / 2], [0, -W / 2]] }]
    return [{ kind: 'rect', x: -L / 2, z: -W / 2, w: L, d: W, fill }]
  }
  if (item.type === 'baffles' || !item.type) {
    // N fins across the run at the set's pitch, each its own size and finish.
    const count = Math.max(1, p.count | 0)
    const pitch = p.model ? modelPitch(p) : finPitch(p)
    const span = (count - 1) * pitch
    const out = []
    for (let i = 0; i < count; i++) {
      const s = finSizeMm(p, i)
      const l = s.l * MM
      const w = Math.max(s.w * MM, 0.012)
      const f = finFinish(p, i)
      out.push({ kind: 'rect', x: -l / 2, z: -span / 2 + i * pitch - w / 2, w: l, d: w, fill: f ? fillOf(f.family, f.colour) : NO_FINISH })
    }
    return out
  }
  return null // by footprint — see planShapes
}

/**
 * Everything to draw for these items on this grid: the ceiling's size, and one
 * entry per set — where it stands, how it is turned, and its parts.
 *
 * A tile block, a Fly and a Pebble are drawn by their footprint: a tile block
 * with its joints, the others as one panel in their finish.
 */
export function planShapes(items, g) {
  const w = g.cols * g.pitch
  const d = g.rows * g.pitch
  const sets = []
  for (const it of items ?? []) {
    const fp = footprint(it, g)
    const [cx, , cz] = footprintCentre(fp, g)
    // Into the frame's own corner, (0, 0) at the ceiling's -x, -z corner.
    const at = { x: cx - g.originX, z: cz - g.originZ }
    const parts = partsOf(it)
    if (parts) {
      sets.push({ id: it.id, type: it.type ?? 'baffles', ...at, rot: it.rot ?? 0, parts })
      continue
    }
    // By footprint: already turned, so drawn unturned.
    const fw = fp.ci * g.pitch
    const fd = fp.cj * g.pitch
    const p = it.params ?? {}
    const fill = it.type === 'tiles' ? '#d9c4a3' : fillOf(p.family ?? (it.type === 'pebble' ? 'designer-textiles' : null), p.colour)
    const box = { kind: 'rect', x: -fw / 2, z: -fd / 2, w: fw, d: fd, fill, round: it.type !== 'tiles' }
    const joints = it.type === 'tiles' ? { cols: Math.max(1, p.cols | 0), rows: Math.max(1, p.rows | 0) } : null
    sets.push({ id: it.id, type: it.type, ...at, rot: 0, parts: [box], joints })
  }
  return { w, d, sets }
}
