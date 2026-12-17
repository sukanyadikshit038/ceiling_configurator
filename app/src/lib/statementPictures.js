// THE STATEMENT SOLUTION PICTURES, TAKEN ONCE AND KEPT AS FILES.
//
// Asked for: "in fly and pebble, instead of drawing in real time for statement
// solutions just take pics. save in device in appropriate folder and use it."
// The View in detail of a Fly's or a Pebble's Statement Solution drew every
// design from below in the browser as it opened (lib/statementShots, through
// the live renderer): a spinner on each card for a few seconds, every
// textures' file fetched, the graphics card busy. Now each design's picture
// is taken ONCE, by scripts/shoot-statements.mjs driving that same renderer,
// and saved with the other supplied pictures:
//
//   assets/previews/statement/fly/<design id>.webp
//   assets/previews/statement/pebble/<design id>.webp
//
// served at /assets/ as every asset is, uploaded with previews/ by
// upload-files, and — like all of assets/ — kept out of this public repo (the
// designs are UniVicoustic's). The viewer only loads them.
//
// Taken of the design itself — on a fresh brush, unturned, at the default
// ceiling colour — not of whatever the brush happens to hold.

import { assetUrl } from './assets.js'
import { FLY_PRESETS } from './flyPresets.js'
import { PEBBLE_PRESETS } from './pebblePresets.js'
import { defaultFlyParams, reconcileFly } from './fly.js'
import { defaultPebbleParams, reconcilePebble, presetOnlyModel } from './pebble.js'

/** Where they are, under the asset folder: one folder per product. */
export const STATEMENT_DIR = 'previews/statement'
/** WebP: a 480 px picture is 10 to 40 KB, where the PNG the renderer gives is several times that. */
export const STATEMENT_EXT = 'webp'
export const STATEMENT_QUALITY = 0.9
/** The products that have them. */
export const STATEMENT_TYPES = Object.freeze(['fly', 'pebble'])

/** A design's picture, by product and design id. */
export const statementPictureUrl = (type, id) => assetUrl(`${STATEMENT_DIR}/${type}/${id}.${STATEMENT_EXT}`)

/** Its file, relative to the asset folder — what the shooting script writes. */
export const statementPictureFile = (type, id) => `${STATEMENT_DIR}/${type}/${id}.${STATEMENT_EXT}`

/**
 * The designs each product's View in detail offers, and so the ones pictured:
 * every Fly design; the Pebble's own (not those on a Fly's model — see
 * presetOnly, lib/pebble).
 */
export function statementDesigns(type) {
  if (type === 'fly') return FLY_PRESETS
  if (type === 'pebble') return PEBBLE_PRESETS.filter((p) => !presetOnlyModel(p.model))
  return []
}

/** The spec a design's picture is taken of: the design on a fresh brush, unturned. */
export function statementPictureParams(type, id) {
  if (type === 'fly') return reconcileFly({ ...defaultFlyParams(), preset: id, rot: 0 })
  if (type === 'pebble') return reconcilePebble({ ...defaultPebbleParams(), preset: id, rot: 0 })
  return null
}
