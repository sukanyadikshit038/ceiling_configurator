// The document, its actions, and the schedule derived from it.
//
// Two kinds of state live here and are deliberately kept apart:
//
//   document  — roomId, items, obstructions, ceilingOverride. This is what a
//               saved file is, what undo snapshots, and what the schedule is
//               read off. Nothing about the camera or the panels is in it.
//   editor    — tool, selection, focus, hover, background. Never serialised,
//               because none of it changes what is ordered.
//
// Three products share one document. A baffle set, a tile block and a cloud are
// all `items` with a `type`, and the code that places, moves, rotates and
// removes them is the same code. Only three functions differ — productMissing,
// productCells and emptyParamsFor — so a caller asks the brush what it needs
// rather than assuming baffle.

import { create } from 'zustand'
import {
  BAFFLE_TYPES, COLOUR_FAMILIES, baffleCells, baffleExtent,
  defaultBaffleParams, baffleWidths, finSchedule, baffleLabel, MODEL_SPACING, MM,
  modelFinFamilies, MODEL_SIZE_LIMITS, baffleSizeMm, rotStepFor,
  emptyBrushParams, missingFields, depthRangeOf, parseWidth, BAFFLE_SHARED,
  baffleRequired, defaultBaffleHeight, designCode, modelTypeOf,
  OMBRE_BLENDS, OMBRE_DEFAULT_BLEND, OMBRE_RENAMED, blendLabel, PRODUCT_TYPES, getSwatch, baffleSwatches, PAINT_OFFERED,
} from './catalog.js'
import { modelFor, modelOfType } from './models.js'
import {
  gridOf, footprint, clampCorner, overlaps, key, onGrid,
  maskDims, maskFootprint, maskBlocks, snapCorner, snapStepOf, MASK_M,
} from './grid.js'
import { ROOMS, getRoom } from './rooms.js'
import {
  emptyTileParams, tileCells, tileMissingFields, reconcileTile, tileFinishOf, tileIsField,
  tileBlockExtent, tileFacing, tileTypeOf, patternPanelName, migrateTileParams, TILE_SIZES,
  woodOf, patternOf, TILE_FILL_MAX, tileFirstFace, tileFaceTurn,
} from './tiles.js'
import {
  emptyCloudParams, cloudCells, cloudMissingFields, reconcileCloud, cloudExtent,
} from './clouds.js'
import { xyCount, xyCounted, xyOffered } from './xy.js'
import { mergedIntoGesture, endGesture } from './gesture.js'
import {
  flyMissingFields, flyCells, emptyFlyParams, reconcileFly, flyExtent,
  flyMix, flyColourAt, flyWingCountOf, isSingleFly, flyName, SINGLE_FLY_MIN, singleFlyHalf,
  singleFlyCount, singleFlyBatchMin, singleFliesOn, isHiddenFlySize,
} from './fly.js'
import {
  pebbleMissingFields, pebbleCells, emptyPebbleParams, reconcilePebble, pebbleExtent,
  pebbleMix, pebbleColourAt, pebbleCountOf,
} from './pebble.js'
import { pebblePresetFor, presetLabel } from './pebblePresets.js'
import { flyPresetFor } from './flyPresets.js'
import { buildPreset, getPreset, placesOf } from './presets.js'
import { getLayout, saveLayout as storeLayout } from './layouts.js'
import { applyTheme, offeredBackground, SELECT_COLOUR, THEMES } from './theme.js'
import { placedFlyTurns } from './flyTurns.js'
import { pickPaint, paintFor } from './paint.js'
import { cleanupPlacements } from './cleanup.js'
import { alignPlacements } from './align.js'

// ---------------------------------------------------------------------------
// what the brush is, whichever product it holds
// ---------------------------------------------------------------------------
//
// Placing a baffle, a tile block and a cloud is the same code; knowing what one
// still needs, how big it is and what a blank one looks like is not. These three
// functions are where the products differ, so a caller asks the brush rather
// than assuming baffle.

/** The fields still to be answered, in the order the panel asks them. */
export const productMissing = (brush, { fill = false, items = [] } = {}) => { // eslint-disable-line no-unused-vars
  // A tile brush is asked its spec alone: not its print's turn (the tiles'
  // editor's, "donot put print rotation field in the sidebar"), and nothing
  // about how many: the ceiling is tiled whole (tileCeiling), and the count
  // rules went with the Quantity and the X x Y. (`fill` and `items` were for
  // those.)
  if (brush?.type === 'tiles') return tileMissingFields(brush.params)
  if (brush?.type === 'clouds') return cloudMissingFields(brush.params)
  if (brush?.type === 'fly') return flyMissingFields(brush.params)
  if (brush?.type === 'pebble') return pebbleMissingFields(brush.params)
  return missingFields(brush?.params)
}

/** Can this brush be placed on the ceiling yet? */
export const productReady = (brush, items = []) => productMissing(brush, { items }).length === 0

/**
 * What one click lays down, in cells, and how: the brush's own footprint, or
 * for clouds with an X × Y, the block of them EDGE TO EDGE — "no gap", as
 * asked. Each cloud is stepped by its footprint AS TURNED, so 45 degree clouds
 * pack by the box they actually take rather than overlapping.
 *
 * One answer for the ghost and for placeAt, so what is previewed is what lands.
 */
/**
 * One set as laid, and the step from it to the next in an X × Y: its footprint
 * AS TURNED, and EDGE TO EDGE, except a baffle run across its fins — two runs
 * side by side keep the run's own spacing between them, so the fins stay evenly
 * spaced across the lot. A run's box ends at its outer fins, and edge to edge
 * two of them would stand fin against fin. End to end along the fins they
 * meet. Across the fins is z unturned, x turned a quarter.
 *
 * Shared by brushBlock and the fills (fillPlacements), so a filled ceiling is
 * laid exactly as an X × Y of the same brush would be.
 */
export function xyStep(brush, g) {
  const base = productCells(brush, g.pitch)
  const rot = brush.params?.rot ?? 0
  const along = rot === 90 || rot === 270
  const one = footprint({ cell: [0, 0], ci: base.ci, cj: base.cj, rot }, g)
  const gap = brush.type === 'baffles' ? Math.max(0, Math.round((brush.params?.spacing ?? 0) / 1000 / g.pitch)) : 0
  const step = along ? [one.ci + gap, one.cj] : [one.ci, one.cj + gap]
  return { base, one, step }
}

export function brushBlock(brush, g) {
  const base = productCells(brush, g.pitch)
  const rot = brush.params?.rot ?? 0
  const along = rot === 90 || rot === 270
  // The clouds, Fly and Pebble: a tile's X × Y is its own block, and the
  // baffles have none any more — see lib/xy.js.
  const counted = xyOffered(brush.type)
  const nx = counted ? xyCount(brush.params?.cols ?? 1) : 1
  const ny = counted ? xyCount(brush.params?.rows ?? 1) : 1
  if (nx * ny === 1) {
    return { ci: along ? base.cj : base.ci, cj: along ? base.ci : base.cj, nx: 1, ny: 1, step: null, unit: null, base }
  }
  const { one, step } = xyStep(brush, g)
  return {
    ci: (nx - 1) * step[0] + one.ci,
    cj: (ny - 1) * step[1] + one.cj,
    nx, ny, step, unit: [one.ci, one.cj], base,
  }
}

/**
 * FILL THE CEILING with what the brush is — asked for as two buttons by the
 * X × Y: "fill rest of the ceiling, fill whole ceiling". Decided with the user:
 *   - laid as the X × Y lays them: edge to edge, a baffle run keeping its fin
 *     spacing to the next (xyStep), each set turned as the brush is;
 *   - the WHOLE ceiling replaces everything on it;
 *   - the REST is one regular grid across the whole ceiling, its places that
 *     a set or an obstruction is in the way of skipped, so everything stays
 *     in line.
 *
 * The grid is the most sets that fit, centred on the ceiling and set on the
 * 100 mm step a dropped set snaps to. A TILE is the exception: its X × Y is
 * its own block, so a fill lays tile MODULES on the ceiling's module lattice
 * from its corner — the one a hand-placed block snaps to, so filled and placed
 * tiles share their tees — and gathers the free modules into blocks of at most
 * TILE_FILL_MAX a side.
 *
 * Pure: the sets to add, as items without ids, or [] for a brush not yet
 * complete. `items` are the sets already there (ignored for the whole
 * ceiling); `blocked` the obstructions.
 */
export function fillPlacements(brush, g, { items = [], blocked = new Set(), whole = false } = {}) {
  if (productMissing(brush, { fill: true }).length) return []
  const taken = (whole ? [] : items).map((it) => footprint(it, g))
  const free = (fp) => onGrid(fp, g) && !maskBlocks(fp, g, blocked) && !taken.some((t) => overlaps(t, fp))
  if (brush.type === 'tiles') return fillTiles(brush, g, free)

  const { base, one, step } = xyStep(brush, g)
  const count = (cells, size, stp) => (cells < size ? 0 : Math.floor((cells - size) / stp) + 1)
  const nI = count(g.cols, one.ci, step[0])
  const nJ = count(g.rows, one.cj, step[1])
  const [si, sj] = snapStepOf(brush, g)
  const i0 = Math.floor((g.cols - ((nI - 1) * step[0] + one.ci)) / 2 / si) * si
  const j0 = Math.floor((g.rows - ((nJ - 1) * step[1] + one.cj)) / 2 / sj) * sj
  // A set is one set: the X × Y count is the brush's, not the set's.
  const params = structuredClone(brush.params)
  if (xyCounted(brush.type)) { delete params.cols; delete params.rows }
  const rot = brush.params?.rot ?? 0
  const out = []
  for (let r = 0; r < nJ; r++) {
    for (let c = 0; c < nI; c++) {
      const cell = [i0 + c * step[0], j0 + r * step[1]]
      // Tested as the set it would be, its footprint the placement check's own:
      // a cloud's carries its outline (a hexagon is measured as a hexagon,
      // layers.js), so the fill skips only what placing by hand would refuse.
      const set = { type: brush.type, params, ci: base.ci, cj: base.cj, cell, rot }
      if (!free(footprint(set, g))) continue
      // a Fly 8's wings turned at random, each its own (lib/flyTurns)
      out.push({ ...set, params: placedFlyTurns(structuredClone(params)) })
    }
  }
  return out
}

/**
 * Tiles: the free modules of the lattice, gathered into rectangles a row at a
 * time — as wide as runs free, then as deep as that whole width stays free —
 * and each split EVENLY into blocks of at most TILE_FILL_MAX a side, so a
 * 33-module run is three of 11 rather than 16, 16 and a strip of one. Laid
 * unturned: a block's X × Y is its own tiles.
 */
function fillTiles(brush, g, free) {
  const mod = brush.params?.moduleMm
  if (!(mod?.x > 0 && mod?.z > 0)) return []
  const mi = Math.max(1, Math.round(mod.x / 1000 / g.pitch))
  const mj = Math.max(1, Math.round(mod.z / 1000 / g.pitch))
  const nI = Math.floor(g.cols / mi)
  const nJ = Math.floor(g.rows / mj)
  const open = Array.from({ length: nJ }, (_, r) =>
    Array.from({ length: nI }, (_, c) => free({ i0: c * mi, j0: r * mj, ci: mi, cj: mj })))
  const out = []
  for (let r = 0; r < nJ; r++) {
    for (let c = 0; c < nI; c++) {
      if (!open[r][c]) continue
      let w = 0
      while (c + w < nI && open[r][c + w]) w++
      let h = 1
      while (r + h < nJ && open[r + h].slice(c, c + w).every(Boolean)) h++
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) open[y][x] = false
      // split evenly, at most TILE_FILL_MAX a side
      const bx = Math.ceil(w / TILE_FILL_MAX)
      const by = Math.ceil(h / TILE_FILL_MAX)
      for (let y = 0; y < by; y++) {
        for (let x = 0; x < bx; x++) {
          const fc = Math.floor((w * (x + 1)) / bx) - Math.floor((w * x) / bx)
          const fr = Math.floor((h * (y + 1)) / by) - Math.floor((h * y) / by)
          const params = reconcileTile({ ...structuredClone(brush.params), cols: fc, rows: fr, tileOverrides: {}, rot: 0, quantity: null })
          out.push({
            type: 'tiles', params, ...tileCells(params, g.pitch),
            cell: [(c + Math.floor((w * x) / bx)) * mi, (r + Math.floor((h * y) / by)) * mj], rot: 0,
          })
        }
      }
    }
  }
  return out
}

/**
 * THE CEILING TILED WHOLE, from the brush: "when all the fields are filled
 * just populate the whole cieling with the selection". Decided with the user,
 * the tiles fill AROUND everything else: `items` (the other products) and the
 * obstructions stay where they are, and every module of the lattice free of
 * them takes a tile. The lattice is the one a placed tile snaps to and Fill
 * lays (fillTiles), from the ceiling's corner, so a tile placed by hand later
 * lines up with them.
 *
 * Each tile its own piece, as a placed block's are (splitTileBlock), and each
 * carrying its place in the fill (`tileAt`: across, down, and the fill's width
 * in tiles), so the grain is laid across the whole ceiling with no two
 * neighbours alike (tileGrainKey), and a set of four (Floral) quarters across
 * it as it would across one block. Pure: the tiles to lay, without ids or a
 * set, or [] for a brush not yet complete.
 */
export function tileCeilingPlacements(brush, g, { items = [], blocked = new Set() } = {}) {
  if (brush?.type !== 'tiles' || productMissing(brush).length) return []
  const block = reconcileTile({ ...structuredClone(brush.params), cols: 1, rows: 1, tileOverrides: {}, rot: 0 })
  const mod = block.moduleMm
  if (!(mod?.x > 0 && mod?.z > 0)) return []
  const mi = Math.max(1, Math.round(mod.x / 1000 / g.pitch))
  const mj = Math.max(1, Math.round(mod.z / 1000 / g.pitch))
  const nI = Math.floor(g.cols / mi)
  const nJ = Math.floor(g.rows / mj)
  const taken = items.map((it) => footprint(it, g))
  const cells = tileCells(block, g.pitch)
  // a set's quarters, as they fall across the whole fill (tileFinishOf)
  const field = { ...block, cols: nI, rows: nJ }
  const out = []
  for (let r = 0; r < nJ; r++) {
    for (let c = 0; c < nI; c++) {
      const fp = { i0: c * mi, j0: r * mj, ci: mi, cj: mj }
      if (!onGrid(fp, g) || maskBlocks(fp, g, blocked) || taken.some((t) => overlaps(t, fp))) continue
      const params = block.patternSet
        ? reconcileTile({ ...block, patternSet: null, pattern: tileFinishOf(field, r * nI + c).pattern })
        : block
      out.push({ type: 'tiles', params: structuredClone(params), ...cells, cell: [c * mi, r * mj], rot: 0, tileAt: [c, r, nI] })
    }
  }
  return out
}

/** The cells it would occupy. */
export const productCells = (brush, pitch) => {
  if (brush?.type === 'tiles') return tileCells(brush.params, pitch)
  if (brush?.type === 'clouds') return cloudCells(brush.params, pitch)
  if (brush?.type === 'fly') return flyCells(brush.params, pitch)
  if (brush?.type === 'pebble') return pebbleCells(brush.params, pitch)
  return baffleCells(brush.params, pitch)
}

/** A blank specification for a product — nothing decided but the type. */
/**
 * The product the app opens on.
 *
 * A constant because it is set in TWO places — the store's initial state and
 * hydrate(), which re-seeds the brush once the room list has been read — and
 * two literals are two chances to disagree. Whichever ran last would win, and
 * which one that is depends on whether the room manifest arrived.
 *
 * Clouds rather than baffles: it is the range with the printed artwork and the
 * five layout presets, so the app opens on something that can be seen rather
 * than on a blank baffle run.
 *
 * The brush still opens BLANK either way — the type, and nothing else decided.
 */
export const DEFAULT_PRODUCT = 'clouds'

/**
 * ISOLATE IS HIDDEN, NOT GONE: asked "have we hid isolate options from
 * everywhere?", and then to hide it. The editor's Isolate button and a
 * double-click on a baffle run or tile block were the ways in; with this
 * false neither offers it, and Edit zooms in on the set instead (see
 * `editZoom`). Hidden where it is offered, not in askFocus and openFocus:
 * the views, FocusChooser and FocusModal are untouched, and true brings every
 * one of them back.
 */
export const ISOLATE_OFFERED = false

export const emptyParamsFor = (type) => {
  if (type === 'tiles') return emptyTileParams()
  if (type === 'clouds') return emptyCloudParams()
  if (type === 'fly') return emptyFlyParams()
  if (type === 'pebble') return emptyPebbleParams()
  return emptyBrushParams()
}

// 4: Wood Classic split into Wood Classic (veneer alone) and Perforation —
// see migrateTileParams, which reads older files.
// 5: a tile block's grid has a colour; older blocks open in black.
export const SCHEMA_VERSION = 5

/** The cutaway floor opens in a light oak — a plain colour, no texture. */
export const DEFAULT_FLOOR_COLOUR = '#c9a97c'
/** And its walls in a plain light grey. */
export const DEFAULT_WALL_COLOUR = '#dfe2e6'

// ---------------------------------------------------------------------------
// groups
// ---------------------------------------------------------------------------
//
// A group is a NAME and a set of members, and the members carry the membership
// rather than the group carrying a list. `groupId` on the item makes "one item
// is in one group" true by construction — there is nowhere to write a second —
// and it makes deleting an item a non-event: the group is whatever still points
// at it. The record on the side holds the name, which is the only thing a set
// of ids cannot hold for itself.
//
// Flat, deliberately. Nesting doubles the cost of every operation below — move,
// rotate, duplicate, delete, edit — and buys a shape nobody has asked for.

let gseq = 0
const gid = () => `gp_${Date.now().toString(36)}_${(gseq++).toString(36)}`

/** The members of a group, in document order. */
export const membersOf = (items, id) => (id ? items.filter((i) => i.groupId === id) : [])

/**
 * The step a whole group can move on: the COARSEST of its members.
 *
 * A tile block lands on its 600 mm module and a baffle run on 100 mm. A group
 * holding both can only move by a delta that is legal for every member, and the
 * only such delta is a multiple of the coarsest step — move by 100 and the tile
 * comes off its module, which is the joint the module exists to keep.
 */
export function groupStep(members, g) {
  let si = 1
  let sj = 1
  for (const m of members) {
    const [a, b] = snapStepOf(m, g)
    si = Math.max(si, a)
    sj = Math.max(sj, b)
  }
  return [si, sj]
}

/**
 * What makes two items THE SAME PRODUCT, for the purpose of editing them at once.
 *
 * Not the same item — the same form to fill in. A group of eight Blade/Standard
 * runs can be given a colour in one go because they all take the same fields; a
 * Blade and a VMT cannot, because "shape" means different things to them and the
 * panel would be offering options one of them does not have.
 *
 * Deliberately coarse: it names the RANGE, not the specification. Two runs that
 * differ in length and colour still share a form, and the point of editing a
 * group is to make them agree.
 */
export function specKey(it) {
  const p = it?.params ?? {}
  // TILE BLOCKS OF ONE SIZE ARE ONE FORM, whatever their range or grid. They
  // were keyed by range and grid too, so a Wood Classics block and a Wood
  // Perforations one selected together were "not all the same product", with
  // nothing to edit — "this should not happen", with a picture of just that.
  // The group's form is the print series, the face and the grid (TileFields
  // `printOnly gridToo`): where the blocks differ it shows the first one's, and
  // choosing makes them agree, as a baffle group's colour does. The SIZE stays
  // in the key: a range is not made in every size (Arte is 600 x 600 only),
  // so a print series chosen for a 600 x 600 block could strip a 600 x 1200
  // one of its range.
  if (it?.type === 'tiles') return `tiles|${p.size}`
  if (it?.type === 'clouds') return `clouds|${p.shape}|${p.size}`
  // A PRESET IS ITS OWN FORM: its finish is fixed, so it and an ordinary
  // Pebble or Fly have no finish fields in common, and two presets share none
  // either. See lib/pebblePresets.js and lib/flyPresets.js.
  if (it?.type === 'fly') return `fly|${p.size}|${p.preset ?? ''}`
  if (it?.type === 'pebble') return `pebble|${p.model}|${p.preset ?? ''}`
  return `baffles|${p.btype}|${p.shape}|${p.model ?? ''}`
}

/**
 * Drop the groups that no longer hold two members, and FREE whoever is left.
 *
 * Both halves, together, always. Dropping the record on its own leaves the last
 * survivor pointing at a group that does not exist — a dangling id that makes
 * `selectedGroup()` answer null for an item that still claims to be in
 * something. Four places thin a group out (a member removed, an item deleted,
 * a zone resized, a member poached by another group) and all four have to do
 * the same two things, so they do them here.
 */
export function pruneGroups(items, groups) {
  const live = groups.filter((gr) => membersOf(items, gr.id).length >= 2)
  const ids = new Set(live.map((gr) => gr.id))
  const freed = items.some((i) => i.groupId && !ids.has(i.groupId))
  return {
    items: freed ? items.map((i) => (i.groupId && !ids.has(i.groupId) ? { ...i, groupId: null } : i)) : items,
    groups: live,
  }
}

// A HIDDEN FLY SIZE IS NOT A BRUSH: "hide the single fly option for now"
// (FLY_SIZES_HIDDEN, lib/fly.js). The Size choice no longer offers it, so
// neither may a brush taken from a saved ceiling — the size is dropped and
// asked again. A placed one keeps its size. Only where a brush is TAKEN from
// something (openDoc; a preset or a saved layout no longer gives one): the
// batch machinery underneath is left whole, for the day the option comes back.
function brushable(type, params) {
  return type === 'fly' && isHiddenFlySize(params?.size) ? reconcileFly({ ...params, size: null }) : params
}

/** A baffle set's fin overrides with every fin's own height taken out; a fin left with nothing goes. */
export function withoutFinDrops(overrides) {
  const out = {}
  for (const [k, ov] of Object.entries(overrides ?? {})) {
    const { drop, ...rest } = ov ?? {} // eslint-disable-line no-unused-vars
    if (Object.keys(rest).length) out[k] = rest
  }
  return out
}

/**
 * What a placement lays down, UNGROUPED — "when placing models, make them
 * ungrouped by default". The X × Y, a tile block's tiles and both Fill buttons
 * land as separate sets: each clicked, edited and moved on its own, and Group
 * in the selection bar makes them one when wanted. Selected once down, as
 * landAsGroup did. A layout preset still lands as one group (applyPreset).
 */
function landLoose(s, made, { select = true } = {}) {
  return {
    items: [...s.items, ...made],
    groups: s.groups,
    ...(select ? sel(made.map((m) => m.id)) : sel([])),
  }
}

/**
 * A LAYOUT PRESET LANDS AS ONE GROUP. First every placing did — "whenever we
 * are placing models as a group, they should be grouped on placing (they can
 * be ungrouped later on)" — and then "when placing models, make them
 * ungrouped by default", so the X × Y, a tile block and Fill go through
 * landLoose above, and only applyPreset comes here. Ungroup frees them
 * afterwards. Named `name` when given (a preset's label), else the next
 * "Group N". One alone is no group (pruneGroups frees it). The state to set:
 * the ceiling's items with these added, its groups, and these selected (pass
 * `select: false` not to). `s.items` and `s.groups` are what they land beside —
 * empty for a preset, which replaces the ceiling.
 */
function landAsGroup(s, made, { name = null, select = true, tiles = false } = {}) {
  const id = gid()
  const items = [...s.items, ...made.map((it) => ({ ...it, groupId: id }))]
  // numbered against the groups already standing, as groupSelected numbers
  const n = s.groups.filter((gr) => membersOf(items, gr.id).length >= 2).length
  return {
    ...pruneGroups(items, [...s.groups, { id, name: name || `Group ${n + 1}`, ...(tiles ? { tiles: true } : {}) }]),
    ...(select ? sel(made.map((m) => m.id)) : sel([])),
  }
}

/**
 * A TILE GROUP: the tiles of one X × Y block, laid together — "when putting
 * multiple tiles, put them as a group, and u cannot delete any individual
 * tile from it, but yes u can still edit the individual tiles". Marked
 * `tiles: true` on the group, which names it.
 *
 * THE RULE IS THE SET'S NOW, NOT THE GROUP'S: "we need to be able to ungroup
 * tiles, move them around, but not delete them, the whole set can be deleted
 * not individual". So every tile of one placing carries its SET (`tileSet`,
 * given in splitTileBlock), and that outlives the group: Ungroup frees the
 * tiles to be moved one by one, Take out and Group work on them as on
 * anything else, and whatever deletes one of them deletes the whole set —
 * as a batch of single flies goes (removeMany says so). Copies are sets of
 * their own (freshTileSets).
 */
