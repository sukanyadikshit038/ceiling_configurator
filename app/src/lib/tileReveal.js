// Which sides of a ceiling tile have another tile carrying its grid's reveal
// line on — so the reveal strips stop at the corner where nothing does. Asked
// for on a screenshot of a block's corner, the black reveal strips standing a
// few millimetres past where they meet: "the corners dont overextend".
//
// A placed block is laid as its tiles, each its own piece drawing its whole
// frame (splitTileBlock in the store), so a tile cannot tell an outer corner
// from an inner one on its own: it asks the ceiling. A side carries on where
// another tile ON THE SAME GRID abuts it there; across a tile on another grid,
// or nothing, the line ends.

import { footprint } from './grid.js'

/** How near two footprint edges must be, in grid cells (millimetres), to abut. */
export const ABUT_CELLS = 2

/**
 * `{ xNeg, xPos, zNeg, zPos }` for this tile, in its OWN frame (the model's
 * rail sides, before the tile's turn): true where a tile on the same grid
 * abuts that side, along at least part of it.
 */
export function revealEnds(item, items, g) {
  const none = { xNeg: false, xPos: false, zNeg: false, zPos: false }
  if (!item || item.type !== 'tiles') return none
  const fp = footprint(item, g)
  const others = items
    .filter((o) => o.id !== item.id && o.type === 'tiles' && o.params?.grid === item.params?.grid)
    .map((o) => footprint(o, g))
  const overlapI = (o) => Math.min(o.i0 + o.ci, fp.i0 + fp.ci) - Math.max(o.i0, fp.i0) > ABUT_CELLS
  const overlapJ = (o) => Math.min(o.j0 + o.cj, fp.j0 + fp.cj) - Math.max(o.j0, fp.j0) > ABUT_CELLS
  const near = (a, b) => Math.abs(a - b) <= ABUT_CELLS
  // The grid direction a side of the tile's own frame faces, turned as the
  // tile is drawn (Euler Y by rot: x' = x cos + z sin, z' = -x sin + z cos).
  const t = ((item.rot ?? 0) * Math.PI) / 180
  const facing = (lx, lz) => [Math.round(lx * Math.cos(t) + lz * Math.sin(t)), Math.round(-lx * Math.sin(t) + lz * Math.cos(t))]
  const abuts = ([dx, dz]) => others.some((o) => (
    dx > 0 ? near(o.i0, fp.i0 + fp.ci) && overlapJ(o)
      : dx < 0 ? near(o.i0 + o.ci, fp.i0) && overlapJ(o)
        : dz > 0 ? near(o.j0, fp.j0 + fp.cj) && overlapI(o)
          : dz < 0 ? near(o.j0 + o.cj, fp.j0) && overlapI(o) : false))
  return {
    xNeg: abuts(facing(-1, 0)), xPos: abuts(facing(1, 0)),
    zNeg: abuts(facing(0, -1)), zPos: abuts(facing(0, 1)),
  }
}

/** The same as a short key, for a store selector: '1010' and the like. */
export const revealEndsKey = (e) => [e.xNeg, e.xPos, e.zNeg, e.zPos].map((v) => (v ? 1 : 0)).join('')
