// THE TECHNICAL SHEETS, by product — a button in the top bar opens the one for
// what is being built. Asked for: "we also have to put techincal sheet in the
// top right in the toolbar, i will give u dropbox links which u will use in
// buttons. the buttons will be according to the product." The links are the
// ones given, as given.
//
// A ceiling tile's sheet is its range's — the VMT Print Series chosen: Arte,
// Wood Perforations or Nest. Wood Classics has none given, so a tile brush on
// Wood Classics, or with no series yet, is offered all three.

import { tileCategoryOf, ARTE, NEST_FAMILY } from './tiles.js'

export const TECH_SHEETS = Object.freeze({
  baffles: Object.freeze({ id: 'baffles', label: 'Baffles', url: 'https://www.dropbox.com/scl/fo/lv3koggg3sa9hx82jl14s/ANfg09tR52G_ITg2cVkvcdQ?rlkey=z733smsmpndripch41akhbm11&st=xlt5uhih&e=1&dl=0' }),
  clouds: Object.freeze({ id: 'clouds', label: 'Geometric Clouds', url: 'https://www.dropbox.com/scl/fi/e9s3tvc2lnmlkislmj104/Geometric-Clouds.pdf?rlkey=60qdcw08vug2j887o1e0v0brt&st=8zop8uj0&e=1&dl=0' }),
  fly: Object.freeze({ id: 'fly', label: 'Fly', url: 'https://www.dropbox.com/scl/fi/8sjdyl14txk4mp36qkrcw/Fly.pdf?rlkey=vm7mjuppijgljlmmqr6ii24my&st=0if6zzit&e=1&dl=0' }),
  pebble: Object.freeze({ id: 'pebble', label: 'Pebble Cloud', url: 'https://www.dropbox.com/scl/fi/cat98akekphcynex7d1af/Pebble-Cloud.pdf?rlkey=1eb9xp4wzgv11xv1ajs5vh9y2&st=vqewap5l&e=1&dl=0' }),
})

/** The ceiling tiles' sheets, by VMT Print Series (category). */
export const TILE_SHEETS = Object.freeze({
  [ARTE]: Object.freeze({ id: 'arte', label: 'Arte Series', url: 'https://catalog.univicoustic.com/arteseries' }),
  perforated: Object.freeze({ id: 'perforated', label: 'Wood Perforations', url: 'https://catalog.univicoustic.com/woodperforation' }),
  [NEST_FAMILY]: Object.freeze({ id: 'nest', label: 'Nest Series', url: 'https://catalog.univicoustic.com/nestseries' }),
})

/**
 * The sheets for a brush, `[{ id, label, url }]`: the product's one; for
 * ceiling tiles, its series' one — or, with none (Wood Classics, or no series
 * yet), all three of the tiles'. Empty for anything without a sheet.
 */
export function techSheetsFor(brush) {
  if (!brush) return []
  if (brush.type === 'tiles') {
    const p = brush.params ?? {}
    const series = p.category ?? tileCategoryOf(p.ttype)
    const own = TILE_SHEETS[series]
    return own ? [own] : Object.values(TILE_SHEETS)
  }
  const sheet = TECH_SHEETS[brush.type]
  return sheet ? [sheet] : []
}