export const isTileGroup = (groups, id) => !!id && (groups ?? []).some((gr) => gr.id === id && gr.tiles)
/** The tiles of one placing — see isTileGroup. */
export const tileSetOf = (items, id) => (id ? items.filter((i) => i.tileSet === id) : [])
/** Said when a delete took a whole set with it. */
export const tileSetSaid = (n) => `Tiles placed together are deleted together — removed the whole set of ${n}. Undo brings them back.`

/**
 * Copies are sets of their own: each tile set among `items` (fresh copies,
 * changed in place) is given one new id across all of them, so deleting the
 * copy does not take the original with it, nor the original the copy.
 */
function freshTileSets(items) {
  const remap = new Map()
  for (const m of items) {
    if (!m.tileSet) continue
    if (!remap.has(m.tileSet)) remap.set(m.tileSet, uid())
    m.tileSet = remap.get(m.tileSet)
  }
  return items
}
const tileGroupName = (p) => `Tiles ${p?.cols ?? 1} × ${p?.rows ?? 1}`

/** The smallest cell box holding every member. */
/**
 * Where a copy lands for a pointer at cell (i, j): how far to move the copied
 * sets, in cells — the copy centred on the pointer, moved in whole snap steps
 * so every set stays on its own lattice (as Duplicate moves them), and kept
 * on the ceiling where it fits. `clip` is the store's clipboard.
 */
export function pasteDelta(clip, i, j, g) {
  const [si, sj] = clip.step
  const near = (v, st) => Math.round(v / st) * st
  let dx = near(i - Math.floor(clip.ci / 2) - clip.corner[0], si)
  let dz = near(j - Math.floor(clip.cj / 2) - clip.corner[1], sj)
  const lo = (v, st) => Math.ceil(v / st) * st
  const hi = (v, st) => Math.floor(v / st) * st
  dx = Math.min(hi(g.cols - clip.ci - clip.corner[0], si), Math.max(lo(-clip.corner[0], si), dx))
  dz = Math.min(hi(g.rows - clip.cj - clip.corner[1], sj), Math.max(lo(-clip.corner[1], sj), dz))
  return [dx, dz]
}

/** The copies a paste at cell (i, j) would lay down, with fresh ids and groups. */
export function pastedItems(clip, i, j, g) {
  const [dx, dz] = pasteDelta(clip, i, j, g)
  const remap = new Map(clip.groups.map((gr) => [gr.from, gid()]))
  const items = clip.items.map((m) => ({
    ...structuredClone(m),
    id: uid(),
    cell: [m.cell[0] + dx, m.cell[1] + dz],
    groupId: remap.get(m.groupId) ?? null,
  }))
  freshTileSets(items)
  const groups = clip.groups.map((gr) => ({ id: remap.get(gr.from), name: gr.name }))
  return { items, groups, delta: [dx, dz] }
}

export function groupBounds(members, g) {
  if (!members.length) return null
  let i0 = Infinity; let j0 = Infinity; let i1 = -Infinity; let j1 = -Infinity
  for (const m of members) {
    const fp = footprint(m, g)
    i0 = Math.min(i0, fp.i0); j0 = Math.min(j0, fp.j0)
    i1 = Math.max(i1, fp.i0 + fp.ci); j1 = Math.max(j1, fp.j0 + fp.cj)
  }
  return { i0, j0, ci: i1 - i0, cj: j1 - j0 }
}

/**
 * Where a set lands turned one step about its own footprint centre — its new
 * `rot` and corner — so it turns in place rather than round a corner. The
 * step is the product's (rotStepFor). Read by rotate() for one set and by
 * rotateSelected() for each of several, so the two cannot turn a set
 * differently.
 */
function turnStep(it, g) {
  const before = footprint(it, g)
  const cx = before.i0 + before.ci / 2
  const cz = before.j0 + before.cj / 2
  const rot = ((it.rot ?? 0) + rotStepFor(it.type)) % 360
  const after = footprint({ ...it, rot }, g)
  return { rot, cell: [Math.round(cx - after.ci / 2), Math.round(cz - after.cj / 2)] }
}

let seq = 0
const uid = () => `it_${Date.now().toString(36)}_${(seq++).toString(36)}`

/**
 * A TILE BLOCK, LAID AS ITS TILES: "when we put tiles, they will be ungrouped
 * after putting immediately" — decided with the user, each tile its own piece,
 * to select, move or delete on its own. A block of cols x rows becomes that
 * many 1 x 1 tiles, each where the block drew it: a module apart, centred on
 * the block, turned with it (Euler Y by `rot`, as every set is drawn), so they
 * fill exactly the footprint the block was checked against (`fp`). Each keeps
 * the block's spec and its own edit (tileOverrides[index] → its 0), and a
 * printed SET's quarter becomes the tile's own pattern, so the set still meets
 * across its seams. placeAt lands them as one group ("they should be grouped on
 * placing"), which Ungroup frees. A file that is already a block, or a block of
 * one, is laid as it is.
 */
function splitTileBlock(block, fp, g) {
  const p = block.params
  const cols = p.cols ?? 1
  const rows = p.rows ?? 1
  if (!tileIsField(p) || cols * rows <= 1) return [block]
  const mod = p.moduleMm ?? p.tileMm ?? tileTypeOf(p.ttype).tileMm
  const mx = mod.x / 1000 / g.pitch
  const mz = mod.z / 1000 / g.pitch
  const cx = fp.i0 + fp.ci / 2
  const cz = fp.j0 + fp.cj / 2
  const t = ((block.rot ?? 0) * Math.PI) / 180
  const cos = Math.cos(t)
  const sin = Math.sin(t)
  const out = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const index = j * cols + i
      const ov = p.tileOverrides?.[index]
      const params = reconcileTile({
        ...structuredClone(p), cols: 1, rows: 1, quantity: null,
        tileOverrides: ov ? { 0: structuredClone(ov) } : {},
        ...(p.patternSet ? { patternSet: null, pattern: tileFinishOf(p, index).pattern } : {}),
      })
      // Its SET — the placing it came down with, deleted with it (isTileGroup)
      // — and its place in the block, which its grain is cut by (tileGrainKey).
      const one = {
        ...block, id: uid(), params, ...tileCells(params, g.pitch),
        tileSet: block.tileSet ?? block.id, tileAt: [i, j, cols],
      }
      const own = footprint({ ...one, cell: [0, 0] }, g)
      // the tile's centre in the block's frame, turned with it
      const ox = (i - (cols - 1) / 2) * mx
      const oz = (j - (rows - 1) / 2) * mz
      one.cell = [
        Math.round(cx + ox * cos + oz * sin - own.ci / 2),
        Math.round(cz - ox * sin + oz * cos - own.cj / 2),
      ]
      out.push(one)
    }
  }
  return out
}

// HOW MUCH HISTORY IS KEPT: at least UNDO_MIN steps, as it always was; past
// that, as many as fit in UNDO_BUDGET; never more than UNDO_MAX.
//
// It was 40 steps, flat. Asked whether it could be infinite, measured first:
// a step is the whole ceiling written out, 4–15 KB on the shipped layouts and
// about 70 KB on 300 sets, and nothing about it gets slower with depth — only
// the memory grows, and with nothing dropped it grows until a reload. Agreed
// with the user: a cap by MEMORY rather than by count. 50 MB is about 4,000
// steps of a 68-cloud ceiling and 700 of a 300-set one; a small ceiling gets
// many more, up to UNDO_MAX, which keeps the copy each step makes of the list
// itself trivial (0.014 ms at 10,000 entries, measured).
//
// Counted in characters of snapshot — measured at 0.8 to 1 byte each in the
// heap, so the budget is about what it says.
export const UNDO_MIN = 40
export const UNDO_BUDGET = 50 * 1024 * 1024
export const UNDO_MAX = 10000

/** The newest end of a history that fits the rules above. */
export function keptHistory(stack) {
  let size = 0
  let keep = 0
  for (let k = stack.length - 1; k >= 0; k--) {
    size += stack[k].length
    if (keep >= UNDO_MIN && (size > UNDO_BUDGET || keep >= UNDO_MAX)) break
    keep++
  }
  return keep === stack.length ? stack : stack.slice(stack.length - keep)
}

/** The document fields only — what a snapshot and an export both consist of. */
const documentOf = (s) => ({
  roomId: s.roomId,
  items: s.items,
  obstructions: s.obstructions,
  // In the snapshot, or an undo would bring items back stripped of the group
  // they belonged to — the membership rides on the items, but the NAME does
  // not, and half a group is worse than none.
  groups: s.groups,
  ceilingOverride: s.ceilingOverride,
})

/**
 * Whether redo() would do anything now — for the Redo button. The question
 * redo() itself asks: something undone, and the ceiling still as that undo
 * (or the last redo) left it.
 *
 * REMEMBERED against the document's own parts, which are replaced, never
 * mutated. A store change that is not the document — the pointer crossing the
 * ceiling moves hoverCell many times a second — costs six reference
 * comparisons, not a serialisation of the whole ceiling.
 */
/**
 * The room a document coming back from undo or redo stands in — the SAME
 * object when neither the room nor its zone has changed.
 *
 * A new room object is a new ceiling to everything that watches it, and the
 * camera, given a new ceiling, flies to its Home view (CameraRig in
 * three/Scene). Undo and redo built a new one every time, so each swung the
 * view back to that one angle: "when I click on undo or redo, the ceiling goes
 * back to a specific angle too" — measured, 8.1 m of camera travel on one
 * Undo. A zone that did change comes back as a new room, and the view is held
 * (`viewHeld`) as it is when the zone is changed by hand: "dont let the camera
 * move from wherever it is". Only another ROOM coming back frames the view.
 *
 * `_room` is only ever written together with `_roomKey`, so it is the room for
 * that key whatever else has happened since.
 */
function roomFor(s, doc) {
  const override = doc.ceilingOverride ?? null
  const key = roomKey(doc.roomId, override)
  if (s._room && key === s._roomKey) return { _room: s._room, _roomKey: key }
  const zoneOnly = !!s._room && doc.roomId === s.roomId
  return { _room: effectiveRoom(doc.roomId, override), _roomKey: key, ...(zoneOnly ? { viewHeld: true } : {}) }
}

let redoSeen = null
export function canRedo(s) {
  if (!s.redoStack.length || s.redoFrom == null) return false
  const r = redoSeen
  if (r && r.from === s.redoFrom && r.items === s.items && r.obstructions === s.obstructions
    && r.groups === s.groups && r.ceilingOverride === s.ceilingOverride && r.roomId === s.roomId) return r.ok
  const ok = JSON.stringify(documentOf(s)) === s.redoFrom
  redoSeen = {
    from: s.redoFrom, items: s.items, obstructions: s.obstructions,
    groups: s.groups, ceilingOverride: s.ceilingOverride, roomId: s.roomId, ok,
  }
  return ok
}

/**
 * The ceiling a session opens on, in metres.
 *
 * A zone rather than whatever the first room happens to measure: this is a
 * ceiling configurator, and opening on a named room's dimensions made the room
 * look like the subject. The HEIGHT still comes from the room, because that is
 * the one dimension a room really does decide.
 */
export const DEFAULT_ZONE = { w: 7.5, l: 7 }

/** Bounds a configurable ceiling zone may take, in metres. */
export const CEILING_LIMITS = {
  w: { min: 3, max: 30, step: 0.3 },
  l: { min: 3, max: 30, step: 0.3 },
  h: { min: 2.4, max: 8, step: 0.1 },
}

const clampZone = (z) => ({
  w: Math.min(CEILING_LIMITS.w.max, Math.max(CEILING_LIMITS.w.min, z.w)),
  l: Math.min(CEILING_LIMITS.l.max, Math.max(CEILING_LIMITS.l.min, z.l)),
  h: Math.min(CEILING_LIMITS.h.max, Math.max(CEILING_LIMITS.h.min, z.h)),
})

/**
 * The step a ceiling EDGE moves in, in metres: 100 mm (MASK_M, the mask's own
 * square), except a NEAR edge (x- or z-) while tiles are up — then whole tiles.
 *
 * "we dont want this to happen": a near edge moves every set with it (cells
 * count from the near corner, see resizeCeilingEdge), and moved by part of a
 * tile it took the tiles off the lattice a dragged tile snaps to, counted from
 * the corner. A piece dragged after that was pulled sideways into its
 * neighbours and put back — the Ornate rug's trouble again (lib/presets.js,
 * tileDesign). In whole tiles the tiles stay on it. The step every tile's own
 * lands on (snapStepOf), and the mask's, all at once: their least common
 * multiple, 600 mm for every size offered. The far edges move nothing and keep
 * their 100 mm.
 */
export function edgeStepOf(edge, items, g) {
  if (edge?.[1] !== '-') return MASK_M
  const mm = items.filter((it) => it.type === 'tiles').map((it) => Math.round(snapStepOf(it, g)[0] * g.pitch * 1000))
  if (!mm.length) return MASK_M
  const gcd = (a, b) => (b ? gcd(b, a % b) : a)
  return mm.reduce((a, b) => (a * b) / gcd(a, b), Math.round(MASK_M * 1000)) / 1000
}

/** The zone a room defines on its own, as width/length/height. */
export function roomZone(room) {
  if (!room) return null
  const c = room.ceiling
  return { w: +(c.maxX - c.minX).toFixed(3), l: +(c.maxZ - c.minZ).toFixed(3), h: c.y }
}

const roomKey = (roomId, override) =>
  `${roomId}|${override ? `${override.w},${override.l},${override.h}` : ''}`

/**
 * The room with its ceiling zone overridden, centred on the origin.
 *
 * The zone is always centred: the grid, the camera presets and every saved cell
 * coordinate assume it, so an off-centre zone would silently shift what a cell
 * means.
 */
function effectiveRoom(roomId, override) {
  const base = getRoom(roomId)
  if (!base || !override) return base
  const z = clampZone(override)
  return {
    ...base,
    ceiling: { ...base.ceiling, y: z.h, minX: -z.w / 2, maxX: z.w / 2, minZ: -z.l / 2, maxZ: z.l / 2 },
    zoneCustom: true,
  }
}

/**
 * One selection, written in one place.
 *
 * `selectedIds` is the truth and `selectedId` is its ANCHOR — the last thing
 * clicked. Both are real state because both are read reactively, and keeping
 * them in step by hand across the twenty places that clear a selection is how
 * they would drift; every one of those calls this instead.
 *
 * The anchor is what makes this additive rather than a rewrite: every panel,
 * outline and action that already reads `selectedId` keeps working untouched,
 * and only the things that care about more than one look at `selectedIds`.
 */
// How long a set stays hovered after the pointer leaves it — long enough to
// cross onto its edit chip, short enough not to read as lag.
export const HOVER_GRACE_MS = 220
let hoverTimer = null

const sel = (ids = []) => ({
  selectedIds: ids,
  selectedId: ids.length ? ids[ids.length - 1] : null,
  selectedFin: null,
  // A press that kept a multi-selection, to be narrowed if it ends as a click
  // (see select's `press` and endDrag). Any new selection forgets it.
  pressHeld: false,
  // The turn handles on one pebble or wing go with any change of selection:
  // a click elsewhere is the end of turning it, as in Fusion.
  turnPick: null,
})

export const useStore = create((set, get) => ({
  // ---- document -----------------------------------------------------------
  roomId: null,
  items: [],
  obstructions: [], // ["i,j", ...] mask squares blocked by lights / HVAC / sprinklers
  // [{ id, name }]. The MEMBERSHIP is on the items; this holds what a group is
  // called, which is the part a set of ids cannot hold for itself.
  groups: [],
  // The ceiling zone, when it differs from the room's own. Part of the
  // document: it decides the grid, so it decides what every cell coordinate
  // means (BRIEF §6 — the ceiling is a parametric zone, not just a mesh).
  ceilingOverride: null, // { w, l, h } in metres, or null to use the room's

  // Derived: the room with the override applied. Held in state rather than
  // computed per call because `useStore((s) => s.room())` compares by identity —
  // returning a fresh object each time would re-render on every store read.
  // `_roomKey` is what makes the cache safe: anything that writes roomId or the
  // override without going through an action leaves the key mismatched, and
  // room() recomputes instead of quietly serving a stale ceiling.
  _room: null,
  _roomKey: null,

  // ---- editor state (never serialised) ------------------------------------
  tool: 'place', // 'place' | 'select' | 'obstruct' | 'paint' | 'paste'
  // WHAT CTRL/CMD+C TOOK — see copySelected. Not part of the document.
  clipboard: null,
  // Where the preset carousel along the bottom of the canvas stands, in
  // pixels — how tall, and how far in from the canvas's left edge it starts —
  // or null when it is not drawn, so the bill of materials' lines can sit
  // beside it, or above it, rather than under it. Set by the carousel itself;
  // see PresetCarousel and linesPlace in lib/bom.js.
  presetStrip: null,
  // ---- paint (see lib/paint) ---------------------------------------------
  // The paint in hand, or null. Kept when the tool is put down, so picking the
  // tool up again carries on with it.
  paint: null,
  // How the paint is chosen: 'pick' takes it off the next set clicked,
  // 'custom' from the Paint panel's own picker.
  paintMode: 'pick',
  // What the last paint click did — { text, ok, n, at } — for the bar over
  // the canvas. `n` counts, so the same refusal twice still shows twice; `at`
  // is when, so the bar can let it go a few seconds later.
  paintNote: null,
  // Inside Isolate, clicks on a fin or a tile paint it rather than select it.
  focusPaint: false,
  // ---- the product screen (see ui/ProductLanding) --------------------------
  // Five cards, one per product, over the configurator: null when it is not
  // up, 'arrive' for somebody arriving on an empty ceiling (main.jsx), 'logo'
  // when the logo opened it again, 'drafts' for the drafts screen, which is
  // the same screen with your drafts for cards (ui/DraftsScreen).
  // It was 'signin', right after signing in, while signing in was the way in;
  // now nobody has to, so arriving is.
  // Editor state — it is never saved, so a reload goes straight back to the
  // configurator, as the user decided.
  landing: null,
  // Where the drafts screen goes back to: the product screen it was opened
  // from ('arrive' or 'logo'), or null for the ceiling.
  draftsBack: null,
  // ---- signing in (see ui/SignIn) -------------------------------------------
  // The sign-in box, or null: { why, then } — why it was asked for ('save'
  // from Save draft, 'menu' from the bar's Sign in), and what to do once
  // signed in (Save draft's form, opened as if pressed again). Editor state,
  // never saved.
  signIn: null,
  // A message for the top bar from somewhere that is not the bar — a draft
  // saved from the account menu, or one opened from the drafts screen. `n`
  // counts, so the same line twice still shows twice.
  barNote: null,
  // Every selected item. The ANCHOR is selectedId — see sel().
  selectedIds: [],
  selectedId: null,
  selectedFin: null, // { id, index } — a single fin inside the selected set
  // The set open in the focus editor, or null. Editor state like the selection:
  // it decides what is on screen, never what is ordered, so it is not part of
  // the document and is not serialised.
  focusId: null,
  // The set the focus CHOOSER is asking about — the whole run, or one unit.
  // Held apart from focusId so the question can be cancelled without ever
  // having opened anything.
  focusAsk: null,
  // Inside focus, showing ONE fin of a run rather than the whole thing.
  focusSolo: false,
  /**
   * The set under the pointer — its outline and its edit chip — or null.
   *
   * In the store rather than in each set so there is only ever one, and so the
   * chip can keep it: the chip is a DOM element over the canvas, and moving onto
   * it is leaving the model, so a hover dropped on the spot would take the chip
   * away from the pointer reaching for it. See hover() and unhover().
   */
  hoverId: null,
  // The pointer is on the chip itself: nothing the canvas says ends the hover.
  hoverHeld: false,
  /**
   * The BOM line lit from the tiles over the canvas — a schedule row's key —
   * or null. Not the selection: lighting a line outlines exactly the tiles,
   * fins and sets it counts, and changes nothing about what is selected. Not
   * part of the document, and not undone.
   */
  bomHighlight: null,
  /**
   * The pebble chosen in the editor's plan of a Pebble — { id, index } — so
   * the scene lights that pebble on the ceiling. Like bomHighlight: a view of
   * the document, not part of it. Cleared with the editor.
   */
  pebblePick: null,
  setPebblePick: (pebblePick) => set({ pebblePick }),
  /**
   * The pebble or wing with the TURN HANDLES on it, on the ceiling —
   * { id, index } or null. Fusion's Move/Copy, for one piece: a round handle
   * on an arc for each of its three angles (three/TurnHandles.jsx), and the
   * same angles as boxes under the selection bar. Double-click a piece to put
   * them up; its set is selected with it. Like pebblePick, a view of the
   * document, not part of it: any change of selection takes it down (sel),
   * and so do the editor and Escape.
   */
  turnPick: null,
  /**
   * The piece being turned with a handle is TOUCHING something — { id, index }
   * or null, set by TurnHandles on each move of the drag. The set glows the
   * piece red by it. Let go while it is, and the drag is undone.
   */
  turnClash: null,
  setTurnPick(pick) {
    const s = get()
    if (!pick) return set({ turnPick: null })
    const item = s.items.find((i) => i.id === pick.id)
    if (!item || (item.type !== 'pebble' && item.type !== 'fly') || !Number.isInteger(pick.index)) return false
    set({ ...sel([pick.id]), turnPick: { id: pick.id, index: pick.index }, editId: null, editAnchor: null, pebblePick: null, tool: 'select' })
    return true
  },
  /**
   * A request to bring the camera in on some sets — the editor's Zoom into
   * view. `n` counts the requests, so asking again moves the camera again,
   * as the cube's faces do. The camera rig in three/Scene acts on it; not
   * part of the document.
   */
  viewFrame: null,
  frameSets: (ids) => set((s) => ({ viewFrame: { ids: [...ids], n: (s.viewFrame?.n ?? 0) + 1 } })),
  /**
   * The set open in the editor modal, or null — and where it was opened from,
   * in client pixels, so the modal can stand beside the set rather than on it.
   * Editor state: it decides what is on screen, never what is ordered.
   */
  editId: null,
  editAnchor: null,
  // A zoom asked for with the opening, not yet made — see openEditor.
  editZoom: false,
  hoverCell: null,
  /**
   * The id being dragged, while the position the cursor is asking for is
   * REFUSED — or null.
   *
   * Editor state, never serialised. It exists because a drag moves the item
   * live rather than previewing it: update() turns down anything that would
   * overlap another set or the mask, so the item simply stops following the
   * cursor and nothing on screen says why. This is what lets the halo say it.
   *
   * Cleared by endDrag() on pointer-up, so a refusal does not outlive the drag
   * that caused it.
   */
  dragBlocked: null,

  /**
   * Where the sets being dragged started, so a release over a spot they cannot
   * take can put them back.
   *
   * Editor state, never serialised. Null when nothing is being dragged.
   */
  dragFrom: null,

  // Space held = pan on left-drag. Transient input state, never serialised, but
  // it lives here rather than in App because the ceiling plane and every placed
  // set have to see it too — a space-drag must not place or move anything.
  spacePan: false,
  // THE PAN BUTTON, under Paint on the right: pan mode locked on until
  // pressed again or Esc — "pan tool add to the side as well, so either u can
  // pan by holding right click, holding space, or toggling with the button".
  // `spacePan` is what everything reads: Space held OR this (setPanLock).
  panLock: false,
  spaceHeld: false,
  /**
   * Whether a drag on bare ceiling draws a selection box or turns the camera.
   *
   * OFF by default, because the camera had that gesture first. Adding the
   * marquee took it away without asking: with Select in hand, every drag became
   * a rubber band and the view could no longer be orbited at all. A drag is a
   * scarce thing and the camera is what most drags are for.
   *
   * Editor state — it changes how the pointer behaves, never what is ordered.
   */
  marquee: false,
  showGrid: true,
  // Measure: the dotted box round what is selected, with its length and
  // breadth (three/MeasureBox). It was the gaps from the selected set to its
  // neighbours, until "we are gonna remove the current measure functionality".
  // On, it follows the selection; with nothing selected there is nothing to
  // draw. Preview suppresses it whatever this says.
  //
  // A view flag like the rest of this block: not in the document, not in a
  // share link, not in the session. What is ordered does not change.
  // OFF to start, since "make the measurement off by default"; Measure turns it on
  showMeasures: false,
  // Preview: placed sets stop taking clicks, so a drag on one orbits the camera
  // instead of dragging the baffle. Nothing else changes — the panels, the
  // grid, the tools and the presets all keep working. It is a lock on picking,
  // not a mode.
  preview: false,
  // Single flies being placed, in a batch, and the question when leaving part-
  // way — see "single flies, in batches" below. flyNote: a passing word.
  flyBatch: null,
  batchLeave: null,
  flyNote: null,
  // Which single fly the next click places — see setFlyNext.
  flyNext: 'normal',
  // An edge drag resized the ceiling and moved the camera to suit: the camera
  // rig leaves the view alone this once rather than re-framing — see
  // resizeCeilingEdge.
  viewHeld: false,
  // Opens on the grid alone: the ceiling is the subject, and a furnished room
  // around it is context you switch ON rather than scenery to switch off. It is
  // also what makes the background worth setting.
  showRoom: false,
  // The cutaway room — a floor and the walls that face you — around the
  // ceiling zone. A view setting, not part of the document. See CutawayRoom.
  showWalls: false,
  // The product view held out, whatever its resting and folding say — while
  // the walkthrough is on its step (lib/walkthroughStage). Out of use it
  // tucks itself into the sidebar, and the tour, whose card the pointer is
  // on, would then find nothing there and pass the step over. A view flag.
  previewHold: false,
  // The person on the floor for scale (three/ScaleFigure), on or off — "add a
  // button for human to be on and off": the person icon under Pan. On to start,
  // as it always was. A view setting, not part of the document.
  showPerson: true,
  // Orthographic projection instead of perspective — the Ortho button under
  // Home. A view setting, not part of the document.
  ortho: false,
  // The outline round the cutaway's floor and standing walls. On: the plain
  // walls read better edged. Its Outline button went with the Walls pencil.
  roomOutline: true,
  // The cutaway floor's and walls' colours: the defaults, always. They were
  // picked from TEMPORARY pickers behind the Walls button's pencil and kept
  // per viewer; the pencil went with "remove wall EDITING functionality (keep
  // walls button)", and a colour kept from it is no longer read. Not part of
  // the document.
  floorColour: DEFAULT_FLOOR_COLOUR,
  wallColour: DEFAULT_WALL_COLOUR,
  // ONE OF THE THREE THE PICKER OFFERS. It was a warm beige, chosen because it
  // reads well against the felt colours — but the picker now offers white, grey
  // and dark grey, and a session that opens on a fourth colour shows a picker
  // with nothing selected, which reads as broken. The beige is still one click
  // away through the custom colour beside them.
  background: '#f4f6f8',
  undoStack: [],
  // What undo took away, newest last, and the ceiling as the last undo or redo
  // left it — see redo.
  redoStack: [],
  redoFrom: null,

  /**
   * What the next placed item inherits.
   *
   * Opens BLANK — the type, and nothing else decided. Placing a baffle should
   * mean placing the one that was specified, not the one this file happened to
   * default to.
   */
  brush: { type: DEFAULT_PRODUCT, params: emptyParamsFor(DEFAULT_PRODUCT) },
  // Counts Reset settings (and its Undo), so the sidebar's one-question-at-a-
  // time form starts again from the top — see resetBrush.
  brushResets: 0,
  // THE LAST TILING of the ceiling (tileCeiling): the form it was laid from
  // and how many went down — so the form can say when it has changed since,
  // which, filled once, the ceiling does not follow. Null until one.
  tileFill: null,

  /**
   * Which theme is on. Not persisted, and that is on purpose while the light
   * one is being judged: a reload gives you the house theme back rather than
   * whatever was last toggled, so what somebody sees on a fresh load is what
   * ships. See lib/theme.js.
   */
  theme: THEMES[0],

  setTheme(theme) {
    // applyTheme returns what it actually applied, so an unknown name lands on
    // the default in BOTH the document and the store rather than only one.
    set({ theme: applyTheme(theme) })
  },

  toggleTheme() {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark')
  },

  // ---- derived ------------------------------------------------------------
  room: () => {
    const st = get()
    const k = roomKey(st.roomId, st.ceilingOverride)
    if (st._room && st._roomKey === k) return st._room
    return effectiveRoom(st.roomId, st.ceilingOverride)
  },
  grid: () => gridOf(get().room()),
  selected: () => get().items.find((i) => i.id === get().selectedId) ?? null,
  /** Everything selected, in document order rather than the order clicked. */
  selectedItems: () => {
    const ids = new Set(get().selectedIds)
    return get().items.filter((i) => ids.has(i.id))
  },

  // ---- lifecycle ----------------------------------------------------------
  /**
   * Adopt the room list once it has been read.
   *
   * ROOMS is empty at module-eval time, so the store starts blank rather than
   * capturing nulls it would then have to re-initialise underneath itself.
   *
   * It opens on DEFAULT_ZONE rather than on the room's own ceiling, keeping
   * only the room's height — see DEFAULT_ZONE.
   */
  /**
   * THE WALKTHROUGH'S OWN CEILING: "create a false ceiling and use it for
   * walkthrough and whenever we are out of walkthrough that ceiling also is
   * gone". The zone a fresh session opens on — DEFAULT_ZONE, at the room's
   * own height, as hydrate() makes it — with nothing marked on it. Set
   * straight: no undo step, no sets to keep (the tour clears them first), and
   * the camera framing it. lib/walkthroughStage sets the user's own zone aside
   * before and puts it back after.
   */
  showTourCeiling() {
    const roomId = get().roomId
    const zone = clampZone({ ...DEFAULT_ZONE, h: roomZone(getRoom(roomId))?.h ?? CEILING_LIMITS.h.min })
    set({ ceilingOverride: zone, _room: effectiveRoom(roomId, zone), _roomKey: roomKey(roomId, zone), obstructions: [], viewHeld: false })
    return zone
  },

  hydrate() {
    const room = ROOMS[0]
    if (!room) return false
    const zone = clampZone({ ...DEFAULT_ZONE, h: roomZone(room).h })
    set({
      roomId: room.id,
      _room: effectiveRoom(room.id, zone),
      _roomKey: roomKey(room.id, zone),
      ceilingOverride: zone,
      brush: { type: DEFAULT_PRODUCT, params: emptyParamsFor(DEFAULT_PRODUCT) },
      items: [], obstructions: [], groups: [], ...sel([]), undoStack: [], redoStack: [], redoFrom: null,
    })
    return true
  },

  // ---- editor actions -----------------------------------------------------
  setPresetStrip: (presetStrip) => set({ presetStrip }),
  setTool(tool) {
    // The paint tool is not offered ("remove paint functionality"): nothing
    // takes it up, whoever asks — see PAINT_OFFERED.
    if (tool === 'paint' && !PAINT_OFFERED) return
    // Leaving Place with single flies part-placed asks first — see flyBatch.
    if (tool !== 'place' && get()._batchGuard(() => get().setTool(tool))) return
    // a tool taken up puts the Pan button down: its clicks are the tool's
    if (tool !== 'select' && get().panLock) get().setPanLock(false)
    set(tool === 'select'
      ? { tool, paintNote: null }
      : { tool, ...sel([]), paintNote: null })
  },

  // ---- single flies, in batches -------------------------------------------
  //
  // "The user will choose the single fly in the multiples of 6 and then he
  // will place the fly one by one. if they doesnt place them in the number
  // they have decided, nothing would be applied." Then: "minimum 6 and then it
  // can increase by 2. so 6 8 10 12 ... are allowed". See lib/fly.js.
  //
  // `flyBatch` is the batch being placed: { id, total, depth } — depth being
  // how deep the undo history was before its first fly, so that once the last
  // is down the whole batch is ONE undo step, and leaving early can take every
  // step of it back. How many are down is counted off the items (batchId), so
  // an undo mid-batch — which takes the last fly away — keeps the count true.
  //
  // `batchLeave`: leaving part-placed was asked for; the dialog (ui/
  // SingleFlyBatch) says "You've placed 4 of 6…" and either keeps placing or
  // removes them and carries on with what was asked (`next`).

  /** How many of the batch being placed are down. */
  batchPlaced() {
    const b = get().flyBatch
    return b ? get().items.filter((it) => it.batchId === b.id).length : 0
  },

  /**
   * Called by anything that would leave a part-placed batch. True when it has
   * asked instead — the caller then does nothing; `next` is what it was about
   * to do, run once the user agrees to leave.
   */
  _batchGuard(next) {
    const b = get().flyBatch
    if (!b) return false
    const placed = get().batchPlaced()
    if (!placed) { set({ flyBatch: null }); return false }
    set({ batchLeave: { placed, total: b.total, next } })
    return true
  },

  /** The dialog's answer: keep placing (false), or remove them and go on (true). */
  answerBatchLeave(leave) {
    const ask = get().batchLeave
    if (!ask) return
    if (!leave) { set({ batchLeave: null }); return }
    const b = get().flyBatch
    set((s) => ({
      items: s.items.filter((it) => it.batchId !== b?.id),
      // Every step the batch took, gone: as though it had not been started.
      undoStack: b ? s.undoStack.slice(0, b.depth) : s.undoStack,
      flyBatch: null,
      flyNext: 'normal',
      batchLeave: null,
      ...sel([]),
    }))
    ask.next?.()
  },

  /** A passing word about single flies — removed by the batch, not duplicated. Read by ui/SingleFlyBatch. */
  sayFly(text) { set({ flyNote: { text, at: Date.now() } }) },

  /**
   * Which single fly the next click places: 'normal' or 'mirrored'. Refused
   * once that kind's half of the batch is down — the batch is always half and
   * half. Returns whether it took.
   */
  setFlyNext(kind) {
    if (kind !== 'normal' && kind !== 'mirrored') return false
    const b = get().flyBatch
    if (b) {
      const mine = get().items.filter((it) => it.batchId === b.id)
      const m = mine.filter((it) => it.params.mirrored).length
      const down = kind === 'mirrored' ? m : mine.length - m
      if (down >= singleFlyHalf(b.total)) return false
    }
    set({ flyNext: kind })
    return true
  },
  setHoverCell: (hoverCell) => set({ hoverCell }),
  /**
   * Select one thing, or add it to what is already selected.
   *
   * `additive` is the shift-click: it TOGGLES, because the way you take
   * something out of a selection is to shift-click it again, and a shift-click
   * that only ever added would leave no way back but starting over.
   */
  select: (id, { additive = false, only = false, press = false } = {}) => set((s) => {
    if (id == null) return { ...sel([]), tool: s.tool }
    // Clicking one member picks up the WHOLE group. That is what grouping
    // means: if a click could select one member on its own, every verb below
    // would need a second answer for "the group, or just this one".
    //
    // `only` is the way back in — alt-click. It reaches PAST the group to the
    // one item under the pointer, which is what you need to take a single tile
    // out of a group without taking the group apart.
    //
    // The one CLICKED goes last, so it is the anchor (`selectedId`, see sel):
    // what Measure measures from, among the rest. In the group's own order the
    // anchor was whichever member happened to be last, and "the distance shown
    // is still from the first one" whichever was clicked.
    const it = s.items.find((x) => x.id === id)
    const members = !only && it?.groupId ? membersOf(s.items, it.groupId).map((m) => m.id) : []
    const family = members.length ? [...members.filter((m) => m !== id), id] : [id]
    // THE EDITOR IS OPEN and the view behind it is live (EditModal): a plain
    // click on another set edits that one instead, where the dialog stands.
    // On the set already being edited, or one of a group being edited, it
    // stays as it is — that press is the start of a move.
    if (!additive && s.editId != null && !family.includes(s.editId)) {
      return { ...sel(family), tool: 'select', editId: id, pebblePick: null, hoverId: null, hoverHeld: false }
    }
    // MANY SELECTED, AND THIS ONE AMONG THEM: a PRESS on a set (`press`, from
    // the sets' pointer-down) keeps them all, so the drag that follows moves
    // them together — "if multiple are selected, they will move together".
    // This one becomes the anchor. A press that ends as a click, not a drag,
    // narrows to this one (and its group) when it is let go — see endDrag —
    // so a click picks one out of many, as it always has.
    if (press && !additive && !only && s.selectedIds.includes(id) && s.selectedIds.some((x) => !family.includes(x))) {
      return { ...sel([...s.selectedIds.filter((x) => x !== id), id]), pressHeld: true, tool: 'select' }
    }
    // INTO A GROUP, ONE AT A TIME — "make users be able to edit individual
    // clouds in presets too (or move them too)". A preset lands as one group,
    // and a click takes the whole group; Alt-click, the only way to one of
    // them, nobody would find. So, as a group works in a drawing program:
    //   - the WHOLE GROUP SELECTED, a press on one of it keeps the group (a
    //     drag still moves it all); let go without moving and it is that one
    //     alone (pressHeld 'one', see endDrag) — to edit, or to drag on its own;
    //   - ONE OF A GROUP SELECTED on its own, a press on another of the same
    //     group takes that one alone too, so going from cloud to cloud does
    //     not keep jumping back out to the whole group.
    // A click anywhere else, or on another group, starts again from the group.
    if (press && !additive && !only && members.length) {
      const picked = new Set(s.selectedIds)
      const whole = picked.size === members.length && members.every((m) => picked.has(m))
      if (whole) return { ...sel(family), pressHeld: 'one', tool: 'select' }
      const inside = picked.size > 0 && [...picked].every((x) => members.includes(x))
      if (inside) return { ...sel([id]), tool: 'select' }
    }
    if (!additive) return { ...sel(family), tool: 'select' }
    // Toggling works on the family too, so shift-clicking a grouped item takes
    // the group out rather than leaving the rest of it behind.
    const had = s.selectedIds.includes(id)
    const ids = had
      ? s.selectedIds.filter((x) => !family.includes(x))
      : [...s.selectedIds.filter((x) => !family.includes(x)), ...family]
    return { ...sel(ids), tool: 'select' }
  }),

  /** Select a whole list at once — what the marquee hands back. */
  selectMany: (ids) => set((s) => {
    const live = new Set(s.items.map((i) => i.id))
    const keep = new Set([...ids].filter((id) => live.has(id)))
    // Catching one member of a group catches the group. A marquee that clipped
    // the corner of a zone and took two of its eight would make the next drag
    // tear the zone in half.
    for (const it of s.items) {
      if (it.groupId && keep.has(it.id)) {
        for (const m of membersOf(s.items, it.groupId)) keep.add(m.id)
      }
    }
    const out = s.items.filter((i) => keep.has(i.id)).map((i) => i.id)
    return { ...sel(out), tool: out.length ? 'select' : s.tool }
  }),
  // Fin actions come in two forms. The bare one acts on the selection, which is
  // what the right panel wants; the `...Of` one names the set explicitly, which
  // is what the focus editor wants — it keeps working on its subject even after
  // an undo has cleared the selection out from under it.
  selectFinOf: (id, index) => set(
    id != null && index != null
      ? { selectedFin: { id, index } }
      // Clearing the fin clears solo with it: solo IS one fin being shown, so a
      // solo view with no fin selected is a view of nothing.
      : { selectedFin: null, focusSolo: false }
  ),
  selectFin: (index) => get().selectFinOf(get().selectedId, index),

  /**
   * Open the focus editor on a set: one product alone in its own view.
   *
   * It selects the set as well. The focus editor names its subject explicitly
   * everywhere it writes, but the fin markers and the panels behind it read the
   * selection, and a focused set that is not the selected one reads as a bug.
   */
  openFocus: (id, { solo = false } = {}) => {
    const target = id ?? get().selectedId
    if (!target || !get().items.some((i) => i.id === target)) return false
    // Focusing narrows the selection to its subject: the focus view shows one
    // thing, and leaving four others selected behind it would leave the panels
    // editing what is not on screen. sel() first, so the fin below overrides
    // the null it sets.
    set({
      ...sel([target]),
      focusId: target,
      focusAsk: null,
      focusSolo: solo,
      selectedFin: solo ? { id: target, index: 0 } : null,
      tool: 'select',
    })
    return true
  },
  closeFocus: () => set({ focusId: null, focusSolo: false, focusPaint: false }),

  /** Put the product screen up — on arriving, or from the logo. */
  openLanding: (why = 'logo') => set({ landing: why }),
  /** Ask for an account — see ui/SignIn. `then` runs once signed in. */
  askSignIn: (why = 'menu', then = null) => set({ signIn: { why, then } }),
  closeSignIn: () => set({ signIn: null }),
  /**
   * The drafts screen: the product screen's, with your drafts for cards — see
   * ui/DraftsScreen and lib/drafts. Unlike the products it can be left without
   * picking anything, which closeLanding is for.
   */
  // Opened from the product screen — its account menu — it goes back THERE,
  // not to the ceiling: that screen has no skip, and a way round it through
  // the drafts would be one. Opened again while up, it stays where it was.
  openDrafts: () => set((s) => (s.landing === 'drafts' ? {} : { landing: 'drafts', draftsBack: s.landing ?? null })),
  closeDrafts: () => set((s) => ({ landing: s.draftsBack ?? null, draftsBack: null })),
  closeLanding: () => set({ landing: null, draftsBack: null }),
  /**
   * A draft opened: the whole ceiling it saved, put back — room, zone,
   * obstructions, every set — with the brush and the background it was saved
   * with, as a restored session has them. One undo step (fromJSON's), so
   * Ctrl+Z is the ceiling that was there before.
   *
   * Whatever was open over the old ceiling is closed: an editor or a focus
   * view on a set that is no longer there is a panel about nothing.
   */
  openDraft({ doc, brush = null, background = null }) {
    const result = get().openDoc(doc, { brush })
    if (background) get().setBackground(background)
    get().closeFocus()
    get().closeEditor()
    set({ focusAsk: null, landing: null, draftsBack: null })
    return result
  },
  /**
   * WHY A TURN DID NOT HAPPEN, said rather than left as a button that does
   * nothing: "some presets are not rotating, i checked in clouds". A turn is
   * refused when the set, turned, would overlap a neighbour, cross another
   * cloud's wire, or leave the ceiling — the editor's Rotate and the R key
   * say so (the selection bar's own Rotate already did).
   */
  turnRefusedText: (n = 1) => (n > 1
    ? 'No room to turn them — one would hit a neighbour, the wall, or another cloud\'s wire'
    : 'No room to turn it here — it would hit a neighbour, the wall, or another cloud\'s wire'),
  /** A line for the bar's message slot from outside the bar — see barNote. */
  sayInBar: (text) => set((s) => ({ barNote: { text, n: (s.barNote?.n ?? 0) + 1 } })),
  /**
   * A card on the product screen was picked: that product, and the
   * configurator. Through setProduct, so it is exactly the Product list's
   * choice — the ceiling is left as it is.
   */
  chooseProduct(type) {
    if (!PRODUCT_TYPES[type] || PRODUCT_TYPES[type].comingSoon) return false
    get().setProduct(type)
    set({ landing: null })
    return true
  },

  // ---- paint ----------------------------------------------------------------
  /**
   * How the paint is chosen. Switching drops the paint in hand: a picked paint
   * is not a custom one being edited, and a custom one half-chosen is not a
   * paint to pick over.
   */
  setPaintMode: (paintMode) => set({ paintMode, paint: null, paintNote: null }),
  /** A paint from the Custom picker, or null while it is still incomplete. */
  setPaint: (paint) => set({ paint }),
  /** Put the paint down and pick again off the next set clicked. */
  pickAgain: () => set({ paint: null, paintMode: 'pick', paintNote: null }),
  /** Say something in the paint bar's note line, as a click with the paint does. */
  sayPaint: (text, ok) => set((st) => ({ paintNote: { text, ok, n: (st.paintNote?.n ?? 0) + 1, at: Date.now() } })),
  setFocusPaint: (focusPaint) => set({ focusPaint: focusPaint && PAINT_OFFERED, paintNote: null }),

  /**
   * Whether the paint in hand would go on this set — for the cursor, before
   * the click. 'pick' when the click would pick rather than paint.
   */
  paintVerdict(id, part = null, { onCeiling = false } = {}) {
    const s = get()
    const item = s.items.find((i) => i.id === id)
    if (!item) return null
    if (!s.paint) return s.paintMode === 'pick' || (part != null && !onCeiling) ? 'pick' : 'none'
    return paintFor(s.paint, item, reconcileFor, part).ok ? 'ok' : 'no'
  },

  /**
   * A click with the paint tool: on a set on the ceiling, or — `part` — on one
   * fin or tile in Isolate, or one pebble ON THE CEILING (`onCeiling`: a left
   * click on a Pebble paints the pebble under it, a right click the whole).
   *
   * With no paint in hand it PICKS one off what was clicked (in Pick mode, and
   * always in Isolate). With one, it PAINTS: through update(), so it is one undo
   * step and the product's own reconcile has the last word. A paint that does
   * not fit changes nothing and says why.
   */
  paintClick(id, part = null, { onCeiling = false } = {}) {
    const s = get()
    const item = s.items.find((i) => i.id === id)
    if (!item) return { ok: false }
    const note = (text, ok) => set((st) => ({ paintNote: { text, ok, n: (st.paintNote?.n ?? 0) + 1, at: Date.now() } }))
    if (!s.paint) {
      // On the ceiling, a pebble is no different from a set: Custom with no
      // finish chosen yet says so, as it does everywhere on the ceiling.
      if (s.paintMode !== 'pick' && (part == null || onCeiling)) {
        note('Choose a finish and its colour first.', false)
        return { ok: false }
      }
      const got = pickPaint(item, part)
      if (got.why) { note(got.why, false); return { ok: false, why: got.why } }
      set({ paint: got.paint })
      note('Picked — now click what to paint.', true)
      return { ok: true, picked: got.paint }
    }
    const r = paintFor(s.paint, item, reconcileFor, part)
    if (!r.ok) { note(r.why, false); return r }
    if (r.same) { note('Already this finish.', true); return r }
    if (!s.update(id, { params: r.patch })) {
      note('That would not fit where it is, so nothing was painted.', false)
      return { ok: false }
    }
    note('Painted.', true)
    return r
  },

  /**
   * Ask which focus is wanted rather than choosing one.
   *
   * A run hanging in a ceiling and one unit with its clamps are different
   * enough subjects that guessing is worse than asking.
   */
  askFocus: (id) => {
    const target = id ?? get().selectedId
    if (!target || !get().items.some((i) => i.id === target)) return false
    set({ ...sel([target]), focusAsk: target, tool: 'select' })
    return true
  },
  cancelFocusAsk: () => set({ focusAsk: null }),
  /** Light a BOM line, or put it out if it is the one already lit. */
  toggleBomHighlight: (key) => set((s) => ({ bomHighlight: s.bomHighlight === key ? null : key })),
  clearBomHighlight: () => set((s) => (s.bomHighlight == null ? {} : { bomHighlight: null })),

  /**
   * The pointer is over a set, or over its chip (`hold`).
   *
   * Cancels any pending unhover, so crossing from one set straight onto the
   * next never flickers through nothing.
   */
  hover: (id, { hold = false } = {}) => {
    clearTimeout(hoverTimer)
    const s = get()
    if (s.hoverId !== id || (hold && !s.hoverHeld)) set({ hoverId: id, hoverHeld: hold || (s.hoverId === id && s.hoverHeld) })
  },
  /**
   * The pointer has left a set (or, with `release`, its chip).
   *
   * Not at once: HOVER_GRACE_MS later, and only if nothing has taken the hover
   * in between — another set, or this set's own chip. A chip that vanished the
   * instant the pointer left the model could never be reached.
   */
  unhover: (id, { release = false } = {}) => {
    if (release) set({ hoverHeld: false })
    else if (get().hoverHeld && get().hoverId === id) return
    clearTimeout(hoverTimer)
    hoverTimer = setTimeout(() => {
      const s = get()
      if (s.hoverId === id && !s.hoverHeld) set({ hoverId: null })
    }, HOVER_GRACE_MS)
  },

  /**
   * Open the editor modal from the pencil on a set.
   *
   * WHAT IT EDITS depends on whether that set is part of what is selected:
   *
   *   one of SEVERAL selected — a group clicked, a marquee, shift-clicks — and
   *   the modal edits the whole selection, keeping it. With the right panel
   *   gone the pencil is the only way into a selection's tools, and a pencil
   *   on a selected set that threw the rest of the selection away would make
   *   grouping and editing-together unreachable.
   *
   *   anything else — and it narrows the selection to that one set, reaching
   *   past a group to do it, the way focus does: the pencil is on ONE set.
   *
   * `editId` is the set the pencil was on either way; the modal reads the
   * selection to know which of the two it is showing.
   *
   * `zoom`: the camera comes in on what it edits, as the editor's own Zoom
   * into view would — "when i click on edit on hovering them, it should
   * automatically zoom into the view". From the hover's Edit button; the
   * editor asks for it once it stands where it will (EditDialog), because the
   * zoom frames the set beside it.
   */
  openEditor: (id, anchor = null, { zoom = false } = {}) => {
    const s = get()
    if (!id || !s.items.some((i) => i.id === id)) return false
    clearTimeout(hoverTimer)
    const keep = s.selectedIds.length > 1 && s.selectedIds.includes(id)
    set({
      ...(keep ? {} : sel([id])),
      editId: id, editAnchor: anchor, editZoom: zoom === true, hoverId: null, hoverHeld: false, tool: 'select', pebblePick: null, turnPick: null,
    })
    return true
  },
  closeEditor: () => set({ editId: null, editAnchor: null, editZoom: false, pebblePick: null }),

  setFocusSolo(solo) {
    if (!solo) return set({ focusSolo: false })
    const id = get().focusId
    if (!get().items.find((i) => i.id === id)) return
    // Keep the fin already picked when it belongs to this set, otherwise the
    // first — solo has to be showing something.
    const sel = get().selectedFin
    const index = sel?.id === id && sel.index != null ? sel.index : 0
    set({ focusSolo: true, selectedFin: { id, index } })
  },

  toggle: (k) => set((s) => ({ [k]: !s[k] })),
  setSpacePan: (held) => {
    // key repeat fires keydown continuously; only write on a real change.
    // Space held, or the Pan button on: a Space let go leaves a locked pan on.
    const spacePan = !!held || get().panLock
    if (get().spaceHeld !== !!held || get().spacePan !== spacePan) {
      set({ spaceHeld: !!held, spacePan, hoverCell: spacePan ? null : get().hoverCell })
    }
  },
  /** The Pan button: pan mode on until pressed again, Esc, or another tool. */
  setPanLock: (on) => {
    const spacePan = !!on || get().spaceHeld
    set({ panLock: !!on, spacePan, hoverCell: spacePan ? null : get().hoverCell })
  },
  // Only ever one of the backgrounds offered — White or Grey. A colour saved
  // while more were offered comes back as the nearer; see offeredBackground.
  setBackground: (background) => set({ background: offeredBackground(background) }),

  /**
   * Turn preview on or off.
   *
   * Entering drops the selection, because the selection is the one thing
   * preview is about: leaving a set selected would leave the panel editing
   * something the scene says you cannot pick.
   */
  setPreview: (preview) => set(preview
    ? { preview, ...sel([]) }
    : { preview }),

  /**
   * Change the brush, in blank mode so nothing fills itself in.
   *
   * Changing the TYPE starts the choices over. A different type sells different
   * shapes, thicknesses, lengths and depths, so carrying the old answers across
   * would leave a specification half from one product and half from another —
   * and would leave Place lit through a change that ought to send you back to
   * the fields.
   */
  setBrush(patch) {
    // A batch of single flies is placed in the finish, size and count it began
    // with: changing any of those part-way asks first — see flyBatch. The
    // height may change: each fly hangs at its own.
    const b = get().flyBatch
    if (b && get().brush.type === 'fly') {
      const cur = get().brush.params
      const changes = ['size', 'batch', 'family', 'colour', 'preset'].some((k) => k in patch && patch[k] !== cur[k])
      if (changes && get()._batchGuard(() => get().setBrush(patch))) return
    }
    get()._setBrush(patch)
  },
  _setBrush: (patch) => set((s) => {
    if (s.brush.type === 'tiles') {
      // Changing RANGE keeps the X x Y count. The range is the last question
      // and the count the first, so taking it back would undo an answer given
      // above the one being changed. The one exception is leaving a range
      // whose FILE is a block — Univic Strip's 4 x 3 is what its model holds,
      // not a count anybody typed — so that is not carried into a field.
      const fromBlock = patch.ttype != null && patch.ttype !== s.brush.params.ttype
        && !!tileTypeOf(s.brush.params.ttype).model
      const base = fromBlock ? { ...s.brush.params, cols: null, rows: null } : s.brush.params
      const reconciled = reconcileTile({ ...base, ...patch })
      // ONE TILE A CLICK: "remove the quantity and xy thing from ceiling
      // tiles". The ceiling is tiled whole once the form is complete
      // (answerBrush); Place, still there, lays a single tile where one is
      // missing. reconcileTile gives a field the 4 x 4 a placed block falls
      // back on, so the brush's is set. A block asked for by name (cols and
      // rows in the patch, as the store's own checks do) is kept.
      const single = base.cols == null && !('cols' in patch || 'rows' in patch) && tileIsField(reconciled)
      return { brush: { ...s.brush, params: single ? { ...reconciled, cols: 1, rows: 1 } : reconciled } }
    }
    if (s.brush.type === 'fly') {
      return { brush: { ...s.brush, params: reconcileFly({ ...s.brush.params, ...patch }) } }
    }
    if (s.brush.type === 'pebble') {
      return { brush: { ...s.brush, params: reconcilePebble({ ...s.brush.params, ...patch }) } }
    }
    if (s.brush.type === 'clouds') {
      // A shape change drops the size with it: triangle has no 600, so a size
      // carried across can name a model that does not exist.
      const changingShape = patch.shape != null && patch.shape !== s.brush.params.shape
      const base = changingShape ? { ...s.brush.params, size: null } : s.brush.params
      return {
        brush: { ...s.brush, params: reconcileCloud({ ...base, ...patch }) },
      }
    }
    const changingType = patch.btype != null && patch.btype !== s.brush.params.btype
    // A new type starts the run's spec afresh — but keeps the X × Y, which is
    // asked ABOVE the type, as a tile keeps its count across a change of range.
    const keep = {}
    if (s.brush.params.cols != null) keep.cols = s.brush.params.cols
    if (s.brush.params.rows != null) keep.rows = s.brush.params.rows
    const base = changingType ? { ...emptyBrushParams(), ...keep } : s.brush.params
    return { brush: { ...s.brush, params: reconcile({ ...base, ...patch }, { blank: true }) } }
  }),

  /**
   * Switch products.
   *
   * The specification does not survive: a baffle's thickness and a tile's
   * perforation are not the same decision wearing two labels, and carrying
   * anything across would leave a brush half one product and half another. The
   * selection goes too, because the reason to change product is to place one.
   */
  /**
   * RESET SETTINGS: the form for a new set back to blank, as the product
   * starts — "Add an option to reset settings, like reset to nothing, but
   * DOESNOT clears up the ceiling". Only the brush: what is placed, the
   * ceiling zone, the selection and the view are left as they are.
   *
   * Returns the answers it took away, for the sidebar's Undo (the form is not
   * in the undo history — see undo); null when there was nothing to reset, or
   * when it asked first, a batch of single flies being part-placed (the reset
   * then runs once leaving the batch is agreed).
   */
  resetBrush() {
    const { type, params } = get().brush
    const blank = emptyParamsFor(type)
    if (JSON.stringify(params) === JSON.stringify(blank)) return null
    if (get()._batchGuard(() => get().resetBrush())) return null
    set((s) => ({ brush: { type, params: blank }, brushResets: s.brushResets + 1 }))
    return params
  },

  /** Undo a reset: the answers it took away, back — on the same product only. */
  restoreBrush(type, params) {
    if (!params || get().brush.type !== type) return false
    set((s) => ({ brush: { type, params }, brushResets: s.brushResets + 1 }))
    return true
  },

  setProduct(type) {
    if (type !== get().brush.type && get()._batchGuard(() => get().setProduct(type))) return
    set((s) => (type === s.brush.type ? {} : {
      brush: { type, params: emptyParamsFor(type) },
      ...sel([]),
    }))
  },

  setRoom(roomId) {
    // Cells are room-relative, so items cannot survive a room change — a layout
    // laid out on a 30x23 grid means nothing on a 21x17 one. The zone override
    // goes with them: a 12 x 9 m zone carried into a boardroom is not a zone
    // the user asked for.
    get().pushUndo()
    set({
      roomId,
      _room: effectiveRoom(roomId, null),
      _roomKey: roomKey(roomId, null),
      ceilingOverride: null,
      items: [], obstructions: [], groups: [], ...sel([]),
    })
  },

  /**
   * Resize the ceiling zone.
   *
   * Shrinking can leave items off the new grid. They are dropped and counted
   * rather than clamped inward: clamping would pile them along the new edge,
   * overlapping each other, which is a worse answer than saying what was lost.
   * One undo step puts them all back.
   */
  setCeiling(patch) {
    const current = get().ceilingOverride ?? roomZone(get().room())
    return get()._applyZone(clampZone({ ...current, ...patch }))
  },

  /**
   * How far ONE edge of the ceiling may move, in metres: `lo` the most it may
   * come in (negative or 0), `hi` the most it may go out.
   *
   * Asked for: "we should be able to increase decrease the size of the ceiling
   * through arrows on the edge of the ceiling. it shouldnt decrease further if
   * there is a model in ur decreasing path". So an edge comes in only as far
   * as the nearest set's footprint on that side — it stops at it, rather than
   * dropping what it would cross as the Width and Length boxes do — and no
   * further than the zone's own limits either way.
   *
   * `edge` is 'x+' or 'x-' (the width's two ends) or 'z+' or 'z-' (the
   * length's). Whole 100 mm steps where the zone allows, the obstruction
   * mask's square (MASK_M), so a mark on the ceiling moves with it exactly —
   * and whole tiles for a near edge while tiles are up (edgeStepOf), so the
   * tiles it moves stay in line. `step` is the step, for the arrow's drag.
   */
  ceilingEdgeRange(edge) {
    const g = get().grid()
    const axis = edge[0] === 'x' ? 'w' : 'l'
    const current = get().ceilingOverride ?? roomZone(get().room())
    const size = current[axis]
    const lim = CEILING_LIMITS[axis]
    let lo = lim.min - size
    let hi = lim.max - size
    // The sets' footprints, in cells: the nearest one on this side bounds it.
    // `byItem` when that, rather than the zone's own minimum, is what stops it.
    let byItem = false
    const fps = get().items.map((it) => footprint(it, g))
    if (fps.length) {
      const along = edge[0] === 'x'
      const far = edge[1] === '+'
      const inner = far
        ? Math.max(...fps.map((f) => (along ? f.i0 + f.ci : f.j0 + f.cj))) * g.pitch - (along ? g.cols : g.rows) * g.pitch
        : -Math.min(...fps.map((f) => (along ? f.i0 : f.j0))) * g.pitch
      byItem = inner > lo
      lo = Math.max(lo, inner)
    }
    // Inward to a whole step, so stopping AT a set never crosses it.
    const STEP = edgeStepOf(edge, get().items, g)
    lo = Math.ceil(lo / STEP - 1e-6) * STEP
    hi = Math.floor(hi / STEP + 1e-6) * STEP
    return { lo: Math.min(0, +lo.toFixed(3)), hi: Math.max(0, +hi.toFixed(3)), size, byItem, step: STEP }
  },

  /**
   * Move ONE edge of the ceiling by `delta` metres — out if positive, in if
   * negative — kept to ceilingEdgeRange, so nothing placed is ever left off
   * the ceiling or dropped. One undo step (one drag is one, see lib/gesture).
   *
   * The zone stays CENTRED — every saved cell assumes it — so moving the near
   * edge (x- or z-) also moves every set and mark by the same cells, keeping
   * them where they are on the ceiling. The far edge moves nothing: cells
   * count from the near corner. Returns { ok, delta, limited, zone } — where
   * `limited` says the edge stopped short of what was asked.
   */
  resizeCeilingEdge(edge, delta) {
    // On the edge's own step: whole tiles for a near edge while tiles are up.
    const { lo, hi, step } = get().ceilingEdgeRange(edge)
    const want = Math.round(delta / step) * step
    const d = +Math.min(hi, Math.max(lo, want)).toFixed(3)
    const limited = d !== +want.toFixed(3)
    if (!d) return { ok: false, delta: 0, limited, zone: get().ceilingOverride ?? roomZone(get().room()) }
    const axis = edge[0] === 'x' ? 'w' : 'l'
    const current = get().ceilingOverride ?? roomZone(get().room())
    const zone = clampZone({ ...current, [axis]: +(current[axis] + d).toFixed(3) })
    const roomId = get().roomId
    const room = effectiveRoom(roomId, zone)
    const was = get().grid()
    const g = gridOf(room)
    // The near edge: every set moves by the cells added there, the mask by its squares.
    const near = edge[1] === '-'
    const k = edge[0] === 'x' ? 0 : 1
    const cells = near ? (k === 0 ? g.cols - was.cols : g.rows - was.rows) : 0
    const squares = near ? Math.round((cells * g.pitch) / MASK_M) : 0
    const items = cells
      ? get().items.map((it) => ({ ...it, cell: k === 0 ? [it.cell[0] + cells, it.cell[1]] : [it.cell[0], it.cell[1] + cells] }))
      : get().items
    const m = maskDims(g)
    const obstructions = get().obstructions.map((key) => {
      const [i, j] = key.split(',').map(Number)
      return k === 0 ? [i + squares, j] : [i, j + squares]
    }).filter(([i, j]) => i >= 0 && j >= 0 && i < m.cols && j < m.rows).map(([i, j]) => `${i},${j}`)
    get().pushUndo()
    // `viewHeld`: the camera rig re-frames on a new ceiling unless asked not
    // to, and here the drag has just moved the camera itself, so the edge
    // lands under the pointer. Read once, by the rig. (The Width, Length and
    // Height boxes hold the view too, see _applyZone.)
    set({ ceilingOverride: zone, _room: room, _roomKey: roomKey(roomId, zone), items, obstructions, viewHeld: true })
    return { ok: true, delta: d, limited, zone }
  },

  /**
   * Back to the ceiling the room itself defines.
   *
   * Clears the override rather than setting one equal to the room: a zone that
   * merely happens to match is still a custom zone, and would be exported as
   * one and survive a room change it should not survive.
   */
  resetCeiling() {
    if (!get().ceilingOverride) return { dropped: 0, zone: roomZone(get().room()) }
    return get()._applyZone(null)
  },

  /** Shared by setCeiling and resetCeiling: swap the zone, prune what no longer fits. */
  _applyZone(zone) {
    const roomId = get().roomId
    const room = effectiveRoom(roomId, zone)
    const g = gridOf(room)

    const kept = []
    let dropped = 0
    for (const it of get().items) {
      const fp = footprint(it, g)
      const clash = kept.some((o) => overlaps(footprint(o, g), fp))
      if (!onGrid(fp, g) || clash) { dropped++; continue }
      kept.push(it)
    }
    // Bounded against the MASK's own dimensions, not the cell grid's. The two
    // are different resolutions — the grid counts millimetres and the mask
    // counts 100 mm squares — and testing one against the other throws away
    // every mark on the ceiling.
    const m = maskDims(g)
    const blocked = get().obstructions.filter((k) => {
      const [i, j] = k.split(',').map(Number)
      return i >= 0 && j >= 0 && i < m.cols && j < m.rows
    })

    get().pushUndo()
    set((st) => ({
      ceilingOverride: zone,
      _room: room,
      _roomKey: roomKey(roomId, zone),
      // The camera stays where it is: "when we are changing ceiling parameters
      // at top, height width or length, dont let the camera move from wherever
      // it is". The rig re-frames on a new ceiling unless this asks it once
      // not to, as dragging an edge does (resizeCeilingEdge).
      viewHeld: true,
      // A resize drops what no longer fits, which can take a group below two
      // members — and a group of one is a label on an item.
      ...pruneGroups(kept, st.groups),
      obstructions: blocked,
      // Whatever survived the resize stays selected; whatever was dropped
      // cannot be, and a selection naming an item that is gone is a panel
      // editing something nobody can see.
      ...sel(st.selectedIds.filter((id) => kept.some((i) => i.id === id))),
    }))
    return { dropped, zone: zone ?? roomZone(room) }
  },

  // ---- undo ---------------------------------------------------------------
  pushUndo() {
    // A slider being dragged, an arrow key held: the gesture's first change
    // took the step, and this one rides on it. See lib/gesture.js.
    if (mergedIntoGesture()) return
    set((s) => ({ undoStack: keptHistory([...s.undoStack, JSON.stringify(documentOf(s))]) }))
  },

  undo() {
    const s = get()
    const stack = s.undoStack
    if (!stack.length) return false
    const now = JSON.stringify(documentOf(s))
    const doc = JSON.parse(stack[stack.length - 1])
    set({
      ...doc,
      ...roomFor(s, doc),
      undoStack: stack.slice(0, -1),
      // What this undo took away, for redo. The stack carries on from the last
      // undo or redo only if nothing has changed since: an edit in between
      // starts a new line of history, and the old redos are gone.
      redoStack: [...(now === s.redoFrom ? s.redoStack : []), now],
      ...sel([]),
    })
    set({ redoFrom: JSON.stringify(documentOf(get())) })
    return true
  },

  /**
   * REDO — put back what the last undo took away. Asked for on Ctrl+R and
   * Ctrl+Shift+Z.
   *
   * Only while the ceiling is still as that undo (or the last redo) left it:
   * redoing onto a ceiling edited since would bring back a past that never led
   * here. Compared rather than cleared in pushUndo, because pushUndo also runs
   * for a drag that ends where it began and takes its step back again — a
   * click on a set after an undo would otherwise lose every redo.
   */
  redo() {
    const s = get()
    if (!s.redoStack.length) return false
    const now = JSON.stringify(documentOf(s))
    if (now !== s.redoFrom) {
      set({ redoStack: [], redoFrom: null })
      return false
    }
    const doc = JSON.parse(s.redoStack[s.redoStack.length - 1])
    set({
      ...doc,
      ...roomFor(s, doc),
      undoStack: keptHistory([...s.undoStack, now]),
      redoStack: s.redoStack.slice(0, -1),
      ...sel([]),
    })
    set({ redoFrom: JSON.stringify(documentOf(get())) })
    return true
  },

  // ---- placement ----------------------------------------------------------
  /**
   * Is the set being dragged — or its group — somewhere it could not be left?
   *
   * Against everything OUTSIDE the drag: the members of a group cannot clash
   * with each other, because they all moved by the same delta.
   */
  dragIllegal(id) {
    const g = get().grid()
    const d = get().dragFrom
    const mine = d ? new Set(d.cells.map(([x]) => x)) : new Set([id])
    return get().items.some((i) => mine.has(i.id) && !get().canPlace(footprint(i, g), mine))
  },

  /** True if the footprint fits: on-grid, unobstructed, not overlapping. */
  canPlace(fp, ignore = null) {
    const g = get().grid()
    // A SET or one id. Moving a group has to ignore every member at once —
    // they overlap their own old positions on the way past each other, and a
    // test that could only forgive one of them would refuse every group move
    // that was not a single step into empty ceiling.
    const skip = ignore == null
      ? null
      : (ignore instanceof Set ? ignore : new Set(Array.isArray(ignore) ? ignore : [ignore]))
    if (!onGrid(fp, g)) return false
    // maskBlocks asks the OBSTRUCTIONS whether they touch this footprint, which
    // is O(marks). Enumerating the footprint's own cells and testing each was
    // O(area) — at a millimetre pitch that is 380,000 lookups per drag frame.
    if (maskBlocks(fp, g, get().obstructions)) return false
    return !get().items.some((o) => !skip?.has(o.id) && overlaps(footprint(o, g), fp))
  },

  /**
   * What the current brush would occupy, and the measured fields that go with
   * it. Every placement path goes through this, so placeAt and autoLayout
   * cannot drift into producing differently-shaped items.
   */
  brushShape() {
    const g = get().grid()
    const b = get().brush
    const base = productCells(b, g.pitch)
    return { base, fields: { type: b.type, params: structuredClone(b.params), ...base } }
  },

  /** Place at a cell, centring the product on the cursor. */
  placeAt(i, j) {
    // Nothing is placed from a half-specified brush. The Place tool is faded
    // while fields are outstanding, but a stray click, a keyboard route or a
    // future caller should not be able to get round that and drop a set built
    // from whatever this file happened to default to.
    if (!productReady(get().brush, get().items)) return null
    const g = get().grid()
    const { fields } = get().brushShape()
    const rot = get().brush.params.rot ?? 0
    const blk = brushBlock(get().brush, g)
    const { ci, cj } = blk
    // The count is the brush's, not the set's — see brushBlock. A tile's cols
    // and rows are its own block, and stay.
    if (xyCounted(fields.type)) { delete fields.params.cols; delete fields.params.rows }
    // A brush from before carried a quantity; a placed tile never does.
    if (fields.type === 'tiles') { delete fields.params.quantity; delete fields.params.quantityFrom }
    // Snapped to what this kind of set lands on — its own module for a tile,
    // 100 mm for everything else. The grid counts millimetres now, so without
    // this a dropped set would sit wherever the pointer happened to be.
    const shape = { type: get().brush.type, params: get().brush.params }
    const [si, sj] = snapCorner(i - Math.floor(ci / 2), j - Math.floor(cj / 2), shape, g)
    // Clamped ON THE STEP. Without the step the clamp undoes the snap that was
    // just done: a block dropped near the far edge lands on `cols - ci`, which
    // is not a multiple of the module, and everything duplicated from it
    // inherits that half-module offset.
    const [i0, j0] = clampCorner(si, sj, ci, cj, g, snapStepOf(shape, g))
    const fp = { i0, j0, ci, cj }
    if (!get().canPlace(fp)) return null

    // SINGLE FLIES, one per click, counted into the batch being placed — see
    // flyBatch. The last of the batch makes the whole of it one undo step.
    if (fields.type === 'fly' && isSingleFly(fields.params)) {
      // A new batch: as many as the brush says, but never under what the
      // ceiling allows — 6 for the first, 2 once 6 or more are up (see
      // singleFlyBatchMin in lib/fly.js).
      const b = get().flyBatch ?? {
        id: uid(),
        total: singleFlyCount(fields.params.batch, singleFlyBatchMin(singleFliesOn(get().items))),
        depth: get().undoStack.length,
      }
      const mine = get().items.filter((it) => it.batchId === b.id)
      const placed = mine.length
      // HALF AND HALF: the kind asked for next (flyNext), unless its half is
      // already down — then the other. See singleFlyHalf in lib/fly.js.
      const half = singleFlyHalf(b.total)
      const mirroredDown = mine.filter((it) => it.params.mirrored).length
      const want = get().flyNext === 'mirrored'
      const mirrored = want ? mirroredDown < half : (placed - mirroredDown) >= half
      get().pushUndo()
      const { batch: _n, mirrored: _m, ...params } = fields.params
      const item = {
        id: uid(), cell: [i0, j0], rot, ...fields,
        params: { ...structuredClone(params), ...(mirrored ? { mirrored: true } : {}) },
        batchId: b.id,
      }
      const done = placed + 1 >= b.total
      // Next, the other kind — alternating, which is what the user expects of
      // a pair — unless its half is full.
      const mNow = mirroredDown + (mirrored ? 1 : 0)
      const nNow = placed + 1 - mNow
      const next = done ? 'normal' : (mirrored ? (nNow < half ? 'normal' : 'mirrored') : (mNow < half ? 'mirrored' : 'normal'))
      set((s) => ({
        items: [...s.items, item],
        ...sel([item.id]),
        flyBatch: done ? null : b,
        flyNext: next,
        ...(done ? { undoStack: s.undoStack.slice(0, b.depth + 1) } : {}),
      }))
      if (done) {
        const all = singleFliesOn(get().items)
        get().sayFly(`All ${b.total} single flies placed — ${half} of them mirrored.${all > b.total ? ` ${all} on the ceiling.` : ''}`)
      }
      return item.id
    }

    // X × Y: separate items, edge to edge (a baffle run keeps its spacing to
    // the next — see brushBlock), UNGROUPED (landLoose): each clicked, edited
    // and moved on its own; Group in the selection bar makes them one.
    // All of them or none: a block with holes where some did not fit is not
    // what the ghost showed. One undo step for the lot, all of it selected.
    // Clouds first; every product but a tile since.
    if (blk.step) {
      const made = []
      for (let r = 0; r < blk.ny; r++) {
        for (let c = 0; c < blk.nx; c++) {
          const item = {
            // a Fly 8's wings turned at random, each its own (lib/flyTurns)
            id: uid(), ...fields, params: placedFlyTurns(structuredClone(fields.params)),
            cell: [i0 + c * blk.step[0], j0 + r * blk.step[1]], rot,
          }
          if (!get().canPlace(footprint(item, g))) return null
          made.push(item)
        }
      }
      get().pushUndo()
      set((s) => landLoose(s, made))
      return made[0].id
    }

    // A tile block goes down as its tiles, each its own piece (splitTileBlock),
    // AS A TILE GROUP (it was loose): one undo step, all of them selected,
    // each tile its own to edit, deleted only with the rest — see isTileGroup.
    if (fields.type === 'tiles') {
      const tiles = splitTileBlock({ id: uid(), cell: [i0, j0], rot, ...fields }, fp, g)
      get().pushUndo()
      set((s) => landAsGroup(s, tiles, { name: tileGroupName(fields.params), tiles: true }))
      return tiles[0].id
    }

    get().pushUndo()
    // a Fly 8's wings turned at random as it is placed (lib/flyTurns)
    const item = { id: uid(), cell: [i0, j0], rot, ...fields, params: placedFlyTurns(fields.params) }
    set((s) => ({ items: [...s.items, item], ...sel([item.id]) }))
    return item.id
  },

  /**
   * Patch an item. Rejected — leaving the item untouched — if the result would
   * not fit, so an illegal state is never reachable through the UI.
   */
  update(id, patch, { undoable = true, force = false } = {}) {
    const g = get().grid()
    const cur = get().items.find((i) => i.id === id)
    if (!cur) return false

    let next = { ...cur, ...patch }
    if (patch.params) {
      // A tile block is not a baffle wearing different words, and neither is a
      // cloud: reconciling one against the other's defaults produces an item
      // with a btype and no wood, which renders as a product nobody asked for.
      if (cur.type === 'tiles') next.params = reconcileTile({ ...cur.params, ...patch.params })
      else if (cur.type === 'fly') {
        // A NEW COLOUR FOR THE WHOLE FLY clears its wings' own, as the
        // Pebble's does its pebbles' — see below. A new series likewise, even
        // when the Fly's own code is in both (FB3_Blue_2 is).
        const recolour = ((patch.params.colour != null && patch.params.colour !== cur.params.colour)
          || (patch.params.family != null && patch.params.family !== cur.params.family))
          && patch.params.wingOverrides === undefined
        next.params = reconcileFly({ ...cur.params, ...patch.params, ...(recolour ? { wingOverrides: {} } : {}) })
      }
      else if (cur.type === 'pebble') {
        // A NEW COLOUR FOR THE WHOLE PEBBLE clears the pebbles' own — decided
        // with the user, the way a whole baffle run's paint clears its fins'.
        // Here rather than in each control, so the editor, a group's edit and
        // the paint tool all keep the one rule. A patch that says what the
        // pebbles wear has the last word.
        const recolour = patch.params.colour != null && patch.params.colour !== cur.params.colour
          && patch.params.pebbleOverrides === undefined
        next.params = reconcilePebble({ ...cur.params, ...patch.params, ...(recolour ? { pebbleOverrides: {} } : {}) })
      }
      else if (cur.type === 'clouds') {
        next.params = reconcileCloud({ ...cur.params, ...patch.params })
      } else {
        // A NEW BAFFLE TYPE HANGS AFRESH: "reset suspension height for all the
        // fins in the baffle when the type of baffle is changed". The run goes
        // back to the standard height (reconcile's, for a drop of null) and
        // every fin loses a height of its own, keeping anything else it has —
        // as a new type in the sidebar starts its spec afresh. A patch that
        // names a height itself has the last word.
        const retype = patch.params.btype != null && patch.params.btype !== cur.params.btype
        const rehang = retype ? { drop: null, finOverrides: withoutFinDrops(cur.params.finOverrides) } : {}
        next.params = reconcile({ ...cur.params, ...rehang, ...patch.params })
      }
      // a set's footprint follows its own dimensions, so resizing changes it
      Object.assign(next, productCells({ type: cur.type, params: next.params }, g.pitch))
    }

    // THE SET'S SUSPENSION IS THE WHOLE RUN'S HEIGHT.
    //
    // A fin's own drop is stored as an absolute height, so raising the set used
    // to move only the fins that had no height of their own: a staggered run
    // stood still while the box around it rose. Reported as "only the boundary
    // box moves, the baffle doesn't".
    //
    // So the set's control moves the RUN, and a fin that hangs lower than its
    // neighbours goes on hanging lower by the same amount. The alternative —
    // storing each fin's drop as an offset from the set — would say the same
    // thing more neatly and would rewrite the meaning of every fin drop already
    // saved in a session, a link or an exported file.
    //
    // Only an explicit drop edit shifts them. reconcile can settle `drop` as a
    // consequence of something else entirely, and that is not somebody asking
    // to move the run.
    if (patch.params?.drop !== undefined && cur.params?.drop != null && next.params?.finOverrides) {
      const ovs = next.params.finOverrides
      // Only the fins that hang at a height of their own. One FOLLOWING the set
      // already reads the set's drop, and writing a number into it would
      // quietly give it a height of its own.
      const own = Object.values(ovs).map((o) => o?.drop).filter((d) => d != null)
      let delta = (next.params.drop ?? 0) - cur.params.drop

      if (delta && own.length) {
        const lo = BAFFLE_SHARED.drop.min
        const hi = BAFFLE_SHARED.drop.max
        // THE RUN TRAVELS AS ONE, so it goes only as far as its deepest and
        // shallowest fins allow.
        //
        // Clamping each fin separately looked simpler and quietly destroyed
        // things: raising a staggered run to the limit piled every deep fin
        // onto 1.2 m, and moving the set back did not bring the stagger with
        // it — the offsets were gone. Refusing the last few millimetres is a
        // control that appears to stop; the other is a control that eats your
        // work.
        const round = (v) => Math.round(v * 1e4) / 1e4
        delta = Math.min(
          Math.min(...own.map((d) => hi - d)),
          Math.max(Math.max(...own.map((d) => lo - d)), delta),
        )
        const moved = {}
        for (const [k, ov] of Object.entries(ovs)) {
          moved[k] = ov?.drop == null ? ov : { ...ov, drop: round(ov.drop + delta) }
        }
        // The set's own number follows what actually happened. Left at what was
        // asked for it would read 900 mm over a run that had not moved.
        next.params = {
          ...next.params,
          finOverrides: moved,
          drop: round(cur.params.drop + delta),
        }
      }
    }

    // Direction is one fact under two names. `item.rot` is what the scene and
    // the grid turn by; `params.rot` is what the panel shows and what runLimits
    // measures the run across. They are written from opposite ends — Rotate
    // sets the first, the Direction field the second — so whichever arrives,
    // the other follows it.
    //
    // Left to drift they disagreed both ways round: picking a direction in the
    // panel turned nothing at all, and pressing Rotate left the panel naming
    // the old direction and capping the count against the wrong wall.
    const turn = patch.rot ?? patch.params?.rot
    if (turn != null) {
      next.rot = turn
      if (next.params && next.params.rot !== turn) next.params = { ...next.params, rot: turn }
    }

    const fp = footprint(next, g)
    // Stepless on purpose. An arrow-key nudge comes through here and has to be
    // able to sit anywhere; the snapped paths — placeAt and dragTo — do their
    // own clamping on the step before they call this.
    const [i0, j0] = clampCorner(fp.i0, fp.j0, fp.ci, fp.cj, g)
    const fixed = { ...next, cell: [i0, j0] }
    // `force` is for a DRAG IN PROGRESS, and nothing else passes it. A set
    // being dragged moves through whatever is in the way — other sets, the
    // obstruction mask — because stopping dead at the first obstacle makes it
    // impossible to move a panel past a row of its neighbours without taking
    // them out of the way first. The position is checked when the pointer is
    // released; see endDrag, which puts it back if it will not do.
    //
    // NOT off the ceiling: clampCorner above has already held the corner inside
    // the grid, so the edge still bounds the drag.
    if (!force && !get().canPlace(footprint(fixed, g), id)) return false

    if (undoable) get().pushUndo()
    set((s) => ({ items: s.items.map((i) => (i.id === id ? fixed : i)) }))
    return true
  },

  /** Patch the selected item's product parameters. */
  updateParams(patch, opts) {
    const id = get().selectedId
    return id ? get().update(id, { params: patch }, opts) : false
  },

  /** Patch a single fin inside a named set. */
  updateFinOf(id, index, patch) {
    const item = get().items.find((i) => i.id === id)
    if (!item) return false
    const finOverrides = { ...(item.params.finOverrides ?? {}) }
    finOverrides[index] = { ...(finOverrides[index] ?? {}), ...patch }
    return get().update(item.id, { params: { finOverrides } })
  },

  /**
   * Give one tile of a block its own finish.
   *
   * The tile counterpart of updateFinOf. Merged rather than replaced, so
   * setting a colour on a tile that already had its own perforation keeps both.
   */
  updateTileOf(id, index, patch) {
    const item = get().items.find((i) => i.id === id)
    if (!item || item.type !== 'tiles') return false
    const tileOverrides = { ...(item.params.tileOverrides ?? {}) }
    tileOverrides[index] = { ...(tileOverrides[index] ?? {}), ...patch }
    return get().update(item.id, { params: { tileOverrides } })
  },

  /**
   * ONE TILE IN ANOTHER RANGE. Asked for: "in ceiling editing modal, we
   * should be able to change the range too not just the textures of the
   * tiles". A tile's own finish is a face of its block's range, and the range
   * is the MODEL — so a tile that changes range is a piece of its own.
   *
   * - A tile that is its own piece (every tile placed by hand) takes the
   *   range. Its own face goes with the old one, and it wears the new
   *   range's first (tileFirstFace), so it is never blank; the editor's
   *   face picker, straight under the Range, changes it.
   * - A tile of a BLOCK (a fill's, a preset's, one saved before blocks went
   *   down as their tiles) splits the block into its tiles (splitTileBlock),
   *   as placing one does, in the block's group or a new one, each keeping
   *   its finish; then that one takes the range, kept centred where it was.
   *
   * One undo step. Refused whole, nothing changed, when the range is not
   * made in the tile's size or board, or the tile in it would not fit beside
   * its neighbours. The editor and the focus view follow the tile onto its
   * piece. Returns the piece's id, or false.
   */
  setTileRange(id, index, ttype) {
    const g = get().grid()
    const item = get().items.find((i) => i.id === id)
    if (!item || item.type !== 'tiles' || !ttype || item.params.ttype === ttype) return false
    const block = (item.params.cols ?? 1) * (item.params.rows ?? 1) > 1
    // a file that is a block already is one piece, not tiles to split
    if (block && !tileIsField(item.params)) return false
    const tiles = block ? splitTileBlock(item, footprint(item, g), g) : [item]
    const piece = tiles[block ? index : 0]
    if (!piece) return false
    const bare = reconcileTile({ ...piece.params, ttype, tileOverrides: {} })
    if (bare.ttype !== ttype) return false
    const params = reconcileTile({ ...bare, ...tileFirstFace(bare) })
    const was = footprint(piece, g)
    const sized = { ...piece, params, ...productCells({ type: 'tiles', params }, g.pitch) }
    const own = footprint({ ...sized, cell: [0, 0] }, g)
    const moved = {
      ...sized,
      cell: [Math.round(was.i0 + was.ci / 2 - own.ci / 2), Math.round(was.j0 + was.cj / 2 - own.cj / 2)],
    }
    const fp = footprint(moved, g)
    const out = tiles.map((t) => (t === piece ? moved : t))
    if (!get().canPlace(fp, id) || out.some((o) => o !== moved && overlaps(footprint(o, g), fp))) return false
    get().pushUndo()
    set((s) => {
      const rest = { items: s.items.filter((i) => i.id !== id), groups: s.groups }
      const landed = !block ? { items: s.items.map((i) => (i.id === id ? moved : i)), groups: s.groups }
        // in the block's group, which its tiles carry; or one of their own
        : item.groupId ? pruneGroups([...rest.items, ...out], s.groups)
          // a block saved before tiles were split: its tiles a tile group
          : landAsGroup(rest, out, { name: tileGroupName(item.params), select: false, tiles: true })
      return {
        items: landed.items,
        groups: landed.groups,
        ...sel([moved.id]),
        selectedFin: { id: moved.id, index: 0 },
        ...(s.editId === id ? { editId: moved.id } : {}),
        ...(s.focusId === id ? { focusId: moved.id } : {}),
      }
    })
    return moved.id
  },

  /** Drop a tile's override, so it follows the block again. */
  resetTileOf(id, index) {
    const item = get().items.find((i) => i.id === id)
    if (!item || item.type !== 'tiles') return false
    const tileOverrides = { ...(item.params.tileOverrides ?? {}) }
    delete tileOverrides[index]
    return get().update(item.id, { params: { tileOverrides } })
  },

  /** Drop every tile override on a block. */
  resetAllTilesOf(id) {
    const item = get().items.find((i) => i.id === id)
    if (!item || item.type !== 'tiles') return false
    return get().update(item.id, { params: { tileOverrides: {} } })
  },

  /** Drop a fin's override, so it follows the set again. */
  resetFinOf(id, index) {
    const item = get().items.find((i) => i.id === id)
    if (!item) return false
    const finOverrides = { ...(item.params.finOverrides ?? {}) }
    delete finOverrides[index]
    return get().update(item.id, { params: { finOverrides } })
  },

  /** Patch a single fin inside the selected set. */
  updateFin: (index, patch) => get().updateFinOf(get().selectedId, index, patch),

  resetFin: (index) => get().resetFinOf(get().selectedId, index),

  move(id, di, dj) {
    const it = get().items.find((i) => i.id === id)
    if (!it) return false
    return get().update(id, { cell: [it.cell[0] + di, it.cell[1] + dj] })
  },

  /**
   * Move a set to a cell during a DRAG, snapped to what it lands on.
   *
   * The grid counts millimetres now, so an unsnapped drag would put a set
   * wherever the pointer happened to be. A tile lands on its own module — which
   * is what lets two of them share a tee — and everything else on 100 mm, the
   * step the grid used to have. Arrow-key nudges deliberately do NOT come
   * through here: a nudge that snapped back to where it started would do
   * nothing at all.
   */
  /**
   * A drag begins.
   *
   * Two things have to be remembered before anything moves: WHERE IT WAS, so a
   * release somewhere illegal can put it back, and an undo step, so the whole
   * drag is one entry rather than one per cell crossed. dragTo has claimed that
   * second thing in a comment for a long time and nothing was pushing it — a
   * drag was not undoable at all until this.
   *
   * The undo step is taken back again by endDrag when the drag turns out to
   * have changed nothing, so a click that happens to wobble does not fill the
   * stack with entries that undo to themselves.
   */
  beginDrag(id) {
    const it = get().items.find((x) => x.id === id)
    if (!it) return false
    // The same rule dragTo uses to decide what moves — see dragSet.
    const moving = get().dragSet(id)
    // ITS OWN STEP, always: endDrag takes the top step back off when nothing
    // moved, so a step merged into a gesture still open (an arrow held while
    // the mouse starts a drag) would have it take somebody else's.
    endGesture()
    get().pushUndo()
    set({
      dragFrom: { id, cells: moving.map((m) => [m.id, [...m.cell]]) },
      dragBlocked: null,
    })
    return true
  },

  /**
   * A drag ends.
   *
   * Puts the sets back if where they were let go will not take them, and takes
   * the undo step back with them — a drag that ends where it started is not a
   * change, and an undo entry that undoes to itself is worse than none.
   *
   * Returns true when it snapped back.
   */
  endDrag() {
    const d = get().dragFrom
    // A press that kept a multi-selection and moved nothing was a CLICK: it
    // narrows to the set clicked, as a click does (see select's `press`).
    const narrow = get().pressHeld
    if (!d) {
      if (get().dragBlocked !== null || narrow) set({ dragBlocked: null, pressHeld: false })
      return false
    }
    const g = get().grid()
    const mine = new Set(d.cells.map(([id]) => id))
    const back = new Map(d.cells)
    const here = get().items.filter((i) => mine.has(i.id))

    // Illegal against everything OUTSIDE the drag. The sets being dragged
    // cannot clash with each other — they all moved by the same delta.
    const illegal = here.some((i) => !get().canPlace(footprint(i, g), mine))
    const moved = here.some((i) => {
      const was = back.get(i.id)
      return !was || was[0] !== i.cell[0] || was[1] !== i.cell[1]
    })

    if (illegal || !moved) {
      set((s) => ({
        items: s.items.map((i) => (mine.has(i.id) ? { ...i, cell: [...back.get(i.id)] } : i)),
        undoStack: s.undoStack.slice(0, -1),
        dragFrom: null,
        dragBlocked: null,
        pressHeld: false,
      }))
      // 'one': a click on one of a whole group selected — that one alone
      if (!moved && narrow) get().select(d.id, { only: narrow === 'one' })
      return illegal
    }
    set({ dragFrom: null, dragBlocked: null, pressHeld: false })
    return false
  },

  /**
   * What a drag of set `id` moves. Several selected and this one among them:
   * ALL of them, together — "if multiple are selected, they will move
   * together" (a whole group selected is that case too). Else a member
   * singled out of its group (alt-click) drags alone, and a set on its own
   * drags alone.
   */
  dragSet(id) {
    const items = get().items
    const it = items.find((x) => x.id === id)
    if (!it) return []
    const picked = get().selectedIds
    if (picked.length > 1 && picked.includes(id)) {
      const want = new Set(picked)
      return items.filter((i) => want.has(i.id))
    }
    return [it]
  },

  dragTo(id, i, j) {
    const g = get().grid()
    const it = get().items.find((x) => x.id === id)
    if (!it) return false
    // Snapped, then held inside the ceiling ON THE SAME STEP. update() clamps
    // too, but stepless — it has to be, because an arrow-key nudge goes through
    // it and must be able to sit anywhere. So a drag that reaches the far edge
    // has to do its own bounded snap, or the clamp there would quietly take it
    // off the module.
    const fp = footprint(it, g)
    // In a group AND the whole group is selected? Then the drag belongs to the
    // group, and the step is the one every member can land on rather than this
    // item's own.
    //
    // Singled out with alt-click, it drags ALONE. A group is a set of items,
    // not a rigid body: dragging the group moves it as one, dragging a member
    // you have picked out moves that member. Anything else would make it
    // impossible to nudge one tile of a zone without first leaving the zone.
    //
    // And SEVERAL SELECTED, this one among them, grouped or not: the drag
    // belongs to all of them the same way (dragSet).
    const moving = get().dragSet(id)
    if (moving.length > 1) {
      // Rounded here rather than through snapCorner, which derives the step
      // from one item: the lot's step is the coarsest of its sets and no
      // single item knows it.
      const [gi, gj] = groupStep(moving, g)
      const si = Math.round(i / gi) * gi
      const sj = Math.round(j / gj) * gj
      get().moveItems(moving.map((m) => m.id), si - it.cell[0], sj - it.cell[1],
        { undoable: false, force: true })
      set({ dragBlocked: get().dragIllegal(id) ? id : null })
      return true
    }
    const [si, sj] = clampCorner(
      ...snapCorner(i, j, it, g), fp.ci, fp.cj, g, snapStepOf(it, g),
    )
    // ALREADY THERE. Most frames of a drag ask for the cell the set is already
    // on; there is nothing to move, but the set may still be sitting somewhere
    // illegal from an earlier frame, so the halo is told either way.
    if (si === it.cell[0] && sj === it.cell[1]) {
      set({ dragBlocked: get().dragIllegal(id) ? id : null })
      return false
    }
    // IT MOVES WHATEVER IS THERE. Passing through is the point — see update's
    // `force`. What used to happen is that the set stopped dead at the first
    // obstacle, so moving a panel past a row of its neighbours meant moving
    // them out of the way first.
    get().update(id, { cell: [si, sj] }, { undoable: false, force: true })
    // Red while it is somewhere it could not be left. The question is now about
    // WHERE IT IS rather than whether the move was refused, because the move is
    // never refused any more.
    set({ dragBlocked: get().dragIllegal(id) ? id : null })
    return true
  },

  /**
   * Rotate about the footprint centre, so it turns in place not around a corner.
   *
   * The step is the product's, not a constant here: 45 degrees for a cloud,
   * which hangs free, and a quarter turn for a tile block and a baffle run,
   * which do not. See PRODUCT_TYPES.rotStep for why.
   *
   * The new extent is asked of `footprint` rather than worked out again, so the
   * corner this lands on and the corner the grid then reads are the same sum.
   */
  rotate(id) {
    const g = get().grid()
    const it = get().items.find((i) => i.id === id)
    if (!it) return false
    return get().update(id, turnStep(it, g))
  },

  /**
   * Turn EVERYTHING selected, each set on its own centre by its own step.
   *
   * Asked for as "we should be able to rotate while multiselected too", and
   * decided with the user: each in place — a cloud 45°, anything else a
   * quarter turn, and nothing changes position. Not the group's turn
   * (rotateGroup), which swings the members round their shared centre; that
   * stays on the group panel.
   *
   * Each set lands where rotate() would put it on its own — turnStep, then
   * update's own clamp to the ceiling and its rot written to params too — and
   * the lot is checked together: against everything NOT selected, and against
   * each other turned, since two long runs side by side can each fit alone and
   * cross once both turn. All or nothing, one undo step. One set selected is
   * rotate() itself.
   *
   * Returns whether it turned.
   */
  rotateSelected() {
    const s = get()
    const ids = s.selectedIds.length ? s.selectedIds : (s.selectedId ? [s.selectedId] : [])
    const picked = s.items.filter((i) => ids.includes(i.id))
    if (!picked.length) return false
    if (picked.length === 1) return s.rotate(picked[0].id)
    const g = s.grid()
    const mine = new Set(picked.map((i) => i.id))
    const turned = picked.map((it) => {
      const { rot, cell } = turnStep(it, g)
      const next = { ...it, rot, cell, params: it.params && it.params.rot !== rot ? { ...it.params, rot } : it.params }
      const fp = footprint(next, g)
      return { ...next, cell: clampCorner(fp.i0, fp.j0, fp.ci, fp.cj, g) }
    })
    const fps = turned.map((m) => footprint(m, g))
    if (!fps.every((fp) => s.canPlace(fp, mine))) return false
    if (fps.some((fp, k) => fps.some((o, n) => n > k && overlaps(o, fp)))) return false
    s.pushUndo()
    const by = new Map(turned.map((m) => [m.id, m]))
    set((st) => ({ items: st.items.map((i) => by.get(i.id) ?? i) }))
    return true
  },

  // ---- groups -------------------------------------------------------------
  /** The group the current selection is in, when the whole of it is one group. */
  selectedGroup() {
    const sel2 = get().selectedItems()
    if (!sel2.length) return null
    const id = sel2[0].groupId
    if (!id || sel2.some((i) => i.groupId !== id)) return null
    // And the selection has to BE the group, not part of it.
    return membersOf(get().items, id).length === sel2.length
      ? get().groups.find((gr) => gr.id === id) ?? null
      : null
  },

  /**
   * Make a group of what is selected.
   *
   * Two or more, because a group of one is a name attached to an item and
   * every verb below already works on a single item. Anything already in
   * another group LEAVES it — one item is in one group — and a group left with
   * fewer than two members is dissolved rather than kept as a label on nothing.
   */
  groupSelected(name) {
    const picked = get().selectedItems()
    if (picked.length < 2) return null
    // (a tile group's tiles may go into another: their set still goes whole)
    const id = gid()
    const chosen = new Set(picked.map((i) => i.id))
    get().pushUndo()
    set((s) => {
      const claimed = s.items.map((i) => (chosen.has(i.id) ? { ...i, groupId: id } : i))
      // Numbered against the groups that will SURVIVE this, so the name does
      // not count one that is about to be dissolved.
      const n = s.groups.filter((gr) => membersOf(claimed, gr.id).length >= 2).length
      // The new group goes in BEFORE pruning. Prune without it and pruneGroups
      // sees items claiming a group it has never heard of and sets them free
      // again — which is a group record with no members in it.
      //
      // The prune is still needed: the groups those items LEFT may now be too
      // thin to stand.
      return pruneGroups(claimed, [...s.groups, { id, name: name || `Group ${n + 1}` }])
    })
    return id
  },

  /**
   * Take some members OUT of their group, leaving the group standing.
   *
   * Not the same thing as ungrouping. Ungroup dissolves the whole set; this
   * takes one tile — or several — out of it and leaves the rest a group. The
   * items do not move: leaving a group is a change of membership, not of place.
   *
   * A group that falls below two members afterwards is dissolved, for the same
   * reason it is anywhere else: a group of one is a name attached to an item.
   */
  removeFromGroup(ids) {
    const want = new Set(ids ?? get().selectedIds)
    // (out of a tile group too: the tile is still deleted only with its set)
    const leaving = get().items.filter((i) => want.has(i.id) && i.groupId)
    if (!leaving.length) return false
    get().pushUndo()
    set((s) => {
      const left = s.items.map((i) => (want.has(i.id) ? { ...i, groupId: null } : i))
      return pruneGroups(left, s.groups)
    })
    return true
  },

  /** Take a group apart. The items stay exactly where they are. */
  ungroup(id) {
    const target = id ?? get().selectedGroup()?.id
    if (!target) return false
    // A TILE GROUP TOO: "we need to be able to ungroup tiles, move them
    // around". Its tiles keep their set, so they are still deleted together.
    get().pushUndo()
    set((s) => ({
      items: s.items.map((i) => (i.groupId === target ? { ...i, groupId: null } : i)),
      groups: s.groups.filter((gr) => gr.id !== target),
    }))
    return true
  },

  renameGroup(id, name) {
    if (!get().groups.some((gr) => gr.id === id)) return false
    set((s) => ({ groups: s.groups.map((gr) => (gr.id === id ? { ...gr, name } : gr)) }))
    return true
  },

  selectGroup(id) {
    const ids = membersOf(get().items, id).map((i) => i.id)
    if (!ids.length) return false
    get().selectMany(ids)
    return true
  },

  /**
   * Move a whole group by a cell delta — all of it, or none of it.
   *
   * Refused rather than clamped when a member would leave the ceiling. Clamping
   * one member and not the others would change the SHAPE of the group, which is
   * the one thing a group is: everything keeps its place relative to everything
   * else, or nothing moves.
   */
  moveGroup(id, di, dj, opts = {}) {
    return get().moveItems(membersOf(get().items, id).map((m) => m.id), di, dj, opts)
  },

  /**
   * Move these sets together by (di, dj), as moveGroup moves a group: all of
   * them or none, the ceiling edge holding even under `force`. A group's
   * members, or a selection being dragged (dragTo).
   */
  moveItems(ids, di, dj, { undoable = true, force = false } = {}) {
    const g = get().grid()
    const want = new Set(ids)
    const members = get().items.filter((i) => want.has(i.id))
    if (!members.length || (!di && !dj)) return false
    const mine = new Set(members.map((i) => i.id))
    const moved = members.map((i) => ({ ...i, cell: [i.cell[0] + di, i.cell[1] + dj] }))
    for (const m of moved) {
      const fp = footprint(m, g)
      // THE CEILING EDGE HOLDS EVEN UNDER `force`. A single set is bounded by
      // clampCorner before it ever reaches update(); a group is not, so this is
      // where the same bound comes from. Without it a forced group drag would
      // carry the whole thing off the ceiling and then have to be put back.
      if (!onGrid(fp, g)) return false
      if (force) continue
      if (maskBlocks(fp, g, get().obstructions)) return false
      // Against everything OUTSIDE the group. Members overlapping their own old
      // places on the way is not a clash; members overlapping each other would
      // be, and they cannot — they all move by the same delta.
      if (get().items.some((o) => !mine.has(o.id) && overlaps(footprint(o, g), fp))) return false
    }
    if (undoable) get().pushUndo()
    const by = new Map(moved.map((m) => [m.id, m]))
    set((s) => ({ items: s.items.map((i) => by.get(i.id) ?? i) }))
    return true
  },

  /**
   * Can this lot be edited as one? Only when they are all the same product.
   *
   * Returns the shared spec key, or null. The panel uses it both ways: as the
   * gate, and as the answer to "whose fields do I draw".
   */
  sharedSpec(ids) {
    const want = new Set(ids ?? get().selectedIds)
    const picked = get().items.filter((i) => want.has(i.id))
    if (!picked.length) return null
    const k = specKey(picked[0])
    return picked.every((i) => specKey(i) === k) ? k : null
  },

  /**
   * Edit every member at once — ALL of them, or none.
   *
   * The all-or-nothing is the whole difficulty. A parameter change can change a
   * FOOTPRINT — a baffle's count, a tile field's columns — so applying to ten
   * members one at a time through update() can leave three refused and seven
   * changed, which is a half-edited group and a state nobody asked for. The
   * whole result is built first, tested as a set, and then committed or thrown
   * away.
   */
  updateGroup(ids, patch) {
    const g = get().grid()
    const want = new Set(ids ?? get().selectedIds)
    const picked = get().items.filter((i) => want.has(i.id))
    if (!picked.length) return false
    if (!get().sharedSpec([...want])) return false

    const next = picked.map((it) => {
      const params = it.type === 'tiles'
        ? reconcileTile({ ...it.params, ...patch })
        : it.type === 'fly'
          ? reconcileFly({ ...it.params, ...patch })
          : it.type === 'pebble'
            ? reconcilePebble({ ...it.params, ...patch })
          : it.type === 'clouds'
            ? reconcileCloud({ ...it.params, ...patch })
            : reconcile({ ...it.params, ...patch })
      const turn = patch.rot
      const out = {
        ...it,
        params,
        ...productCells({ type: it.type, params }, g.pitch),
      }
      if (turn != null) {
        out.rot = turn
        out.params = { ...out.params, rot: turn }
      }
      return out
    })

    // Every one of them has to fit, against the ceiling, the mask, everything
    // outside the group, and each other.
    const mine = new Set(next.map((m) => m.id))
    for (const m of next) {
      const fp = footprint(m, g)
      if (!onGrid(fp, g)) return false
      if (maskBlocks(fp, g, get().obstructions)) return false
      if (get().items.some((o) => !mine.has(o.id) && overlaps(footprint(o, g), fp))) return false
      if (next.some((o) => o.id !== m.id && overlaps(footprint(o, g), fp))) return false
    }

    get().pushUndo()
    const by = new Map(next.map((m) => [m.id, m]))
    set((s) => ({ items: s.items.map((i) => by.get(i.id) ?? i) }))
    return true
  },

  /** Delete a group and everything in it, in one undo step. */
  removeGroup(id) {
    const members = membersOf(get().items, id)
    if (!members.length) return false
    const mine = new Set(members.map((i) => i.id))
    get().pushUndo()
    set((s) => ({
      items: s.items.filter((i) => !mine.has(i.id)),
      groups: s.groups.filter((gr) => gr.id !== id),
      ...sel(s.selectedIds.filter((x) => !mine.has(x))),
    }))
    return true
  },

  /**
   * Copy a group whole, offset by its own width until it finds room.
   *
   * The copy is its OWN group. Two groups that shared an id would be one group
   * in two places, and every verb here would move both.
   */
  duplicateGroup(id) {
    const g = get().grid()
    const members = membersOf(get().items, id)
    if (!members.length) return null
    const b = groupBounds(members, g)
    const [si, sj] = groupStep(members, g)
    // Stepped by the group's own width, rounded UP to the step so the copy
    // lands on the same lattice its original is on.
    const up = (v, st) => Math.ceil(v / st) * st
    const dirs = [[up(b.ci, si), 0], [0, up(b.cj, sj)], [-up(b.ci, si), 0], [0, -up(b.cj, sj)]]
    const mine = new Set(members.map((i) => i.id))
    for (let ring = 1; ring <= 8; ring++) {
      for (const [dx, dz] of dirs) {
        const made = members.map((m) => ({
          ...structuredClone(m),
          id: uid(),
          cell: [m.cell[0] + dx * ring, m.cell[1] + dz * ring],
        }))
        const fits = made.every((m) => {
          const fp = footprint(m, g)
          return onGrid(fp, g) && !maskBlocks(fp, g, get().obstructions)
            && !get().items.some((o) => overlaps(footprint(o, g), fp))
        })
        if (!fits) continue
        const copy = gid()
        for (const m of made) m.groupId = copy
        freshTileSets(made)
        const name = get().groups.find((gr) => gr.id === id)?.name ?? 'Group'
        get().pushUndo()
        set((s) => ({
          items: [...s.items, ...made],
          groups: [...s.groups, { id: copy, name: `${name} copy` }],
          ...sel(made.map((m) => m.id)),
        }))
        return copy
      }
    }
    return null
  },

  /**
   * Turn a group about its own centre.
   *
   * Two things turn at once: each member spins on the spot, AND its position
   * swings round the group's centre. Doing only the first would leave a row of
   * turned baffles still in a row.
   *
   * The step is the COARSEST its members allow — a quarter turn if anything in
   * it is a tile or a run, because those do not hang free. All-or-nothing, for
   * the same reason a move is.
   */
  rotateGroup(id) {
    const g = get().grid()
    const members = membersOf(get().items, id)
    if (members.length < 1) return false
    const step = Math.max(...members.map((m) => rotStepFor(m.type)))
    if (step % 90 !== 0) return false // nothing sensible to do with 45 here
    const b = groupBounds(members, g)
    const cx = b.i0 + b.ci / 2
    const cz = b.j0 + b.cj / 2
    const mine = new Set(members.map((i) => i.id))
    const turned = members.map((m) => {
      const fp = footprint(m, g)
      // Its own centre, swung a quarter turn about the group's: (x, z) -> (-z, x)
      const mx = fp.i0 + fp.ci / 2 - cx
      const mz = fp.j0 + fp.cj / 2 - cz
      const nx = cx - mz
      const nz = cz + mx
      const rot = ((m.rot ?? 0) + step) % 360
      const after = footprint({ ...m, rot }, g)
      return {
        ...m,
        rot,
        cell: [Math.round(nx - after.ci / 2), Math.round(nz - after.cj / 2)],
        params: m.params && m.params.rot != null ? { ...m.params, rot } : m.params,
      }
    })
    for (const m of turned) {
      const fp = footprint(m, g)
      if (!onGrid(fp, g)) return false
      if (get().items.some((o) => !mine.has(o.id) && overlaps(footprint(o, g), fp))) return false
      if (turned.some((o) => o.id !== m.id && overlaps(footprint(o, g), fp))) return false
    }
    get().pushUndo()
    const by = new Map(turned.map((m) => [m.id, m]))
    set((s) => ({ items: s.items.map((i) => by.get(i.id) ?? i) }))
    return true
  },

  /** Duplicate, nudging outward until a free slot is found. */
  duplicate(id) {
    const g = get().grid()
    const src = get().items.find((i) => i.id === id)
    if (!src) return null
    // A copy of one single fly would leave a batch one over: they go in batches.
    if (src.type === 'fly' && isSingleFly(src.params)) {
      get().sayFly('Single flies go in batches — choose Single fly and place a new batch rather than copying one.')
      return null
    }
    const fp = footprint(src, g)
    const dirs = [[fp.ci, 0], [0, fp.cj], [-fp.ci, 0], [0, -fp.cj]]
    for (let ring = 1; ring <= 8; ring++) {
      for (const [dx, dz] of dirs) {
        const cell = [src.cell[0] + dx * ring, src.cell[1] + dz * ring]
        if (get().canPlace(footprint({ ...src, cell }, g))) {
          get().pushUndo()
          const item = freshTileSets([{ ...structuredClone(src), id: uid(), cell }])[0]
          set((s) => ({ items: [...s.items, item], ...sel([item.id]) }))
          return item.id
        }
      }
    }
    return null
  },

  /**
   * Duplicate EVERYTHING selected, in one undo step, laid out as it was.
   *
   * Asked for: "when i select some entity in 3d space in our app, i want it to
   * be easily duplicable — there is already an option to duplicate but that is
   * inside the edit panel". The selection bar's Duplicate comes here, and so
   * does D, which used to copy only the last set picked.
   *
   * One set goes through duplicate() and a selection that is one whole group
   * through duplicateGroup(), so both behave exactly as they always have. Any
   * other mix is copied as one block: stepped by the block's own width, rounded
   * up to the coarsest step any of it takes (as a group is), so every copy keeps
   * its place relative to the others and lands on its own lattice.
   *
   * A group wholly inside the selection comes out as a new group of its own; a
   * member taken without the rest of its group comes out loose. A copy that
   * joined the original's group would make it one group in two places.
   *
   * The copies are selected. Returns their ids, or [] when no copy fits.
   */
  /**
   * CTRL/CMD+C: COPY, AND START PLACING THE COPY. Asked for as "ctrl/command C
   * copies the current selection and start the placing functionality for
   * them, so they don't have to ctrl/command V". What is selected — one set,
   * a group, several — is taken as it is laid out, and the tool becomes
   * 'paste': a ghost of it follows the pointer over the ceiling, and each
   * click lays a copy there (pasteAt), as Place lays a new set. Esc stops.
   * Ctrl/Cmd+V starts placing the same copy again.
   *
   * Duplicate's rules: a group that came whole is copied as a group of its
   * own ("… copy"); single flies go in batches and are not copied. Returns
   * how many sets were taken.
   */
  copySelected() {
    const s = get()
    const ids = s.selectedIds.length ? s.selectedIds : (s.selectedId ? [s.selectedId] : [])
    const picked = s.items.filter((i) => ids.includes(i.id))
    if (!picked.length) return 0
    if (picked.some((i) => i.type === 'fly' && isSingleFly(i.params))) {
      get().sayFly('Single flies go in batches — choose Single fly and place a new batch rather than copying one.')
      return 0
    }
    const g = s.grid()
    const b = groupBounds(picked, g)
    const whole = [...new Set(picked.map((i) => i.groupId).filter(Boolean))]
      .filter((from) => membersOf(s.items, from).every((m) => ids.includes(m.id)))
    const clipboard = {
      items: picked.map((m) => ({ ...structuredClone(m), groupId: whole.includes(m.groupId) ? m.groupId : null })),
      groups: whole.map((from) => ({ from, name: `${s.groups.find((gr) => gr.id === from)?.name ?? 'Group'} copy` })),
      corner: [b.i0, b.j0], ci: b.ci, cj: b.cj,
      step: groupStep(picked, g),
    }
    set({ clipboard })
    get().setTool('paste')
    return picked.length
  },

  /** Lay a copy of the clipboard centred on cell (i, j). One undo step; [] when it does not fit. */
  pasteAt(i, j) {
    const clip = get().clipboard
    if (!clip) return []
    const g = get().grid()
    const { items: made, groups } = pastedItems(clip, i, j, g)
    if (!made.every((m) => get().canPlace(footprint(m, g)))) return []
    get().pushUndo()
    set((st) => ({ items: [...st.items, ...made], groups: [...st.groups, ...groups] }))
    return made.map((m) => m.id)
  },

  duplicateSelected() {
    const s = get()
    const ids = s.selectedIds.length ? s.selectedIds : (s.selectedId ? [s.selectedId] : [])
    const picked = s.items.filter((i) => ids.includes(i.id))
    if (!picked.length) return []
    if (picked.some((i) => i.type === 'fly' && isSingleFly(i.params))) {
      get().sayFly('Single flies go in batches — choose Single fly and place a new batch rather than copying one.')
      return []
    }
    if (picked.length === 1) {
      const id = s.duplicate(picked[0].id)
      return id ? [id] : []
    }
    const whole = s.selectedGroup()
    if (whole) {
      const copy = s.duplicateGroup(whole.id)
      return copy ? membersOf(get().items, copy).map((i) => i.id) : []
    }
    const g = s.grid()
    const b = groupBounds(picked, g)
    const [si, sj] = groupStep(picked, g)
    const up = (v, st) => Math.ceil(v / st) * st
    const dirs = [[up(b.ci, si), 0], [0, up(b.cj, sj)], [-up(b.ci, si), 0], [0, -up(b.cj, sj)]]
    // Each group that came whole, to a new id of its own.
    const remap = new Map()
    for (const from of new Set(picked.map((i) => i.groupId).filter(Boolean))) {
      if (membersOf(s.items, from).every((m) => ids.includes(m.id))) remap.set(from, gid())
    }
    for (let ring = 1; ring <= 8; ring++) {
      for (const [dx, dz] of dirs) {
        const made = picked.map((m) => ({
          ...structuredClone(m),
          id: uid(),
          cell: [m.cell[0] + dx * ring, m.cell[1] + dz * ring],
          groupId: remap.get(m.groupId) ?? null,
        }))
        // Against the document only: the copies cannot clash with each other,
        // they all moved by one step from originals that did not.
        if (!made.every((m) => get().canPlace(footprint(m, g)))) continue
        freshTileSets(made)
        const named = [...remap].map(([from, to]) => ({
          id: to, name: `${s.groups.find((gr) => gr.id === from)?.name ?? 'Group'} copy`,
        }))
        get().pushUndo()
        set((st) => ({
          items: [...st.items, ...made],
          groups: [...st.groups, ...named],
          ...sel(made.map((m) => m.id)),
        }))
        return made.map((m) => m.id)
      }
    }
    return []
  },

  remove(id) {
    const it = get().items.find((i) => i.id === id)
    if (!it) return false
    // One of a placed batch of single flies takes the batch with it.
    if (it.batchId && it.batchId !== get().flyBatch?.id) return get().removeMany([id])
    // One tile of a set takes its set with it (removeMany says so).
    if (it.tileSet) return get().removeMany([id])
    get().pushUndo()
    set((s) => {
      const ids = s.selectedIds.filter((x) => x !== id)
      // A group of one is a label on an item, not a group — so a group that
      // falls below two members is dissolved and its survivor set free.
      const pruned = pruneGroups(s.items.filter((i) => i.id !== id), s.groups)
      return {
        ...pruned,
        ...sel(ids),
        selectedFin: s.selectedFin?.id === id ? null : s.selectedFin,
      }
    })
    return true
  },

  /**
   * Delete several sets at once — every one selected, in ONE undo step.
   *
   * Asked for: "when i have selected multiple using shift hold and i try to
   * delete, it deletes them one by one LIFO order, i want them to be deleted
   * all at once". Delete went to remove(selectedId), the last one picked; the
   * selection then fell back to the one picked before it, so each press took
   * one more off the end.
   */
  removeMany(ids) {
    const gone = new Set(ids.filter((id) => get().items.some((i) => i.id === id)))
    if (!gone.size) return false
    // SINGLE FLIES GO IN THEIR BATCHES: "separate flies", but always a whole batch,
    // so one of a placed batch deleted deletes all of it. (Not the batch being
    // placed: taking one of those back is just one fewer down.)
    const asked = gone.size
    const placing = get().flyBatch?.id
    const batches = new Set(get().items.filter((i) => gone.has(i.id) && i.batchId && i.batchId !== placing).map((i) => i.batchId))
    for (const i of get().items) if (batches.has(i.batchId)) gone.add(i.id)
    // AT LEAST 6 ON THE CEILING, OR NONE: "the total on the ceiling should be
    // minimum 6". A delete that would leave 1 to 5 placed single flies keeps
    // them — the rest of it goes ahead — and says why: remove them all
    // together, or the newer batch first.
    const flies = get().items.filter((i) => i.type === 'fly' && isSingleFly(i.params) && i.batchId !== placing)
    const left = flies.filter((i) => !gone.has(i.id)).length
    if (left > 0 && left < SINGLE_FLY_MIN && flies.some((i) => gone.has(i.id))) {
      for (const i of flies) gone.delete(i.id)
      get().sayFly(`A ceiling has 6 single flies or more — removing those would leave ${left}. Remove them all together, or the newer batch first.`)
      if (!gone.size) return false
    } else if (gone.size > asked) {
      const n = get().items.filter((i) => batches.has(i.batchId)).length
      get().sayFly(`Single flies go in batches — removed the whole batch of ${n}.`)
    }
    // A TILE SET GOES WHOLE (isTileGroup): "the whole set can be deleted not
    // individual". Any of its tiles deleted — grouped or not — takes the rest
    // of it, in the same undo step, and says so where a fly batch's does: a
    // word over the view (sayFly), not the top bar, which has no room for it.
    const sets = new Set(get().items.filter((i) => gone.has(i.id) && i.tileSet).map((i) => i.tileSet))
    if (sets.size) {
      let more = false
      for (const i of get().items) if (sets.has(i.tileSet) && !gone.has(i.id)) { gone.add(i.id); more = true }
      if (more) get().sayFly(tileSetSaid(get().items.filter((i) => sets.has(i.tileSet)).length))
    }
    get().pushUndo()
    set((s) => ({
      // A group left with fewer than two members dissolves, as on remove().
      ...pruneGroups(s.items.filter((i) => !gone.has(i.id)), s.groups),
      ...sel(s.selectedIds.filter((x) => !gone.has(x))),
      selectedFin: gone.has(s.selectedFin?.id) ? null : s.selectedFin,
    }))
    return true
  },

  clear() {
    if (!get().items.length) return
    if (get()._batchGuard(() => get().clear())) return
    get().pushUndo()
    set({ items: [], groups: [], ...sel([]) })
  },

  // ---- bulk layout --------------------------------------------------------
  /**
   * LINE UP the selection: one edge of every selected set on one line — see
   * lib/align.js. `edge` is 'auto' (Auto align: it picks the way and the
   * edge) or one of ALIGN_EDGES by name. Each set moves on its own, a group's
   * members too. One undo step, none when nothing moves. Returns what it did,
   * or why it did nothing, for the bar to say (alignSaid).
   */
  alignSelected(edge = 'auto') {
    const r = alignPlacements(get().items, get().selectedIds, get().grid(), get().obstructions, edge)
    if (!r.moves) return { moved: 0, why: r.why }
    if (!r.moved) return r
    get().pushUndo()
    set((s) => ({ items: s.items.map((it) => (r.moves.has(it.id) ? { ...it, cell: r.moves.get(it.id) } : it)) }))
    return r
  },

  /**
   * CLEAN UP: every set on the ceiling into neat rows and columns, evenly
   * spaced and centred, in the order they are in — see lib/cleanup.js. Groups
   * move whole; tiles stay. One undo step, and none when nothing moves.
   * Returns what it did, or why it did nothing, for the bar to say.
   */
  cleanUp() {
    const r = cleanupPlacements(get().items, get().grid(), get().obstructions)
    if (!r.moves) return { moved: 0, why: r.why }
    if (!r.changed) return { moved: 0, tidy: true, units: r.units }
    get().pushUndo()
    set((s) => ({ items: s.items.map((it) => (r.moves.has(it.id) ? { ...it, cell: r.moves.get(it.id) } : it)) }))
    return { moved: r.moves.size, rows: r.rows, cols: r.cols, gapMm: r.gapMm }
  },

  /**
   * Fill the ceiling with rows of the current brush.
   *
   * The gap and margin are MILLIMETRES, not cells. They were cells, and a cell
   * stopped being a fixed size the day the grid went to a millimetre pitch — a
   * "gap of 2" then meant two millimetres.
   */
  autoLayout(gapMm = 600, marginMm = 300) {
    const g = get().grid()
    const cells = (mm) => Math.max(0, Math.round(mm / 1000 / g.pitch))
    const gap = cells(gapMm)
    const margin = cells(marginMm)
    const { base, fields } = get().brushShape()
    const rot = get().brush.params.rot ?? 0
    const along = rot === 90 || rot === 270
    const ci = along ? base.cj : base.ci
    const cj = along ? base.ci : base.cj
    const blocked = new Set(get().obstructions)
    const placed = []
    for (let j = margin; j + cj <= g.rows - margin; j += cj + gap) {
      for (let i = margin; i + ci <= g.cols - margin; i += ci + gap) {
        if (maskBlocks({ i0: i, j0: j, ci, cj }, g, blocked)) continue
        placed.push({ id: uid(), cell: [i, j], rot, ...structuredClone(fields) })
      }
    }
    get().pushUndo()
    // A fresh layout replaces the old one wholesale, and a group naming items
    // that are gone is a name attached to nothing.
    set({ items: placed, groups: [], ...sel([]) })
    return placed.length
  },

  /**
   * Apply a one-click layout.
   *
   * Presets REPLACE the layout rather than adding to it. Adding was the legacy
   * behaviour, but it predates overlap rejection — dropped onto an occupied
   * ceiling most of a preset would now be silently refused, which reads as the
   * button being broken. Replacing is predictable, and Ctrl+Z restores.
   */
  /**
   * Fill the ceiling with the brush's product — the rest of it, or the whole
   * of it, replacing everything (see fillPlacements). One undo step; the sets
   * land ungrouped (landLoose), as an X × Y does, and are selected.
   */
  fillCeiling(whole = false) {
    const g = get().grid()
    const made = fillPlacements(get().brush, g, { items: get().items, blocked: get().obstructions, whole })
      .map((it) => ({ id: uid(), ...it }))
    if (!made.length) return { placed: 0 }
    get().pushUndo()
    // Ungrouped, as a placement is (landLoose).
    set((s) => landLoose(whole ? { items: [], groups: [] } : s, made))
    return { placed: made.length }
  },

  /**
   * TILE THE CEILING with the brush (tileCeilingPlacements). Every tile on it
   * goes first ("old tiles are replaced", decided with the user), and the
   * ceiling free around the other products takes the brush's, as ONE SET in
   * one tile group, as a placed block's tiles are (isTileGroup): each tile its
   * own to edit, Ungroup frees them to move, a delete takes the set. One undo
   * step; nothing selected. Remembered (`tileFill`). Returns { placed,
   * replaced }: how many went down and how many came off.
   */
  tileCeiling() {
    const s = get()
    if (s.brush.type !== 'tiles') return { placed: 0, replaced: 0 }
    const g = s.grid()
    const others = s.items.filter((it) => it.type !== 'tiles')
    const replaced = s.items.length - others.length
    const tileSet = uid()
    const made = tileCeilingPlacements(s.brush, g, { items: others, blocked: new Set(s.obstructions) })
      .map((t) => ({ id: uid(), ...t, tileSet }))
    if (!made.length && !replaced) return { placed: 0, replaced: 0 }
    get().pushUndo()
    set((st) => {
      const gone = new Set(st.items.filter((it) => it.type === 'tiles').map((it) => it.id))
      const rest = pruneGroups(st.items.filter((it) => !gone.has(it.id)), st.groups)
      return {
        ...landAsGroup(rest, made, { name: 'Ceiling tiles', select: false, tiles: true }),
        selectedFin: gone.has(st.selectedFin?.id) ? null : st.selectedFin,
        tileFill: { params: structuredClone(st.brush.params), placed: made.length },
      }
    })
    return { placed: made.length, replaced }
  },

  /**
   * THE SIDEBAR'S ANSWER (LeftPanel): the brush changed as setBrush changes
   * it, and a TILE form that this answer COMPLETES tiles the ceiling
   * (tileCeiling): "when all the fields are filled just populate the whole
   * cieling with the selection". Decided with the user, "fill once, then
   * leave it": an answer to a form that was complete already changes the form
   * and not the ceiling, until it is filled again — the form's Fill the
   * ceiling again, or an answer that completes it afresh after one that took
   * a field below it back (a new range asks its face again). Here and not in
   * setBrush, which the store's own callers use to set a brush up. Returns the
   * fill ({ placed, replaced }) when there was one, else null.
   */
  answerBrush(patch) {
    const was = get().brush
    const open = was.type === 'tiles' && productMissing(was).length > 0
    get().setBrush(patch)
    const now = get().brush
    if (!open || now.type !== 'tiles' || productMissing(now).length) return null
    return get().tileCeiling()
  },

  applyPreset(presetKey, { add = false } = {}) {
    if (get()._batchGuard(() => get().applyPreset(presetKey, { add }))) return { placed: 0, skipped: 0, asked: true }
    const g = get().grid()
    // The brush is passed in so a preset arranges an imported model when one is
    // chosen, instead of replacing it with the preset's catalogue product. What
    // it places is worked out by presetPlacements, which the carousel's
    // previews call too — so a preview is what a click lays down.
    //
    // `add`: ADDED AS ANOTHER SET beside what is up, rather than replacing it
    // — the clouds' bar asks: "when they are clicking a preset, it should ask
    // if you want to replace the enitre ceiling with it or u just want to add
    // it as another set with the existing ceiling". Moved whole to the
    // nearest place it fits (presetBeside); with none, what fits where it
    // was drawn goes up, and the rest is counted.
    const blocked = new Set(get().obstructions)
    let { items, skipped, total } = presetPlacements(presetKey, get().room(), g, get().brush.params, blocked)
    if (!total) return { placed: 0, skipped: 0 }
    if (add && items.length) {
      const moved = presetBeside(items, get().items, g, blocked)
      if (moved) items = moved
      else {
        const kept = presetPlacements(presetKey, get().room(), g, get().brush.params, blocked, get().items).items
        skipped += items.length - kept.length
        items = kept
      }
    }
    const preset = getPreset(presetKey)
    // A DESIGN OF SINGLE FLIES (`batch: true`, lib/presets.js) is whole or not
    // at all: one with a wing left out is not half plain and half mirrored any
    // more. Placed, its flies are one batch, as a hand-placed batch is — one
    // deleted takes them all, and they count toward the ceiling's six.
    if (preset?.batch && skipped) return { placed: 0, skipped: total }
    if (preset?.batch) {
      const bid = uid()
      items = items.map((it) => ({ ...it, batchId: bid }))
    }

    get().pushUndo()
    // EVERY PRESET IS PLACED AS ONE GROUP, named for it (landAsGroup): "they
    // should be grouped on placing (they can be ungrouped later on)". It moves,
    // turns and deletes as the layout it was designed as, and Ungroup frees
    // its sets. The Sunburst cluster's `group: true` was the first; it is no
    // longer needed. Nothing selected, as before. It replaces the ceiling, so
    // it lands beside nothing.
    //
    // THE SIDEBAR IS LEFT AS IT WAS: "when we click on some layout preset, the
    // fields get filled right, we dont want that". A preset used to hand its
    // sets' answers to the brush, so placing more by hand continued its look;
    // now the fields stay as the user left them, blank or half answered, and
    // the preset's sets are changed through the editor like any others. (The
    // presets' `adopts: false` said the same for the designs alone.)
    set((s) => landAsGroup(add ? s : { items: [], groups: [] }, items, { name: preset?.label, select: false }))
    return { placed: items.length, skipped }
  },

  /**
   * Save the ceiling as it stands, under a name.
   *
   * The document itself is what is stored — see lib/layouts.js. Refuses an
   * empty ceiling: a saved layout of nothing is a row in a list that does
   * nothing when picked.
   */
  saveLayout(name) {
    if (!get().items.length) return null
    return storeLayout(name, get().toJSON())
  },

  /**
   * Put a saved layout on THIS ceiling.
   *
   * The room is not changed. A saved layout records the room it came from, but
   * applying it is "put my ceiling here", not "take me back there" — so what
   * does not fit the ceiling in front of you is dropped and counted, the same
   * answer an oversized built-in preset gives.
   *
   * REPLACES, like every other preset, in one undo step.
   */
  applyLayout(layoutId) {
    const layout = getLayout(layoutId)
    if (!layout) return { placed: 0, skipped: 0 }
    const g = get().grid()
    // Cells are a count, not a distance: a layout saved on a coarser grid has
    // to be scaled before it means anything here.
    const was = Number(layout.doc?.ceiling?.pitch) || g.pitch
    const { items: built, dropped } = itemsFromDoc(layout.doc, g, was / g.pitch)

    // THE MASK BELONGS TO THE CEILING, NOT TO THE LAYOUT. Replacing the sets
    // leaves the obstructions where they are, so a saved set landing on a
    // light is refused here exactly as it would be by hand.
    const blocked = new Set(get().obstructions)
    const items = []
    let skipped = dropped
    for (const it of built) {
      if (maskBlocks(footprint(it, g), g, blocked)) { skipped++; continue }
      items.push(it)
    }
    const groups = keepGroups(items, layout.doc.groups)

    get().pushUndo()
    // The sidebar is left as it was, as a built-in preset leaves it: a saved
    // layout is a card in the same bar (see applyPreset).
    set({ items, groups, ...sel([]) })
    return { placed: items.length, skipped }
  },

  /**
   * Repeat the selected set into a rows x columns array.
   *
   * Offsets are in CELLS, not metres: the legacy version took a metre spacing
   * that had nothing to do with the snap grid, so a copy could land between
   * cells. Here every copy is on-grid by construction, and any that will not
   * fit is dropped and counted rather than overlapping its neighbour.
   */
  arraySelected(rows, cols, gap = 1) {
    const src = get().selected()
    if (!src) return { placed: 0, skipped: 0 }
    const g = get().grid()
    const r = Math.min(15, Math.max(1, Math.floor(rows) || 1))
    const c = Math.min(15, Math.max(1, Math.floor(cols) || 1))
    const gp = Math.max(0, Math.floor(gap) || 0)
    if (r * c <= 1) return { placed: 0, skipped: 0 }

    const fp = footprint(src, g)
    const stepI = fp.ci + gp
    const stepJ = fp.cj + gp
    const made = []
    let skipped = 0
    for (let jj = 0; jj < r; jj++) {
      for (let ii = 0; ii < c; ii++) {
        if (ii === 0 && jj === 0) continue // the original stays put
        const cell = [src.cell[0] + ii * stepI, src.cell[1] + jj * stepJ]
        const cfp = footprint({ ...src, cell }, g)
        // canPlace tests the grid, the obstruction mask and items already in the
        // document; the copies made in THIS pass are not in it yet, so they are
        // checked separately.
        const clashesPending = made.some((o) => overlaps(footprint(o, g), cfp))
        if (get().canPlace(cfp) && !clashesPending) {
          made.push({ ...structuredClone(src), id: uid(), cell })
        } else {
          skipped++
        }
      }
    }
    if (!made.length) return { placed: 0, skipped }
    freshTileSets(made)
    get().pushUndo()
    set((st) => ({ items: [...st.items, ...made] }))
    return { placed: made.length, skipped }
  },

  // ---- obstruction mask ---------------------------------------------------
  /**
   * Mark or unmark one MASK square.
   *
   * `i, j` here are mask coordinates, not cells. The mask has a coarser pitch
   * than the grid — a one-millimetre square of "there is a light here" is not a
   * statement anybody can paint — so they are converted before they meet a
   * footprint.
   */
  toggleObstruction(i, j) {
    const k = key(i, j)
    if (get().obstructions.includes(k)) {
      get().pushUndo()
      set((s) => ({ obstructions: s.obstructions.filter((c) => c !== k) }))
      return true
    }
    const g = get().grid()
    // a square already covered by a product cannot become an obstruction
    const fp = maskFootprint(i, j, g)
    if (get().items.some((it) => overlaps(footprint(it, g), fp))) return false
    get().pushUndo()
    set((s) => ({ obstructions: [...s.obstructions, k] }))
    return true
  },

  // ---- serialisation ------------------------------------------------------
  toJSON() {
    const s = get()
    // the effective room, not the base one — otherwise a custom zone is flagged
    // as custom while its dimensions are silently the room's, and the file
    // reloads onto a different grid than it was laid out on
    const r = s.room()
    const g = gridOf(r)
    return {
      version: SCHEMA_VERSION,
      sceneId: s.roomId,
      ceiling: {
        height: r.ceiling.y,
        width: +(r.ceiling.maxX - r.ceiling.minX).toFixed(3),
        length: +(r.ceiling.maxZ - r.ceiling.minZ).toFixed(3),
        pitch: g.pitch,
        // The mask's pitch is its OWN, and it has to be written down. Read back
        // as though it were the cell pitch, a mask saved at 100 mm comes back
        // divided by a hundred and lands in the corner.
        maskPitch: MASK_M,
        cols: g.cols,
        rows: g.rows,
        // false = the room's own ceiling; true = a zone set for this layout
        custom: !!s.ceilingOverride,
      },
      ceilingOverride: s.ceilingOverride ? { ...s.ceilingOverride } : null,
      obstructions: [...s.obstructions],
      // Only the NAMES (and whether it is a tile group). Which items are in
      // which group rides on the items, so writing it twice would be writing
      // something that can disagree.
      groups: s.groups.map(({ id, name, tiles }) => ({ id, name, ...(tiles ? { tiles: true } : {}) })),
      // A tile's set and its place in it, where it has them (splitTileBlock).
      items: s.items.map(({ id, type, cell, rot, ci, cj, params, groupId, tileSet, tileAt }) => ({
        id, type, cell, rot, ci, cj, params, groupId: groupId ?? null,
        ...(tileSet ? { tileSet } : {}), ...(tileAt ? { tileAt: [...tileAt] } : {}),
      })),
    }
  },

  /**
   * Adopt a document that came from somewhere else — a link, a saved session.
   *
   * fromJSON puts the ceiling back and nothing else; the BRUSH is not in the
   * document, so every caller had to sort it out for itself. Three of them now
   * — boot from a link, boot from a session, and a link pasted into a tab that
   * is already open — which is two too many for a rule that has to be the same
   * in all of them: a restored ceiling under a blank panel of fields is a
   * sidebar asking questions the ceiling has plainly answered.
   *
   * `brush` when the source HAS one, which a saved session does: it knows what
   * you were setting up, including a spec you half filled in and never placed.
   * Without one — a link carries no brush — the first set on the ceiling stands
   * in, so that placing more by hand continues the look. (A layout preset no
   * longer does this: it leaves the sidebar as it was — see applyPreset.)
   *
   * Through setProduct/setBrush rather than written straight in, so the
   * parameters go through reconcile() and cannot arrive in a combination the
   * catalogue does not sell.
   */
  openDoc(doc, { brush = null } = {}) {
    const result = get().fromJSON(doc)
    const lead = (brush?.type && brush.params)
      ? brush
      : (get().items[0] ? { type: get().items[0].type, params: get().items[0].params } : null)
    if (lead) {
      if (get().brush.type !== lead.type) get().setProduct(lead.type)
      get().setBrush(brushable(lead.type, structuredClone(lead.params)))
    }
    return result
  },

  fromJSON(doc) {
    if (!doc || !Array.isArray(doc.items)) throw new Error('not a configurator file')
    const room = getRoom(doc.sceneId)
    if (!room) throw new Error(`unknown scene "${doc.sceneId}"`)
    if (doc.version > SCHEMA_VERSION) {
      throw new Error(`file is version ${doc.version}; this build reads up to ${SCHEMA_VERSION}`)
    }
    // The zone has to be applied before anything is measured: items are tested
    // against the grid, and the grid is what the zone defines.
    const override = doc.ceilingOverride ? clampZone(doc.ceilingOverride) : null
    const effective = effectiveRoom(room.id, override)
    const g = gridOf(effective)

    // Cells are pitch-relative. A file written when a cell was 300 mm holds
    // numbers a fraction of the size a millimetre grid wants, so they are
    // rescaled by the ratio rather than trusted.
    const was = Number(doc.ceiling?.pitch) || g.pitch
    const k = was / g.pitch
    // The MASK is on its own pitch and rescales by its own ratio. Reading it
    // as the old kind is what getting this wrong looks like: a mask saved at
    // 100 mm, read as though it were millimetres, comes back divided by a
    // hundred and lands in the corner.
    const maskWas = Number(doc.ceiling?.maskPitch) || was
    const maskK = maskWas / MASK_M
    const rescale = ([i, j]) => (k === 1 ? [i, j] : [Math.round(i * k), Math.round(j * k)])

    const { items, dropped } = itemsFromDoc(doc, g, k)
    const groups = keepGroups(items, doc.groups)

    get().pushUndo()
    set({
      roomId: room.id,
      ceilingOverride: override,
      _room: effective,
      _roomKey: roomKey(room.id, override),
      items,
      groups,
      obstructions: Array.isArray(doc.obstructions) ? rescaleMask(doc.obstructions, maskK) : [],
      ...sel([]),
    })
    return { loaded: items.length, dropped }
  },
}))

/**
 * Turn a saved document's items into items for THIS grid.
 *
 * Shared by fromJSON, which opens a document into the room it names, and by
 * applyLayout, which drops a saved layout into the room you are already in.
 * One definition because the two must not disagree about what a saved item
 * means: the same reconciliation per product, the same rescale when the pitch
 * has moved, the same footprint maths, and the same answer to an item the
 * ceiling cannot hold.
 *
 * `k` is the ratio between the pitch the document was written at and this
 * grid's. Cells are a count, not a distance — a layout saved at 100 mm cells
 * and read at 1 mm lands in the corner without it.
 */
/**
 * The groups worth keeping, and the members set free.
 *
 * A group is kept only where at least two of its members made it onto this
 * ceiling — items can be dropped for being off-grid or blocked, and a group
 * that lost all but one of them is a name attached to nothing. MUTATES the
 * items it is given, clearing a groupId that now points at nothing.
 *
 * Shared by fromJSON and applyLayout for the same reason itemsFromDoc is: two
 * copies of this rule would eventually disagree about what a half-placed group
 * means.
 */
export function keepGroups(items, named) {
  const groups = (Array.isArray(named) ? named : [])
    .filter((gr) => gr?.id && membersOf(items, gr.id).length >= 2)
    .map(({ id, name, tiles }) => ({ id, name: name || 'Group', ...(tiles ? { tiles: true } : {}) }))
  const live = new Set(groups.map((gr) => gr.id))
  for (const it of items) if (it.groupId && !live.has(it.groupId)) it.groupId = null
  return groups
}

export function itemsFromDoc(doc, g, k = 1) {
  const rescale = ([i, j]) => (k === 1 ? [i, j] : [Math.round(i * k), Math.round(j * k)])
  const items = []
  let dropped = 0
  const tileGroups = new Set((doc.groups ?? []).filter((gr) => gr?.tiles).map((gr) => gr.id))
  for (const raw of doc.items ?? []) {
    // A tile block is not a baffle wearing different words. Reconciling it
    // against the baffle defaults produced an item with a btype and no wood,
    // which rendered as a baffle set nobody had asked for.
    const kind = raw.type ?? 'baffles'
    const params = kind === 'tiles'
      ? reconcileTile(migrateTileParams(raw.params ?? {}, doc.version))
      : kind === 'fly'
        ? reconcileFly(raw.params ?? {})
        : kind === 'pebble'
          ? reconcilePebble(raw.params ?? {})
        : kind === 'clouds'
          ? reconcileCloud(raw.params ?? {})
          : reconcile({ ...defaultBaffleParams(), ...(raw.params ?? {}) })
    const item = {
      id: raw.id || uid(),
      type: raw.type ?? 'baffles',
      cell: rescale(raw.cell ?? [0, 0]),
      rot: raw.rot ?? 0,
      // Absent in every file written before groups existed, which is what
      // `?? null` is for: an old layout loads as a ceiling of ungrouped
      // items rather than failing to load at all.
      groupId: raw.groupId ?? null,
      // A tile's set (isTileGroup) and its place in it. A file written before
      // sets: a tile in a TILE GROUP takes that group as its set, so it is
      // still deleted only with the rest.
      ...(kind === 'tiles' && (raw.tileSet || tileGroups.has(raw.groupId))
        ? { tileSet: raw.tileSet || raw.groupId } : {}),
      ...(kind === 'tiles' && Array.isArray(raw.tileAt) && raw.tileAt.length === 3 ? { tileAt: raw.tileAt.map(Number) } : {}),
      // The item's rotation is the one that placed it, so params follows it
      // rather than the other way about. Files written before the two were
      // kept in step can carry a set turned to 90 whose params still say 0.
      params: { ...params, rot: raw.rot ?? 0 },
      ...productCells({ type: raw.type ?? 'baffles', params }, g.pitch),
    }
    // A file laid out on a different room can carry cells this ceiling does
    // not have. Drop those rather than silently clamping them into a pile.
    if (!onGrid(footprint(item, g), g)) { dropped++; continue }
    items.push(item)
  }
  return { items, dropped }
}

// ---------------------------------------------------------------------------
// parameter reconciliation
// ---------------------------------------------------------------------------

/**
 * Keep dependent catalogue fields legal after an edit.
 *
 * Options cascade in the workbook — VMT widths depend on thickness, blade
 * widths depend on shape, and each type allows only certain colour families. A
 * raw merge can leave a 300 mm width on a 20 mm VMT fin, which is not a product
 * that exists. Every write to `params` goes through here.
 *
 * `blank` is the brush's mode. A placed set must always be complete — it has to
 * render — so everything is filled in. The BRUSH must not be, or the panel
 * would fill itself in and "pick a length" would answer itself. In blank mode
 * nothing is chosen on the user's behalf.
 */
/** Each product's own reconcile, by item type — what update() runs. */
/**
 * What a preset places on this ceiling: the sets, each reconciled and given its
 * footprint, with any that would land off the grid, on another or on a blocked
 * cell left out and counted. `total` is how many the preset asked for.
 *
 * Shared by applyPreset and the carousel's previews (see PresetCarousel), so a
 * preview is exactly what a click lays down.
 */
export function presetPlacements(presetKey, room, g, brushParams, blocked = new Set(), standing = []) {
  const specs = buildPreset(presetKey, room, g, brushParams)
  // WHICH PRODUCT THE PRESET PLACES.
  //
  // This used to be the word 'baffles', three times over: defaultBaffleParams
  // for the spec, baffleCells for the footprint, and 'baffles' on the item.
  // A preset that laid clouds would have had them reconciled as baffles,
  // measured as baffles and stored as baffles -- which is why clouds could
  // not have presets at all rather than merely not having any.
  //
  // Defaulting to baffles rather than refusing: every preset carries a type
  // now, and one that does not is one written before they did.
  // The Fly designs are cards in the Fly's bar that place Pebble-drawn items
  // (`places`, lib/presets.js).
  const kind = placesOf(getPreset(presetKey))
  if (!specs.length) return { kind, items: [], skipped: 0, total: 0 }

  const items = []
  let skipped = 0
  for (const sp of specs) {
    // Through the product's own reconcile and footprint — every product has
    // presets now: tiles, Fly and Pebble as well as baffles and clouds.
    const params = kind === 'baffles'
      ? reconcile({ ...defaultBaffleParams(), ...sp.params })
      : reconcileFor(kind)(sp.params)
    const cells = productCells({ type: kind, params }, g.pitch)
    const item = { id: uid(), type: kind, cell: sp.cell, rot: sp.rot ?? 0, params, ...cells }
    const fp = footprint(item, g)
    // on another of its own, or — added to the ceiling — on one already up
    const clash = items.some((o) => overlaps(footprint(o, g), fp)) || standing.some((o) => overlaps(footprint(o, g), fp))
    if (!onGrid(fp, g) || clash || maskBlocks(fp, g, blocked)) { skipped++; continue }
    items.push(item)
  }
  return { kind, items, skipped, total: specs.length }
}

/**
 * A PRESET ADDED BESIDE WHAT IS UP: its sets moved together, as designed, to
 * the nearest place where all of them fit — on the grid, clear of the sets up
 * and of the obstructions — in 100 mm steps outward from where it was drawn,
 * or null if there is none. The clouds' compositions are all drawn for the
 * middle of the ceiling, so a second one there lands on the first: "add it
 * as another set with the existing ceiling" would otherwise add nothing.
 */
export function presetBeside(items, standing, g, blocked = new Set()) {
  const step = Math.max(1, Math.round(0.1 / g.pitch))
  const own = items.map((it) => footprint(it, g))
  const up = standing.map((o) => footprint(o, g))
  // the box, moved, for the grid's edge; then the footprint worked out where
  // it lands — a layered cloud's carries its shape's position, which a moved
  // box alone would leave behind and call clear
  const fits = (di, dj) => own.every((f) => onGrid({ ...f, i0: f.i0 + di, j0: f.j0 + dj }, g))
    && items.every((it) => {
      const fp = footprint({ ...it, cell: [it.cell[0] + di, it.cell[1] + dj] }, g)
      return !up.some((o) => overlaps(o, fp)) && !maskBlocks(fp, g, blocked)
    })
  const reach = Math.ceil(Math.max(g.cols, g.rows) / step)
  for (let r = 0; r <= reach; r++) {
    // the ring r steps out, nearest first
    const ring = []
    for (let a = -r; a <= r; a++) {
      for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r) ring.push([a, b])
    }
    ring.sort((p, q) => (p[0] ** 2 + p[1] ** 2) - (q[0] ** 2 + q[1] ** 2))
    for (const [a, b] of ring) {
      if (fits(a * step, b * step)) return items.map((it) => ({ ...it, cell: [it.cell[0] + a * step, it.cell[1] + b * step] }))
    }
  }
  return null
}

export function reconcileFor(type) {
  if (type === 'tiles') return reconcileTile
  if (type === 'fly') return reconcileFly
  if (type === 'pebble') return reconcilePebble
  if (type === 'clouds') return reconcileCloud
  return reconcile
}

export function reconcile(p, { blank = false } = {}) {
  // A WITHDRAWN TYPE — Box, Embossed: "remove box and embossed baffles
  // option" — opens as a Coloured PET Blade, the nearest product still made.
  // Box's own model file goes with it: a Blade with a `model` would read as
  // an imported model, not as the catalogue fin it now is.
  if (BAFFLE_TYPES[p.btype]?.withdrawn) {
    p = { ...p, btype: 'blade', model: null, modelName: null, sizeMm: null, shape: null }
  }
  const bt = BAFFLE_TYPES[p.btype] ?? BAFFLE_TYPES.vmt
  const next = { ...p }
  // in blank mode nothing is filled in on the user's behalf
  const fill = (value, fallback) => (blank ? null : fallback)

  // Only a model can defer to materials of its own, so only a model needs
  // telling to use the catalogue instead. A parametric fin has no such choice —
  // its finish IS the catalogue — so the flag does not exist for one.
  if (next.model && !bt.modelsFrom) next.finishAll = next.finishAll === true
  else delete next.finishAll

  if (bt.shapes) {
    if (!next.shape || !bt.shapes[next.shape]) next.shape = fill(next.shape, Object.keys(bt.shapes)[0])
  } else {
    next.shape = null
  }

  // A type drawn on another's files — VMT on Blade's — takes the file for its
  // shape, here, so a saved VMT, a preset's and the brush's all draw the same
  // way. Nothing until a shape is chosen; and if the files are not loaded,
  // nothing, and the fins are built from the catalogue as before.
  // A type with no shapes (Box) takes its type's one file, with nothing to wait for.
  if (bt.modelsFrom) {
    const m = bt.shapes
      ? (next.shape ? modelFor(modelTypeOf(next.btype), next.shape) : null)
      : modelOfType(modelTypeOf(next.btype))
    next.model = m?.id ?? null
    next.modelName = m?.name ?? null
  }

  if (!bt.thicknesses.includes(next.thickness)) next.thickness = fill(next.thickness, bt.thicknesses[0])

  // A shape sold as a RANGE of depths rather than a list of them. Its profile
  // varies along the fin and scales with the figure set, so the figure is
  // clamped to the range and rounded to its step instead of being matched
  // against options that do not exist.
  const range = depthRangeOf(next)
  if (range) {
    // A PUBLISHED TAPER SURVIVES VERBATIM. 125-225 does not sit on the taper
    // rule below — half of 225 is 112.5 — so putting it through would quietly
    // rewrite a chosen profile into a neighbouring one nobody asked for.
    //
    // Only where the shape TAPERS. Flow's one listed width IS its range, and
    // exempting that would leave '75-300' in the document where every reader
    // since has expected the number 300.
    const published = range.taper && baffleWidths(next).includes(next.width)
    if (next.width == null && blank) next.width = null
    else if (!published) {
      const w = parseWidth(next.width)
      const deepest = Math.max(w.a, w.b)
      const d = Math.min(range.max, Math.max(range.min, Math.round(deepest / range.step) * range.step))
      // A shape that TAPERS keeps two ends: see the catalogue entry. One
      // number would render it straight.
      //
      // BOTH ENDS STAY INSIDE THE RANGE. Half of a 135 mm deep end is 70,
      // which is shallower than any tapered blade is made; the range is what
      // the fin lives between, not just what may be typed into the box. The
      // cost is that a taper asked for near the bottom of the range comes out
      // shallow, and at 100 flat — which is the honest answer to asking for a
      // tapered blade 100 mm deep when the shallowest published taper is
      // 100-200.
      next.width = range.taper
        ? `${Math.max(range.min, Math.round((d * range.taper) / range.step) * range.step)}-${d}`
        : d
    }
  } else {
    // A height the shape doesn't come in — a typed one from before the heights
    // were the sheet's alone, or one a thickness or a type no longer offers —
    // opens at the NEAREST it does, by its deepest end: a 175 mm blade is a
    // 150 or a 200, not the shallowest.
    const widths = baffleWidths(next)
    if (!widths.includes(next.width)) {
      const deep = (w) => { const { a, b } = parseWidth(w); return Math.max(a, b) }
      next.width = next.width == null
        ? fill(null, widths[0])
        : widths.reduce((best, w) => (Math.abs(deep(w) - deep(next.width)) < Math.abs(deep(best) - deep(next.width)) ? w : best), widths[0])
    }
  }

  // Nearest available length, not the longest: switching type should keep the
  // set roughly the size it already was. Taking the last entry used to jump a
  // 1200 mm run to 2780 mm, which is a different product, not a correction.
  if (!bt.lengths.includes(next.length)) {
    next.length = next.length == null
      ? fill(null, bt.lengths[0])
      : bt.lengths.reduce(
        (best, L) => (Math.abs(L - next.length) < Math.abs(best - next.length) ? L : best),
        bt.lengths[0]
      )
  }

  // BAFFLE HEIGHT HAS A DEFAULT — the one dimension that does. Asked for: the
  // field was left blank once everything above it was chosen, with nothing to
  // say what a sensible answer was.
  //
  // IN ITS TURN, not before. Given only once every answer the panel asks ABOVE
  // it is in — read off the same list the panel's locks are, so the two cannot
  // disagree about when that is. Before then it stays empty and locked like any
  // other field; after, it is a choice already made that can be changed. And
  // AFTER the length block, so it is chosen against the length the set will
  // actually have.
  if (blank && next.width == null) {
    const chain = baffleRequired(next)
    const at = chain.findIndex(([k]) => k === 'width')
    if (at >= 0 && chain.slice(0, at).every(([k]) => next[k] != null)) {
      next.width = defaultBaffleHeight(next)
    }
  }

  // A model is sized BY the catalogue — from the thickness, length and width
  // just settled — rather than by free millimetre sliders of its own. Derived
  // here, after those three are known to be legal values.
  if (next.model) {
    const s = baffleSizeMm(next)
    const axis = (k) => {
      const lim = MODEL_SIZE_LIMITS[k]
      return Math.min(lim.max, Math.max(lim.min, Math.round(s[k])))
    }
    next.sizeMm = { l: axis('l'), w: axis('w'), h: axis('h') }
  } else {
    next.sizeMm = null
  }

  // A model fin takes its TYPE's finishes, as a catalogue fin does: a Blade
  // drawn on its own file is Solid Coloured PET alone, like the sheet's Blade
  // (modelFinFamilies; it had its own longer list, MODEL_FIN_FAMILIES).
  const families = next.model && !bt.modelsFrom ? modelFinFamilies(next) : bt.families
  if (!families.includes(next.family)) next.family = fill(next.family, families[0])
  // ...and a FIN's own finish in a family the set may no longer wear (a
  // Blade fin in Colour Core, a VMT fin in Concrete, from before they were
  // taken off) is taken off that fin — its other edits stay — so it wears
  // the set's again.
  if (next.finOverrides) {
    for (const [i, ov] of Object.entries(next.finOverrides)) {
      if (ov?.family && !families.includes(ov.family)) {
        const { family: _f, colour: _c, blend: _b, ...kept } = ov
        next.finOverrides = { ...next.finOverrides, [i]: kept }
      }
    }
  }

  // Signature Ombré's six invented colours, as saved before the real range
  // arrived, open in the nearest real one — the set's and any one fin's.
  if (next.family === 'signature-ombre' && OMBRE_RENAMED[next.colour]) next.colour = OMBRE_RENAMED[next.colour]
  if (next.finOverrides) {
    for (const [i, ov] of Object.entries(next.finOverrides)) {
      if (OMBRE_RENAMED[ov?.colour] && (ov.family ?? next.family) === 'signature-ombre') {
        next.finOverrides = { ...next.finOverrides, [i]: { ...ov, colour: OMBRE_RENAMED[ov.colour] } }
      }
    }
  }
  // ...and its BLEND, which every Signature Ombré set has: 30/70 unless chosen.
  // Not a question — it comes answered, like a cloud's thickness — and it is
  // not carried by a set in any other finish.
  if (next.family === 'signature-ombre') {
    next.blend = OMBRE_BLENDS.includes(next.blend) ? next.blend : OMBRE_DEFAULT_BLEND
  } else {
    delete next.blend
  }

  // A user fabric is legal in any family that accepts uploads; otherwise the
  // colour has to be a code the chosen family actually publishes, or changing
  // family would leave a swatch that renders as the fallback.
  // A catalogue type may offer only part of a family — VMT's Wood Classic is
  // the sheet's eight codes (baffleSwatches) — and a colour outside it opens
  // at the type's first.
  const isFabric = typeof next.colour === 'string' && next.colour.startsWith('fabric:')
  if (!isFabric) {
    // a model set's too: it wears its type's finishes (modelFinFamilies)
    const offered = baffleSwatches(next.btype, next.family)
    if (!offered.some((sw) => sw.code === next.colour)) {
      next.colour = blank ? null : (offered[0]?.code ?? null)
    }
  }

  // A run of one is meaningless for a fin set — a single fin is not a baffle
  // set — but it is the natural default for an imported model, which is a whole
  // object in its own right. Spacing likewise: the catalogue's 50-200 mm is
  // scaled for 25 mm fins and far too tight for a metre-wide model.
  // A borrowed model is a catalogue fin and keeps the catalogue's run.
  const lim = next.model && !bt.modelsFrom
    ? { count: [1, 24], spacing: [MODEL_SPACING.min, MODEL_SPACING.max], byDefault: [1, 200] }
    : { count: [2, 24], spacing: [50, 200], byDefault: [8, 100] }
  next.count = Math.min(lim.count[1], Math.max(lim.count[0], Math.round(next.count ?? lim.byDefault[0])))
  next.spacing = next.spacing == null && blank
    ? null
    : Math.min(lim.spacing[1], Math.max(lim.spacing[0], Math.round(next.spacing ?? lim.byDefault[1])))
  next.drop = Math.min(1.2, Math.max(0.05, next.drop ?? 0.45))
  next.finOverrides = next.finOverrides ?? {}
  return next
}

/**
 * Bring a saved obstruction mask onto the current mask pitch.
 *
 * A coarser saved square becomes the several finer ones it contains — not one,
 * which would unmask most of what somebody painted. Through a Set, because the
 * squares of two neighbouring marks overlap once they are subdivided.
 */
/**
 * The selection colour for the 3D scene, as a subscription.
 *
 * A plain function would not do: zustand selectors are granular, so a component
 * subscribed to `items` does not re-render when `theme` changes, and the
 * outline would keep the old colour until something else happened to move. This
 * subscribes to the theme itself, so a toggle repaints the scene with it.
 */
export const useAccent = () => useStore((s) => SELECT_COLOUR[s.theme])

export function rescaleMask(list, k) {
  if (k === 1) return [...list]
  const out = new Set()
  const n = Math.max(1, Math.round(k))
  for (const s of list) {
    const [i, j] = s.split(',').map(Number)
    if (!Number.isFinite(i) || !Number.isFinite(j)) continue
    const i0 = Math.round(i * k)
    const j0 = Math.round(j * k)
    for (let di = 0; di < n; di++) for (let dj = 0; dj < n; dj++) out.add(`${i0 + di},${j0 + dj}`)
  }
  return [...out]
}

// ---------------------------------------------------------------------------
// schedule / BOM — read off the saved document, never off the scene
// ---------------------------------------------------------------------------

/**
 * Quantities, grouped by what a purchase order would distinguish.
 *
 * A baffle SET is one item in the document but N fins on the invoice, so the
 * schedule expands each set through finSchedule() — including per-fin colour
 * overrides, which is exactly the case a naive count-the-items version gets
 * wrong. A tile BLOCK is the same argument one product along: it is counted
 * tile by tile, because an accent tile is its own line on an order.
 */
export function buildSchedule(items) {
  const rows = new Map()
  for (const it of items) {
    if (it.type === 'tiles') {
      const p = it.params
      const tile = p.tileMm ?? { x: 1265, z: 1289 }
      const n = (p.cols ?? 4) * (p.rows ?? 3)
      // Counted TILE BY TILE, because a block can wear more than one finish: an
      // accent tile is a different line on an order, not a footnote to the
      // block's. A block with no edits still collapses to one row, because every
      // tile then resolves to the same pair.
      for (let i = 0; i < n; i++) {
        const f = tileFinishOf(p, i)
        // The FACING, whichever kind this range has: a veneer code and a
        // perforation, or a fabric key. Both are in the key so a block of two
        // fabrics is two lines, the same as a block with an accent veneer.
        // The print's turn too: it is how the tile goes in, so a ceiling of
        // turned and unturned tiles is two lines for whoever lays them.
        const turn = tileFaceTurn(p)
        const k = ['tile', p.ttype, p.size, p.thickness, f.wood, f.perforation, f.textile,
          f.pattern, turn, tile.x, tile.z].join('|')
        const row = rows.get(k) ?? {
          key: k,
          members: [],
          name: 'Ceiling tile',
          model: null,
          // The board, in millimetres. It changes nothing on screen and
          // everything on an order, which is the whole reason it is asked for.
          thickness: p.thickness ?? null,
          lengthMm: Math.round(tile.x),
          depthMm: Math.round(tile.z),
          // The tile range is its own — its codes are not in COLOUR_FAMILIES, so
          // the row carries its own label rather than being looked up against a
          // family that has never heard of WD-NC-33.
          family: null,
          // A fabric-faced tile is scheduled by its fabric key — FB1_Blue_2 is
          // what you would order — and a veneer one by its panel code.
          // A printed tile is ordered by its ARTWORK CODE — CT2-NC-03 is what
          // goes on the order, the way FB1_Blue_2 does for a fabric and
          // WD-NC-13 for a veneer.
          colour: f.pattern ?? f.textile ?? f.wood,
          // The PANEL SIZE leads the finish, not the name. The name is followed
          // by the tile's own dimensions, so "Ceiling tile 600×600 / 1265×1289"
          // read as a contradiction — the 1265 is the tile in the model, the 600
          // is the panel facing it, and they are two different measurements.
          //
          // And the facing is whichever kind this range HAS. A fabric tile names
          // its panel key and nothing else — there is no perforation to add —
          // and without that it scheduled as a bare "600×600", which names the
          // size twice and the finish not at all.
          // A quarter of a set is named as well as coded — "Pattern 1 · A" is
          // how the picker shows it, and an order line that only said
          // CT5-NC-01_3 could not be matched back to the panel that was picked.
          // The size as it is SAID — 600×1200, short side first — not the key.
          finishLabel: [TILE_SIZES[p.size]?.label.replace(/ /g, ''), tileFacing(f),
            patternPanelName(tileTypeOf(p.ttype)?.family, f.pattern),
            turn ? `turned ${turn}°` : null].filter(Boolean).join(' · ') || '—',
          // The facing alone, as it is ordered — what the hover chip names.
          code: tileFacing(f),
          // The panel's own picture, for a swatch that shows it: the artwork of
          // a printed tile, the veneer of a wood one. A FILE, not an image — the
          // picture is made in the browser (lib/tileThumbs), and this is data.
          face: f.pattern
            ? { file: patternOf(tileTypeOf(p.ttype)?.family, f.pattern)?.file ?? null, printed: true }
            : f.wood ? { file: woodOf(p.size, f.wood)?.file ?? null, printed: false } : null,
          qty: 0,
          unitRunM: 0, // a tile has no run; that is a baffle's measurement
        }
        row.qty += 1
        row.members.push({ id: it.id, part: i })
        rows.set(k, row)
      }
      continue
    }
    // One Fly per item, as placed. Its face is the WINGS, not its footprint:
    // four wings are 456 x 585 mm each, so a Fly 4 is 1.07 m² of felt inside a
    // 1.28 m² plan and a Fly 8 twice that. Ordering by footprint would under-
    // count the cloth by a fifth.
    // A FLY OF MIXED WINGS is still one Fly, its wings counted by colour —
    // "same like pebble". Flys mixed alike share a line.
    if (it.type === 'fly') {
      const p = it.params
      const e = flyExtent(p)
      const mix = flyMix(p)
      const mixed = mix.length > 1
      // A PRESET is named on its line, its textures counted under it, as the
      // Pebble's are: "Fly 8 · Sage & Slate". See lib/flyPresets.js.
      const preset = flyPresetFor(p.preset)
      // A mirrored single fly is a different part from the plain one: its own line.
      const k = ['fly', p.size, p.mirrored ? 'mirrored' : '', p.family, p.colour, mixed ? mix.map((m) => `${m.colour}:${m.n}`).join(',') : '', preset?.id ?? ''].join('|')
      const row = rows.get(k) ?? {
        ...(mixed ? {
          mix,
          finishLabel: mix.map((m) => `${m.n} ${getSwatch(p.family ?? 'designer-textiles', m.colour)?.label ?? m.colour}`).join(', '),
        } : {}),
        ...(preset ? { preset: preset.id } : {}),
        key: k,
        members: [],
        name: preset ? `${flyName(p.size ?? '?')} · ${preset.name}` : flyName(p.size ?? '?', !!p.mirrored),
        model: null,
        thickness: null,
        lengthMm: Math.round(e.length * 1000),
        depthMm: Math.round(e.width * 1000),
        family: p.family ?? 'designer-textiles',
        colour: p.colour,
        code: designCode(p.family ?? 'designer-textiles', p.colour),
        qty: 0,
        unitRunM: 0,
      }
      row.qty += 1
      row.members.push({ id: it.id, part: null })
      rows.set(k, row)
      continue
    }
    // One Pebble per item, as placed — the eight pebbles and their frame are
    // one unit, ordered as one, the way a Fly is. Its line is the colour.
    //
    // A PEBBLE OF MIXED COLOURS is still one Pebble — decided with the user —
    // with its pebbles counted by colour: "5 Teal, 3 Navy". Pebbles mixed the
    // same way share a line; a different mix is a different line, because it
    // is a different thing to make.
    if (it.type === 'pebble') {
      const p = it.params
      const e = pebbleExtent(p)
      const mix = pebbleMix(p)
      const mixed = mix.length > 1
      // A PRESET is named on its line, its textures counted under it as any
      // mix is — "Pebble · Sage & Slate", "2 FB-PT-58, …" — decided with the
      // user, so a preset Pebble is still something that can be ordered. A
      // Flower's is named for the Flower — "Flower · Pale Blue" — and, in one
      // fabric, is that fabric's line as a one-colour Pebble is.
      const preset = pebblePresetFor(p.preset)
      const k = ['pebble', p.model, p.family, p.colour, mixed ? mix.map((m) => `${m.colour}:${m.n}`).join(',') : '', preset?.id ?? ''].join('|')
      const row = rows.get(k) ?? {
        ...(mixed ? {
          mix,
          finishLabel: mix.map((m) => `${m.n} ${getSwatch(p.family ?? 'pet-solid', m.colour)?.label ?? m.colour}`).join(', '),
        } : {}),
        ...(preset ? { preset: preset.id } : {}),
        key: k,
        members: [],
        name: preset ? presetLabel(preset) : 'Pebble',
        model: null,
        thickness: null,
        lengthMm: Math.round(e.length * 1000),
        depthMm: Math.round(e.width * 1000),
        family: p.family ?? 'pet-solid',
        colour: p.colour,
        code: designCode(p.family ?? 'pet-solid', p.colour),
        qty: 0,
        unitRunM: 0,
      }
      row.qty += 1
      row.members.push({ id: it.id, part: null })
      rows.set(k, row)
      continue
    }
    // One cloud per item, as placed. Its face is the panel, one side of it.
    if (it.type === 'clouds') {
      const p = it.params
      const e = cloudExtent(p)
      const k = ['cloud', p.shape, p.size, p.thickness, p.family, p.colour].join('|')
      const row = rows.get(k) ?? {
        key: k,
        members: [],
        name: `${(p.shape ?? '?')[0].toUpperCase()}${(p.shape ?? '?').slice(1)} cloud`,
        model: null,
        // The product's thickness, not the model's. See CLOUD_THICKNESSES.
        thickness: p.thickness ?? null,
        lengthMm: Math.round(e.length * 1000),
        depthMm: Math.round(e.width * 1000),
        // The family it actually wears, not a constant: a cloud can be a solid
        // colour or a photographed fabric, and they are different order lines.
        family: p.family ?? 'cloud-solid',
        colour: p.colour,
        code: designCode(p.family ?? 'cloud-solid', p.colour),
        qty: 0,
        unitRunM: 0,
      }
      row.qty += 1
      row.members.push({ id: it.id, part: null })
      rows.set(k, row)
      continue
    }
    if (it.type === 'baffles') {
      for (const fin of finSchedule(it.params)) {
        // `model` is part of the key: two different models scaled to the same
        // size are not the same line on an order.
        const k = [fin.model, fin.btype, fin.shape, fin.thickness,
          fin.lengthMm, fin.depthMm, fin.family, fin.colour, fin.blend ?? ''].join('|')
        const row = rows.get(k) ?? {
          key: k,
          members: [],
          name: baffleLabel(fin),
          model: fin.model ?? null,
          thickness: fin.thickness,
          lengthMm: fin.lengthMm,
          depthMm: fin.depthMm,
          family: fin.family,
          colour: fin.colour,
          blend: fin.blend ?? null,
          // "BL-02 · 30/70": a Signature Ombré is ordered by its blend too
          code: fin.blend ? `${designCode(fin.family, fin.colour)} · ${blendLabel(fin.blend)}` : designCode(fin.family, fin.colour),
          qty: 0,
          unitRunM: fin.lengthMm * MM,
        }
        row.qty += 1
        row.members.push({ id: it.id, part: fin.index })
        rows.set(k, row)
      }
    }
  }
  const list = [...rows.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.lengthMm - b.lengthMm || a.depthMm - b.depthMm
  )
  return {
    rows: list,
    totalQty: list.reduce((n, r) => n + r.qty, 0),
    totalRunM: list.reduce((n, r) => n + r.qty * r.unitRunM, 0),
  }
}

/**
 * The schedule again, broken down by group — a section per zone.
 *
 * This is most of why grouping is worth having. The three verbs are editing
 * convenience; a schedule that says "Zone A, 24 baffles / Zone B, 40 tiles" is
 * the thing a client asks for, and buildSchedule on its own merges the whole
 * ceiling into one list where a zone cannot be seen.
 *
 * Each section is a whole schedule of its own, built by the same function, so a
 * section totals exactly what that zone totals and the sections add up to the
 * ceiling. Anything ungrouped comes last, under its own heading rather than
 * being hidden or silently folded into the first zone.
 *
 * Returns null when there are no groups at all — the caller then shows the flat
 * schedule rather than one section called "Ungrouped" holding everything.
 */
/**
 * What the lit BOM line covers, per item: 'all' for a whole set, or the tile or
 * fin indexes inside it. A Map from item id, empty when nothing is lit.
 *
 * Cached on (items, key), so every set on the ceiling can ask for its own entry
 * on every render and get the SAME array back — which is what lets a store
 * selector return it without re-rendering every set on every change.
 */
let litCache = { items: null, key: null, map: new Map() }
/**
 * THE CHIPS OVER THE CANVAS: the schedule's lines — except a Pebble's, which
 * are counted by the PEBBLE, by colour. Decided with the user with the per-
 * pebble colours: the schedule keeps one Pebble to a line, and the chips count
 * pebbles by colour, so a Pebble of five Teal and three Navy is two chips, ×5
 * and ×3 — the way a baffle run's chip counts its fins and a tile block's its
 * tiles — and lighting one lights exactly those pebbles. Pebbles of every mix
 * are pooled by colour, where the first Pebble line stood.
 */
export function bomChips(items) {
  const byId = new Map(items.map((i) => [i.id, i]))
  const out = []
  // A Pebble counted by the pebble, and a Fly by the wing — "same like
  // pebble" — each by colour, a chip per colour.
  const parts = {
    pebble: { prefix: 'pebble|', key: 'pebbles', count: pebbleCountOf, at: pebbleColourAt },
    fly: { prefix: 'fly|', key: 'wings', count: flyWingCountOf, at: flyColourAt },
  }
  const chips = {}
  for (const row of buildSchedule(items).rows) {
    const kind = Object.keys(parts).find((t) => row.key.startsWith(parts[t].prefix))
    if (!kind) { out.push(row); continue }
    const how = parts[kind]
    if (!chips[kind]) { chips[kind] = new Map(); out.push(chips[kind]) }
    for (const m of row.members) {
      const p = byId.get(m.id)?.params
      if (!p) continue
      for (let i = 0; i < how.count(p); i++) {
        const c = how.at(p, i)
        // A Fly's size is in its wings' chip: a Fly 4's wing is a Fly 4's.
        const k = `${how.key}|${kind === 'fly' ? `${p.size}|` : ''}${row.family}|${c}`
        const chip = chips[kind].get(k) ?? {
          ...row, key: k, colour: c, code: designCode(row.family, c),
          finishLabel: undefined, mix: undefined, qty: 0, members: [], unit: how.key,
        }
        chip.qty += 1
        chip.members.push({ id: m.id, part: i })
        chips[kind].set(k, chip)
      }
    }
  }
  // The pebbles' and the wings' chips commonest first, as the schedule reads a mix.
  return out.flatMap((r) => (r instanceof Map
    ? [...r.values()].sort((a, b) => b.qty - a.qty || String(a.colour).localeCompare(String(b.colour)))
    : [r]))
}

export function bomHighlightOf(items, key) {
  if (litCache.items === items && litCache.key === key) return litCache.map
  const map = new Map()
  // A schedule line, or a chip that is not one — a Pebble's colour, counted
  // by the pebble.
  const row = key == null ? null
    : buildSchedule(items).rows.find((r) => r.key === key) ?? bomChips(items).find((r) => r.key === key) ?? null
  for (const m of row?.members ?? []) {
    if (m.part == null) { map.set(m.id, 'all'); continue }
    const had = map.get(m.id)
    if (had === 'all') continue
    map.set(m.id, [...(had ?? []), m.part])
  }
  litCache = { items, key, map }
  return map
}

export function scheduleByGroup(items, groups) {
  if (!groups?.length) return null
  const sections = []
  for (const gr of groups) {
    const mine = items.filter((i) => i.groupId === gr.id)
    if (!mine.length) continue
    sections.push({ id: gr.id, name: gr.name, items: mine.length,
      coveredM2: coveredArea(mine), schedule: buildSchedule(mine) })
  }
  const loose = items.filter((i) => !i.groupId || !groups.some((gr) => gr.id === i.groupId))
  if (loose.length) {
    sections.push({ id: null, name: 'Ungrouped', items: loose.length,
      coveredM2: coveredArea(loose), schedule: buildSchedule(loose) })
  }
  return sections.length ? sections : null
}

/**
 * What one item measures on the ceiling, in metres.
 *
 * One switch over the four products, so nothing downstream has to repeat it.
 * Each product's own extent function is the authority on its size — the same
 * ones the footprint, the overlap test and the renderer read, so an item's
 * reported area and the space it actually reserves cannot disagree.
 */
export function itemExtent(it) {
  if (it?.type === 'tiles') return tileBlockExtent(it.params)
  if (it?.type === 'clouds') return cloudExtent(it.params)
  if (it?.type === 'fly') return flyExtent(it.params)
  if (it?.type === 'pebble') return pebbleExtent(it.params)
  if (it?.type === 'baffles') return baffleExtent(it.params)
  return null
}

/**
 * How much ceiling ONE item takes, in square metres, seen from below.
 *
 * THE RECTANGLE IT OCCUPIES, not the material inside it. A run of fins is
 * mostly gap — eight 25 mm fins 100 mm apart are 0.36 m² of fin inside the
 * 1.62 m² the run spreads over — and a triangular cloud fills a little over
 * half its box. What the layout has actually spent is the zone: nothing else
 * can be placed there, which is the question "how much of my ceiling is this
 * taking" is asking.
 */
export function itemArea(it) {
  const e = itemExtent(it)
  return e ? e.length * e.width : 0
}

/**
 * How much ceiling the layout covers, in square metres.
 *
 * The sum of the same per-item number the selection shows, so the parts add up
 * to the whole by construction rather than by two functions agreeing. Items
 * cannot overlap — placement refuses it, and so does a per-fin resize that
 * would grow a set into its neighbour — so nothing here is counted twice.
 */
export function coveredArea(items) {
  return items.reduce((sum, it) => sum + itemArea(it), 0)
}

// A dev handle on the running store, so the app can be asked what it holds
// without a component in the way. A dynamic import from the console gets a
// different module instance under Vite, which is why this exists at all.
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__ceiling = useStore
