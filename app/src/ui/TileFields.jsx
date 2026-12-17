// What a block of ceiling tiles is made of, in the client's order: how many
// tiles (X x Y), the grid type and its colour, the tile size, the board, and
// then the range — with that range's own face (veneer and perforation, artwork,
// fabric) directly under it. The ceiling's dimensions come before all of it, in
// the panel above this one.
//
// The grid and the size are MODEL choices, not finishes: the 15 and 24 mm
// Exposed T Grids and the 15 mm Shadow Line Grid, each at 600 x 600 and
// 600 x 1200. The range comes last, so a
// range not made in the size or board already chosen is greyed out on the list
// rather than the answer above it being taken back.

import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Field, Choice, Note, Select, Stepper, LockedBlock, InfoToggle, SWATCHES, SWATCH, WIDE_SWATCHES, WIDE_SWATCH, StepsContext } from './bits.jsx'
import {
  TILE_SIZES, woodsFor, perforationsFor, drawnPanelMm,
  tileTypeOf, tileGridsFor, tileModelFor, TILE_FIELD, TILE_FILL_MAX, gridLabel, tileCountAllowed, tileCountRule, tileCountRuleText,
  tileCountOk, tileCountWhy, reconcileTile, tilesOnCeiling, DEFAULT_TILE_SIZE,
  tileQuantity, tileBatch, tileAspect, TILE_QUANTITY_MAX, TILE_COUNT_RULES, tileFirstBlock,
  tileIsFabric, tileIsPattern, tileIsPerforated, patternsFor, PATTERN_TEX, PHOTO_FAMILIES,
  tileTypesOffered, tileRequired, tileSizesOffered, tileThicknessesOffered, tileRangeMisfit, tileRangeWithdrawn,
  tileBrushRequired, tileCategoriesOffered, tileCategoryMisfit, tileCategoryLabel, tileCategoryOf, arteFamiliesOffered,
  isArteFamily, ARTE,
  GRID_COLOURS, GRID_CAVEAT, gridColoursFor,
  patternSets, patternSetOf, patternPanelName, SET_LETTERS,
  patternStyles, patternsInStyle, patternOf,
} from '../lib/tiles.js'
import { gateOf } from '../lib/gate.js'
import { useStore } from '../lib/store.js'
import { warmThumbs, thumbFor, subscribeThumbs, thumbVersion, previewUrl } from '../lib/tileThumbs.js'
import TextileColourPicker from './TextileColourPicker.jsx'
import TileRangeViewer from './TileRangeViewer.jsx'
import FillButtons from './FillButtons.jsx'
import TablePicker from './TablePicker.jsx'
import { xyInfo, pickerSpan } from '../lib/xy.js'

export function useThumbs(files, dir = undefined) {
  useEffect(() => { warmThumbs(files, dir) }, [files.join('|'), dir]) // eslint-disable-line react-hooks/exhaustive-deps
  return useSyncExternalStore(subscribeThumbs, thumbVersion, thumbVersion)
}

/**
 * A row of panels to choose from.
 *
 * The chip shows the panel itself once its picture has been made — see
 * lib/tileThumbs.js, which is doing that one file at a time in the background.
 * Until then it shows the code, which is what the specification actually
 * carries, so the control is usable from the first frame rather than being a
 * row of empty squares.
 *
 * The chip carries the panel's own PROPORTIONS: a 1200 x 600 panel is a 2:1
 * chip. Two sizes of the same code drawn at the same shape would be two chips
 * claiming to be the same thing.
 */
export function PanelGrid({ label, hint, panels, value, onChange, empty, wide, art = false, locked = null,
  dir = undefined }) {
  // A SQUARE chip is a colour swatch like any other, five to a row; a 2:1
  // chip is three to a row at 2:1 (see SWATCHES and WIDE_SWATCHES). It was
  // 74 x 36 px, and kept that size once; then "make all of them larger".
  //
  // ARTWORK is square and three to a row: a printed tile's picture is a
  // 595 x 595 square, and a 2:1 chip cut its top and bottom off — asked for as
  // "in ceiling tiles, artwork, the thumb should be square, not rectangle".
  // Three to a row rather than a swatch's five, so a design is as large as it
  // was wide, and can still be told from the next.
  const chip = wide && !art ? WIDE_SWATCH : SWATCH
  const row = wide || art ? WIDE_SWATCHES : SWATCHES

  // LOCKED IS NOT EMPTY, and the difference matters because `empty` says to go
  // and run the manifest. The panels for a size nobody has chosen are not
  // missing; they are not knowable yet. Reporting a fault there would send
  // somebody off to rebuild a manifest that is perfectly correct.
  //
  // The placeholders are so the field keeps its own shape while it waits — a
  // bare label over nothing reads as a row that failed to load.
  if (locked) {
    return (
      <Field label={label} locked={locked}>
        <div className={row}>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className={`${chip} rounded-md bg-fill ring-1 ring-line`} />
          ))}
        </div>
      </Field>
    )
  }

  if (!panels.length) return <Field label={label}><Note tone="warn">{empty}</Note></Field>

  return (
    <Field label={label} hint={hint}>
      <div className={row}>
        {panels.map((p) => {
          const src = thumbFor(p.file, dir)
          return (
            <button
              key={p.code}
              type="button"
              title={p.title ?? p.code}
              // the zoom on hover shows the built preview, sharper than this thumb
              data-zoom-src={previewUrl(p.file, dir) ?? undefined}
              onClick={() => onChange(p.code)}
              className={`overflow-hidden rounded-md ring-offset-2 ring-offset-surface transition ${chip} ${
                value === p.code ? 'ring-2 ring-accent' : 'ring-1 ring-line'
              }`}
              style={src
                ? { backgroundImage: `url(${src})`, backgroundSize: 'cover' }
                : { background: '#4a5058' }}
            >
              {!src && (
                <span className="block text-[8px] leading-tight text-txt-2">
                  {(p.title ?? p.code).replace(/^[A-Z]+-[A-Z]+-/, '')}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Field>
  )
}

/**
 * A family whose faces come in STYLES — Univic Strip: Square, Single Groove,
 * Double Groove, Double Square, each in sixteen colours — picked the way it was
 * agreed: the Style, then the Colour.
 *
 * One code still carries both ("Single Groove · Alpine Frost"), so nothing
 * downstream learns a second field. The style chosen before any colour is
 * held here until a colour makes it a code. Changing the style keeps the
 * colour where that style has it.
 *
 * The Style is a TEXT DROPDOWN, as asked ("style should be text dropdown"):
 * four names read faster than four pictures of slats, and the pictures are
 * where they help — the colours.
 */
export function StripPicker({ family, value, onChange, locked = null, hint = null }) {
  const styles = patternStyles(family)
  const chosen = patternOf(family, value)
  const [picked, setPicked] = useState(chosen?.style ?? null)
  useEffect(() => { if (chosen?.style) setPicked(chosen.style) }, [chosen?.style])
  const style = chosen?.style ?? picked
  const colours = style
    ? patternsInStyle(family, style).map((t) => ({ code: t.code, title: t.colour, file: t.file }))
    : []
  const pickStyle = (st) => {
    setPicked(st)
    const same = chosen && patternsInStyle(family, st).find((t) => t.colour === chosen.colour)
    if (same) onChange(same.code)
  }
  return (
    <div className="space-y-3" data-strip-picker>
      <Field label="Style" locked={locked} summary={style ?? null}>
        {styles.length ? (
          <div data-strip-style>
            <Select
              value={style ?? ''}
              options={[
                // shown while no style is chosen — never offered as a row
                { value: '', label: 'Choose a style…', disabled: true },
                ...styles.map((st) => ({ value: st, label: st })),
              ]}
              onChange={pickStyle}
            />
          </div>
        ) : (
          <Note tone="warn">No panels in {family} — run npm run manifest.</Note>
        )}
      </Field>
      <PanelGrid
        label="Colour"
        hint={hint ?? chosen?.colour ?? '—'}
        panels={colours}
        value={value}
        onChange={onChange}
        empty="No colours in this style."
        wide
        dir={PATTERN_TEX}
        // The LABEL of what it waits for — Field says 'Choose style first'.
        locked={locked ?? (style ? null : 'Style')}
      />
    </div>
  )
}

/**
 * A family supplied in SETS — Floral — shown the way it is laid.
 *
 * Each design is its four panels in a square, A B over C D, with a small gap
 * so they read as four things that can be picked one at a time. Under each
 * square, "Use all 4" takes the whole set; while the pointer is on that button
 * the gaps close and the four slide together into the pattern they make, which
 * is the answer to "what does all four mean" before anybody clicks it. A set
 * that IS the choice stays joined.
 *
 * `whole` false leaves the buttons off — a single tile can only wear one panel.
 * Anything in the family that is not part of a set is offered after the sets,
 * as ordinary chips.
 */
export function PatternSetPicker({ family, value, setValue = null, onPick, onPickSet,
  label = 'Pattern', hint, locked = null, whole = true }) {
  const [joining, setJoining] = useState(null)
  // Its own pictures, warmed and subscribed to here: in a single tile's editor
  // nothing else on screen has asked for them.
  useThumbs(patternsFor(family).map((x) => x.file), PATTERN_TEX)
  const sets = patternSets(family)
  const inSets = new Set(sets.flatMap((s) => s.panels.map((x) => x.code)))
  const loose = patternsFor(family).filter((t) => !inSets.has(t.code))

  if (locked) {
    return <PanelGrid label={label} panels={[]} locked={locked} art />
  }

  return (
    <Field label={label} hint={hint}>
      {/* TWO SETS TO A ROW, so each of a set's four panels is about 60 px.
          Three to a row made them about 40 — the smallest thumbnails left
          once the swatches grew ("make all of them larger"). */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        {sets.map((set) => {
          const chosen = setValue === set.id
          const joined = chosen || joining === set.id
          return (
            <div key={set.id} data-pattern-set={set.id} className="flex min-w-0 flex-col gap-1">
              <span className="truncate text-[10px] font-medium text-txt-2" title={set.id}>{set.name}</span>
              <div
                data-joined={joined ? 'true' : 'false'}
                className={`grid grid-cols-2 rounded-[3px] transition-[gap,box-shadow] duration-300 ease-out ${
                  joined ? 'gap-0' : 'gap-1'
                } ${chosen ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`}
              >
                {set.panels.map((panel, q) => {
                  const src = thumbFor(panel.file, PATTERN_TEX)
                  const picked = !setValue && value === panel.code
                  return (
                    <button
                      key={panel.code}
                      type="button"
                      title={`${set.name} · ${SET_LETTERS[q]} — ${panel.code}`}
                      aria-label={`${set.name} · ${SET_LETTERS[q]}`}
                      aria-pressed={picked}
                      onClick={() => onPick(panel.code)}
                      // zoomed in on hover, at its built preview (SwatchZoom)
                      data-zoom-src={previewUrl(panel.file, PATTERN_TEX) ?? undefined}
                      className={`swatch-zoom relative aspect-square overflow-hidden transition-all duration-300 ease-out ${
                        joined ? 'rounded-none' : 'rounded-[3px]'
                      } ${picked ? 'z-10 ring-2 ring-accent' : joined ? '' : 'ring-1 ring-line'}`}
                      style={src
                        ? { backgroundImage: `url(${src})`, backgroundSize: 'cover' }
                        : { background: '#4a5058' }}
                    >
                      {/* The letter goes when they join: on the pattern it
                          would be a mark on the artwork. */}
                      <span className={`absolute left-0.5 top-0.5 rounded-sm bg-surface/70 px-0.5 text-[8px] font-semibold leading-tight text-txt transition-opacity duration-200 ${
                        joined ? 'opacity-0' : 'opacity-100'
                      }`}>
                        {SET_LETTERS[q]}
                      </span>
                    </button>
                  )
                })}
              </div>
              {whole && (
                <button
                  type="button"
                  data-use-all={set.id}
                  aria-pressed={chosen}
                  onPointerEnter={() => setJoining(set.id)}
                  onPointerLeave={() => setJoining(null)}
                  onFocus={() => setJoining(set.id)}
                  onBlur={() => setJoining(null)}
                  onClick={() => onPickSet(set.id)}
                  className={`h-6 rounded text-[10px] font-medium transition-colors ${
                    chosen ? 'bg-accent text-on-accent' : 'bg-fill text-txt-2 hover:bg-fill-2 hover:text-txt'
                  }`}
                >
                  {chosen ? 'All 4 — chosen' : 'Use all 4'}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {loose.length > 0 && (
        <div className={`mt-3 ${WIDE_SWATCHES}`}>
          {loose.map((t) => {
            const src = thumbFor(t.file, PATTERN_TEX)
            return (
              <button
                key={t.code}
                type="button"
                title={t.code}
                data-zoom-src={previewUrl(t.file, PATTERN_TEX) ?? undefined}
                onClick={() => onPick(t.code)}
                // Square, as the artwork is — see PanelGrid.
                className={`${SWATCH} overflow-hidden ${
                  !setValue && value === t.code ? 'ring-2 ring-accent' : 'ring-1 ring-line'
                }`}
                style={src ? { backgroundImage: `url(${src})`, backgroundSize: 'cover' } : { background: '#4a5058' }}
              />
            )
          })}
        </div>
      )}
    </Field>
  )
}

/**
 * The Range list for a spec — Wood Classic and Perforation, then the printed
 * ranges under a caption — shared with the one-tile editor (TileEditor),
 * which offers a single tile the same list.
 */
export function tileRangeOptions(p) {
  // (the one tile's list — see TileEditor — named as the block's field is)
  // A range not made in the size or board already chosen is greyed out with
  // the reason beside it — "600 × 600 only" — rather than hidden: the list
  // stays the same list, and says why a row cannot be had.
  const rangeOption = (t) => {
    const note = tileRangeMisfit(t.id, { size: p.size, thickness: p.thickness })
    return { value: t.id, label: t.label, disabled: !!note, ...(note ? { note } : {}) }
  }
  // EVERY RANGE IN ONE LIST, UNDER THE FOUR MAIN RANGES — "all the other
  // textures come under arte": Arte's collections under an Arte caption, then
  // Wood Classics, Wood Perforations and Nest. One tile's own Range (TileEditor)
  // picks the range itself in one go; the block's form asks the main range and
  // then Arte's collection (TileFields).
  const arte = arteFamiliesOffered()
  const others = tileCategoriesOffered().filter((c) => c.id !== ARTE)
  const offered = tileTypesOffered()
  return [
    { value: '', label: 'Choose a print series…', disabled: true },
    ...(arte.length ? [{ value: '__arte', label: '— Arte —', disabled: true }] : []),
    ...arte.map(rangeOption),
    ...(arte.length && others.length ? [{ value: '__ranges', label: '— ranges —', disabled: true }] : []),
    ...others.map((c) => rangeOption(offered.find((t) => t.id === c.id))),
    // A block saved in a range since withdrawn (Univic Strip) still
    // shows what it is, greyed and not pickable, rather than a list
    // that has lost its value.
    ...(p.ttype != null && tileRangeWithdrawn(p.ttype)
      ? [{ value: p.ttype, label: tileTypeOf(p.ttype).label, disabled: true, note: 'no longer offered' }]
      : []),
  ]
}

/**
 * The block's Range: THE FOUR MAIN RANGES — Arte, Wood Classics, Wood
 * Perforations and Nest. Arte asks its collection next (the Arte collection
 * field). A main range not made in the size or board chosen is greyed out with
 * the reason, as a range is; Arte while any of its collections can be had.
 */
export function tileCategoryOptions(p) {
  const fit = { size: p.size, thickness: p.thickness }
  const category = p.category ?? tileCategoryOf(p.ttype)
  return [
    { value: '', label: 'Choose a print series…', disabled: true },
    ...tileCategoriesOffered().map((c) => {
      const note = tileCategoryMisfit(c.id, fit)
      return { value: c.id, label: c.label, disabled: !!note, ...(note ? { note } : {}) }
    }),
    // a block saved in a range since withdrawn (Univic Strip) still shows what it is
    ...(p.ttype != null && tileRangeWithdrawn(p.ttype) && category === p.ttype
      ? [{ value: p.ttype, label: tileTypeOf(p.ttype).label, disabled: true, note: 'no longer offered' }]
      : []),
  ]
}

/** Arte's collections: Artwork, Arabic, Heritage, Ornamental, Floral, Embossed. */
export function arteCollectionOptions(p) {
  return [
    { value: '', label: 'Choose a collection…', disabled: true },
    ...arteFamiliesOffered().map((t) => {
      const note = tileRangeMisfit(t.id, { size: p.size, thickness: p.thickness })
      return { value: t.id, label: t.label, disabled: !!note, ...(note ? { note } : {}) }
    }),
  ]
}

/**
 * `brush` is the sidebar's copy, where the fills are offered — see FillButtons.
 *
 * `printOnly`: the editor's copy — THE RANGE AND THE PRINT: first "users
 * should only be able to edit the print in a ceiling tile, nothing else, in
 * editing modal", then "we should be able to change the range too here". The
 * VMT Print Series, Arte's collection and the face — the pattern, the veneer
 * and perforation, the fabric — and not the size, quantity, X × Y, grid or
 * thickness, which are the sidebar's to choose before placing.
 */
export default function TileFields({ params: p, onChange, brush = false, printOnly = false }) {
  // Asked BEFORE the range, so not the range's sizes: every size some range is
  // made in. A range that is not made in the one chosen says so on the range.
  const sizes = tileSizesOffered()
  const woods = p.size ? woodsFor(p.size) : []
  // Only the Perforation range lays one over the veneer; Wood Classic is the
  // veneer alone and is not asked.
  const perforated = tileIsPerforated(p)
  const perfs = perforated && p.size ? perforationsFor(p.size) : []
  const printed = tileIsPattern(p)
  const family = tileTypeOf(p.ttype)?.family ?? null
  const patterns = family ? patternsFor(family) : []

  useThumbs([...woods, ...perfs].map((x) => x.file))
  // The printed families live a folder up from Wood Classic's, so they are
  // warmed under their own root. Both end up in the one cache, keyed by the
  // full path — see lib/tileThumbs.
  useThumbs(patterns.map((x) => x.file), PATTERN_TEX)

  // Only a range that resolves its model BY (size, grid) has a grid to choose.
  // Temp and Univic Strip each name one file, so the control would be inert —
  // which is worse than absent, because an inert control looks broken.
  // Every grid the MODELS are made in, not the chosen size's: the grid is asked
  // before the size now, and every size comes in every grid.
  const asksGrid = !tileTypeOf(p.ttype).model
  const grids = asksGrid ? tileGridsFor(null) : []
  const model = tileModelFor(p)
  // A file holding ONE tile is repeated into a field, and how many is the
  // user's to say. A file that is already a block is not offered the control,
  // because repeating it would be repeating a ceiling.
  const field = !!model && (model.tilesInFile ?? 1) === 1
  const nx = p.cols ?? TILE_FIELD.default
  const nz = p.rows ?? TILE_FIELD.default
  // HOW MANY, counted on the whole ceiling by size (tileCountRule): a block in
  // fours, and the ceiling's 600 x 600 tiles 8 at least — so the first block
  // of them is 8 or more, and a 2 x 2 comes once 8 are up; 600 x 1200 4 at
  // least. Every range, printed too. On the brush a count that may not go up
  // yet stands, with a note, and Place stays faded until it may
  // (tileMissingFields). On a placed block only the fours are held — a smaller
  // block may take the total under the minimum, and the reminder says so
  // (TileMinimum); a count not in its multiples is refused, with a note.
  const rule = tileCountRule(p)
  const onCeiling = useStore((s) => tilesOnCeiling(s.items, p.size ?? DEFAULT_TILE_SIZE))
  // THE QUANTITY, on the brush: the order's total of this size, laid in these
  // X x Y blocks until it is reached, and no block past it (tileQuantity).
  // ASKED, not given — "when i select a size, the quantity and tiles xy
  // fields are coming pre filled, we dont want that": null until chosen, and
  // so is the X x Y (tileBrushRequired)
  // How many to place NOW — a batch, counted from the tiles up when it was
  // set — held so the ceiling's total with it may be (tileBatch): "even if
  // there are 40 on ceiling, u can still place lesser quantities, it should
  // just be that the total should be eligible".
  const batch = tileBatch(p, onCeiling)
  const quantity = batch?.quantity ?? null
  const left = batch?.left ?? 0
  // the least that may go up now, and the step: 8 on an empty ceiling, 8 with
  // 40 of 600 x 600 up, 4 with 40 of 600 x 1200, 1 with 7 of 600 x 600
  const firstNow = tileFirstBlock(rule, onCeiling)
  // all placed: the same number again, from here
  const again = quantity == null ? null : tileQuantity(quantity, p.size ?? DEFAULT_TILE_SIZE, onCeiling)
  const xyChosen = p.cols != null && p.rows != null
  const countOk = tileCountAllowed(nx * nz, rule, onCeiling) && (!brush || nx * nz <= left)
  const [refused, setRefused] = useState(null)
  const setCount = (patch) => {
    const n = (patch.cols ?? nx) * (patch.rows ?? nz)
    if (!brush && !tileCountAllowed(n, rule, Infinity)) { setRefused(tileCountWhy({ ...p, ...patch }, Infinity)); return }
    setRefused(null)
    setSpecRefused(null)
    onChange(patch)
  }
  // So is a SIZE OR RANGE that would leave a placed block a count not in its multiples
  // for its new size. Judged on the spec as it would reconcile: a size can
  // drop a range not made in it. A block already off the rule (one saved
  // before it, or a fill's) is not held to it here.
  const [specRefused, setSpecRefused] = useState(null)
  const setSpec = (patch, where) => {
    const why = !brush && tileCountOk(p, Infinity) ? tileCountWhy(reconcileTile({ ...p, ...patch }), Infinity) : null
    if (why) { setSpecRefused({ why, where }); return false }
    setSpecRefused(null)
    return onChange(patch)
  }
  const mod = p.moduleMm ?? model?.moduleMm ?? null
  const wide = p.size === '1200x600'
  // Against the tile of the CHOSEN type, not a constant: the two ranges are on
  // different modules, and quoting one range's tile while the other is selected
  // is how a number nobody can check ends up on screen.
  const tile = p.tileMm ?? tileTypeOf(p.ttype).tileMm
  const fabric = tileIsFabric(p)
  const drawn = p.size ? drawnPanelMm(p.size, tile) : null
  const spec = p.size ? TILE_SIZES[p.size] : null
  const over = drawn && spec ? (drawn.x / spec.panel.x - 1) * 100 : 0
  // Nothing below the range until there is one: its options are its own.
  const ranged = p.ttype != null
  // THE MAIN RANGE, and whether it is Arte, which asks its collection next
  const category = p.category ?? tileCategoryOf(p.ttype)
  const arte = category === ARTE

  // One question at a time, in the client's order: "size, quantity, type,
  // color, and everything after that" — tile size, X x Y, grid type, grid
  // colour, then thickness, range, and the range's own face under it. Every
  // field locks until the answers above it exist — see lib/gate.js, and
  // tileRequired for the order itself.
  //
  // `gate.before` rather than naming the key above by hand: Univic Strip has no
  // Grid, and gating Thickness on a question that range never asks would leave
  // it open with nothing above it chosen.
  // The brush asks its quantity and X x Y in the chain, after the size; a
  // placed block's X x Y always has a value and it has no quantity.
  const gate = gateOf(p, brush ? tileBrushRequired(p) : tileRequired(p))
  const waits = {
    // On the brush, each in its turn: the quantity after the size, the X x Y
    // after the quantity. On a placed block the count waits on the size.
    quantity: brush ? gate.before('quantity') : gate('size'),
    xy: brush ? gate.before('cols') : gate('size'),
    grid: gate.before('grid'),
    gridColour: gate.before('gridColour'),
    size: gate.before('size'),
    thickness: gate.before('thickness'),
    range: gate.before('category'),
    // Arte's own question, under the Range
    collection: gate.before('ttype'),
    face: printed
      ? gate.before('pattern')
      : fabric ? gate.before('textile') : gate.before('wood'),
    perforation: gate.before('perforation'),
  }
  // A PLACED SINGLE TILE has no X x Y to change: a block goes down as its
  // tiles, each its own piece (store splitTileBlock). A block saved as one
  // keeps it.
  const showsXY = brush || nx * nz > 1
  // Whether a block is repeated into a field depends on the FILE, so it is not
  // knowable until the model resolves. Shown while that is still open, and gone
  // once the file turns out to hold a block already — the same treatment Grid
  // gets from a range that has no grids.
  const asksTiles = model ? field : true

  // Only the topmost locked field says what it is waiting for. THE ORDER LISTS
  // WHAT IS ON SCREEN, and only that: a range with its frame built in has no
  // Grid and a fabric one has no Perforation, and handing the explanation to a
  // field that is not rendered leaves the panel locked and silent.
  const order = [
    'size',
    ...(asksTiles && brush ? ['quantity'] : []),
    ...(asksTiles && showsXY ? ['xy'] : []),
    ...(asksGrid ? ['grid', 'gridColour'] : []),
    'thickness',
    'range',
    ...(arte ? ['collection'] : []),
    ...(ranged ? ['face'] : []),
    ...(ranged && !(fabric || printed) && perforated ? ['perforation'] : []),
  ]
  const first = order.find((k) => waits[k])
  const lock = (k) => (waits[k] ? (k === first ? waits[k] : true) : null)

  // A family that comes in SETS (Floral) is picked a set at a time or a panel
  // at a time. Picking a single panel clears the set by NAME — reconcile holds
  // `pattern` on the set's first panel while a set is chosen, so leaving
  // patternSet behind would snap the pick straight back to panel A.
  const hasSets = printed && patternSets(family).length > 0
  // Univic Strip's panels: a Style, then a Colour. See StripPicker.
  const styled = printed && patternStyles(family).length > 0
  const chosenSet = patternSetOf(family, p.patternSet)
  const pickPanel = (pattern) => onChange({ pattern, patternSet: null })
  // The whole set starts the block at 2 x 2 — the smallest that shows it — and
  // keeps a block that is already bigger, where it repeats. On a placed block
  // that cannot grow into its neighbours, the set is still applied at the size
  // it is rather than the whole change refused.
  //
  // `ttype` for the range viewer, which picks a set and its range in one
  // click: whether the block repeats is then the NEW range's model's to say.
  const pickSet = (id, ttype = p.ttype) => {
    const set = { ...(ttype !== p.ttype ? { ttype } : {}), patternSet: id, pattern: `${id}_1` }
    const m = ttype === p.ttype ? model : tileModelFor({ ...p, ttype })
    if (m && (m.tilesInFile ?? 1) !== 1) return onChange(set)
    if (onChange({ ...set, cols: Math.max(2, nx), rows: Math.max(2, nz) }) === false) onChange(set)
  }

  // THE RANGE VIEWER — every range and its prints in a big modal, opened from
  // the Range field. A pick there is made at once, through the same onChange
  // as everything here; when it closes after one, the form moves on from Range
  // the way a pick in the field would, so the face just chosen is the step on
  // screen. See TileRangeViewer.
  const steps = useContext(StepsContext)
  const [viewing, setViewing] = useState(false)
  const pickedInViewer = useRef(false)
  const viewerPick = (patch) => { pickedInViewer.current = true; return setSpec(patch, 'range') }
  const viewerPickSet = (id, ttype) => { pickedInViewer.current = true; pickSet(id, ttype) }
  const closeViewer = () => {
    setViewing(false)
    if (pickedInViewer.current) steps?.chose('VMT Print Series')
    pickedInViewer.current = false
  }

  return (
    <div className="space-y-3" data-tile-fields={printOnly ? 'print' : 'all'}>
      {/* everything above the face, but in the editor — see `printOnly` */}
      {!printOnly && (<>
      {/* FIRST, "size, quantity, type, color, and everything after that": the
          size the tiles come in, then how many, then the grid. */}
      <Field label="Tile size" hint="mm" locked={lock('size')} summary={TILE_SIZES[p.size]?.label ?? null}>
        {/* Before the finishes, because it decides which folder they come from.
            Changing it does not clear a colour already chosen — both sizes
            publish the same eight codes and the same twelve perforations. It
            DOES clear a range that is not made in it: see tileRangeMisfit. */}
        <Choice
          cols={2}
          value={p.size}
          options={sizes.map((k) => ({ value: k, label: TILE_SIZES[k].label }))}
          onChange={(size) => setSpec({ size }, 'size')}
        />
        {specRefused?.where === 'size' && (
          <Note tone="warn"><span data-tiles-spec-refused>Not changed: this block is {specRefused.why}. Change its X × Y first.</span></Note>
        )}
        {!sizes.length && <Note tone="warn">No panel sizes found — run npm run manifest.</Note>}
      </Field>

      {asksTiles && brush && (
        // THE QUANTITY, before the X × Y: "put in a quantity input field where
        // the user puts in the quantity it wants, it will start from minimum 8
        // and then increase by 4, user can also custom put but these
        // conditions should still apply". The order's total of this size on
        // the ceiling; the blocks below are laid until it is reached. Pinned
        // open with the X × Y, and waiting for the size as it does.
        <Field
          pinned
          locked={lock('quantity')}
          label="Quantity"
          hint={quantity == null ? '—' : `${quantity} tiles`}
          summary={quantity == null ? null : `${quantity}`}
          help={`How many tiles of this size to place now. Any number, so long as the ceiling's total of this size comes out ${rule.min} at least and in multiples of ${rule.step} — on an empty ceiling ${rule.min}, ${rule.min + rule.step}, ${rule.min + 2 * rule.step} …; a number between is taken up to the next. They are placed in the X × Y blocks below, and placing stops once they are all up. Set it again to place more.`}
        >
          <div data-tiles-quantity>
            <Stepper
              value={quantity}
              // empty until chosen; the first nudge lands on the least that
              // may go up now, with what is on the ceiling counted
              startAt={firstNow}
              min={firstNow} max={TILE_QUANTITY_MAX} step={rule.step}
              unit="tiles"
              ariaLabel="Quantity of tiles"
              // held by the store, from the tiles up now (tileQuantity)
              onChange={(n) => onChange({ quantity: n })}
            />
          </div>
          <Note>
            <span data-tiles-quantity-left>
              {quantity == null
                ? (onCeiling
                  ? `With the ${onCeiling} up, ${firstNow}, ${firstNow + rule.step}, ${firstNow + 2 * rule.step} … — the total stays in multiples of ${rule.step}.`
                  : `${rule.min} at least, in multiples of ${rule.step}.`)
                : batch.placed
                ? (left
                  ? `${batch.placed} of ${quantity} placed — ${left} more to place.`
                  : `All ${quantity} placed (${onCeiling} on the ceiling).`)
                : `Placed in the X × Y blocks below; placing stops at ${quantity}.`}
            </span>
            {/* all of it up: the same number again, from here — the stepper
                would not take a number it already shows */}
            {quantity != null && batch.placed > 0 && !left && (
              <button
                type="button"
                data-tiles-quantity-again
                onClick={() => onChange({ quantity: again })}
                className="ml-1 font-semibold text-accent hover:underline"
              >
                Place {again} more
              </button>
            )}
          </Note>
        </Field>
      )}

      {asksTiles && showsXY && (
        // Pinned open, as every product's X × Y is — see XYField. Third now,
        // after the size and the quantity, and waiting for the size.
        <Field
          pinned
          locked={lock('xy')}
          label="Tiles X × Y"
          hint={!xyChosen ? '—' : `${nx * nz} ${nx * nz === 1 ? 'tile' : 'tiles'}`}
          help={`How many tiles this block lays — X across, Y down. Placed, each tile is its own piece, to edit or move alone. The ceiling's total of 600 × 600 goes in multiples of ${TILE_COUNT_RULES['600x600'].step}, and of 600 × 1200 in multiples of ${TILE_COUNT_RULES['1200x600'].step}: so the first block of 600 × 600 is ${TILE_COUNT_RULES['600x600'].min} or more, and with 7 up (one deleted) a single tile brings it back to 8. Every range counts, printed too. Inside a block they sit at the true module, so there is no joint between them.`}
        >
          {/* A TABLE PICKER IN A MODAL, as every product's X × Y is
              (TablePicker): first typed, then "something like a table
              selector? like in word?", then "make it a modal … the rows and
              columns would be the same as the quantity … green cells, and red
              cells if not". On the brush the grid is the quantity each way
              ("the rows and columns will be the same as the quantity i told
              u"; a placed block has no quantity: 16 each way, or its own size
              if bigger), and a block is green when it can go down
              now: no more than is left of the quantity, and the ceiling's total
              of the size its minimum or more, in its multiples. A placed block
              is held to the multiples only (setCount). The ⓘ beside it (xyInfo). */}
          <InfoToggle top label="About Tiles X × Y" lines={xyInfo('tiles')}>
            <div data-tiles-xy>
              <TablePicker
                // nothing chosen yet on the brush: the picker says so
                cols={xyChosen ? nx : null} rows={xyChosen ? nz : null}
                span={brush ? pickerSpan(quantity, TILE_FIELD.max) : Math.max(TILE_FILL_MAX, nx, nz)}
                one="tile" many="tiles" label="Tiles X × Y"
                eligible={brush
                  ? (c, r) => c * r <= left && tileCountAllowed(c * r, rule, onCeiling)
                  : (c, r) => tileCountAllowed(c * r, rule, Infinity)}
                why={brush
                  ? (c, r) => tileCountRuleText(p, onCeiling, c * r, batch)
                  : (c, r) => tileCountRuleText(p, Infinity, c * r)}
                // the Presets tab's count: on the brush, only what may go
                // down now — the first block the rule allows, then in its
                // multiples, up to what is left — starting at what is left
                // ("the quantity is 16 so it will have options like 1x16,
                // 16x1, 8x2"); a placed block, in its multiples
                counts={brush
                  ? { min: tileFirstBlock(rule, onCeiling), max: left, step: rule.step, start: left }
                  : { min: rule.step, max: Math.max(TILE_FILL_MAX, nx, nz) ** 2, step: rule.step }}
                note={brush
                  ? (left ? `${left} of the Quantity, ${quantity}, left to place` : `All ${quantity} of the Quantity are placed`)
                  : null}
                // what a block measures, under its picture in the modal: off
                // the module, as the note under this field says it
                measure={mod && p.size ? (c, r) => `${Math.round(c * mod.x)} × ${Math.round(r * mod.z)} mm` : null}
                // and the picture in the tile's own shape: a 600 × 1200 twice
                // as wide as it is deep (it was drawn square, its caption
                // saying 4800 × 600 under four squares)
                aspect={tileAspect(p, mod)}
                // no 1 × n or n × 1 among the Presets: "remove the 1*X variant
                // from X Y thing in ceiling tiles"
                lines={false}
                onPick={setCount}
              />
            </div>
          </InfoToggle>
          {brush && xyChosen && !countOk && (
            <Note tone="warn">
              <span data-tiles-count-warn>
                {nx * nz} {nx * nz === 1 ? 'tile' : 'tiles'} can&apos;t be placed: {tileCountRuleText(p, onCeiling, nx * nz, batch)}.
              </span>
            </Note>
          )}
          {!brush && refused != null && (
            <Note tone="warn">
              <span data-tiles-count-warn>
                Not changed: {refused}.
              </span>
            </Note>
          )}
          {/* Only once the grid and the size are chosen: the count is asked
              before the grid, and quoting a module before both answers exist
              would be quoting the fallback model's. */}
          {mod && p.size && xyChosen && (!asksGrid || p.grid != null) && (
            <Note>
              {Math.round(nx * mod.x)} × {Math.round(nz * mod.z)} mm on a{' '}
              {Math.round(mod.x)} × {Math.round(mod.z)} mm module. Blocks snap to
              that module, so two placed side by side share one tee.
            </Note>
          )}
          {brush && <FillButtons type="tiles" />}
        </Field>
      )}

      {asksGrid && (
        <Field label="Grid type" hint={p.grid != null ? gridLabel(p.grid) : '—'} locked={lock('grid')}>
          {/* A different FILE, not a different finish. The types come from the
              models on disk, so a grid with no model is not offered. */}
          <Select
            value={p.grid ?? ''}
            options={[
              { value: '', label: 'Choose a grid…', disabled: true },
              ...grids.map((g) => ({ value: g, label: gridLabel(g) })),
            ]}
            onChange={(grid) => onChange({ grid })}
          />
          {/* Only once the manifests are in. Before that there is nothing for a
              model to be missing from, and the warning would be inviting
              somebody to rebuild a manifest that is fine. */}
          {sizes.length > 0 && !grids.length && (
            <Note tone="warn">No grid models found — run npm run manifest.</Note>
          )}
        </Field>
      )}

      {asksGrid && (
        <Field label="Grid colour" hint={GRID_COLOURS[p.gridColour]?.label ?? '—'}
          locked={lock('gridColour')}>
          {/* White alone for a Silhouette grid (gridColoursFor). */}
          <Choice
            cols={gridColoursFor(p.grid).length}
            value={p.gridColour}
            options={gridColoursFor(p.grid).map((id) => GRID_COLOURS[id]).map((c) => ({
              value: c.id,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-line"
                    style={{ background: `#${c.hex.toString(16).padStart(6, '0')}` }} />
                  {c.label}
                </span>
              ),
            }))}
            onChange={(gridColour) => onChange({ gridColour })}
          />
          <Note>{GRID_CAVEAT}</Note>
        </Field>
      )}

      {/* "Tile thickness": "thickness field name needs to be changed to tile
          thickness" */}
      <Field label="Tile thickness" hint={p.thickness ? `${p.thickness} mm` : '—'}
        locked={lock('thickness')}>
          {/* The BOARD, not the tee. It does not change the model — the supplied
              files are one thickness each — so this is specification only: it
              reaches the schedule and nothing else. */}
          {/* Two boards now, 25 and 40 mm ("remove 12mm tile thickness
              option"), side by side as the two sizes are. */}
          <Choice
            cols={2}
            value={p.thickness}
            options={tileThicknessesOffered().map((t) => ({ value: t, label: `${t} mm` }))}
            onChange={(thickness) => onChange({ thickness })}
          />
          <Note>
            Specification only — the panel renders the same at every thickness.
          </Note>
      </Field>
      </>)}

      {/* THE RANGE IN THE EDITOR TOO: "we should be able to change the range
          too here" — the VMT Print Series and Arte's collection show with the
          print in the editor modal (`printOnly`); what is above them stays
          the form's. */}

      {/* A DROPDOWN, not a grid of buttons: ten ranges do not fit two columns,
          and seven of the ten are printed families that arrived by dropping
          folders in, so the list grows whenever artwork does.

          The printed families sit under a caption inside the list, so the two
          kinds are told apart without the field being split in two. Only when
          both are present: a heading over the only rows there are says
          nothing. */}
      {/* THE FOUR MAIN RANGES: Arte, Wood Classics, Wood Perforations and
          Nest — "four main categories in ceiling tiles … all the other
          textures come under arte". Arte asks which of its collections next,
          in a field of its own; the other three are ranges. Choosing Arte
          again keeps the collection already chosen. */}
      {/* "VMT Print Series": "the input field range name's will be changed to
          vmt print series" — the field; its four are still Arte, Wood
          Classics, Wood Perforations and Nest */}
      <Field label="VMT Print Series" locked={lock('range')}
        summary={tileCategoryLabel(category)}>
        <div data-tiles-range>
          <Select
            value={category ?? ''}
            options={tileCategoryOptions(p)}
            onChange={(c) => {
              if (c === ARTE) {
                if (!isArteFamily(p.ttype)) setSpec({ category: ARTE, ttype: null }, 'range')
              } else setSpec({ category: c, ttype: c }, 'range')
            }}
          />
        </div>
        {specRefused?.where === 'range' && (
          <Note tone="warn"><span data-tiles-spec-refused>Not changed: this block is {specRefused.why}. Change its X × Y first.</span></Note>
        )}
        {/* The range's hint — "veneer lay-in tile" — with "View in detail"
            beside it, as asked. UNDER the list rather than in the label's
            corner: this Field is a <label>, which hands a click on its text to
            the first button inside it, and that has to stay the list's. The
            click stops here, too: in the sidebar's form a button in a step is
            a choice, and opening the viewer would close the step. */}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span data-range-hint className="min-w-0 text-[11px] leading-snug text-txt-3">
            {arte ? 'printed lay-in tile' : ranged ? tileTypeOf(p.ttype).hint : null}
          </span>
          <button
            type="button"
            data-range-detail
            onClick={(e) => { e.stopPropagation(); e.preventDefault(); setViewing(true) }}
            className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-line px-2 text-[11px] font-medium text-txt-2 transition-colors hover:bg-fill hover:text-txt"
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
              <rect x="1.5" y="1.5" width="3.6" height="3.6" rx="0.6" />
              <rect x="6.9" y="1.5" width="3.6" height="3.6" rx="0.6" />
              <rect x="1.5" y="6.9" width="3.6" height="3.6" rx="0.6" />
              <rect x="6.9" y="6.9" width="3.6" height="3.6" rx="0.6" />
            </svg>
            View in detail
          </button>
        </div>
      </Field>
      {viewing && (
        <TileRangeViewer params={p} onChange={viewerPick} onPickSet={viewerPickSet} onClose={closeViewer} />
      )}

      {/* ARTE'S COLLECTION, under the Range — decided with the user: a field
          of its own. Only once Arte is the main range. */}
      {arte && (
        <Field label="Arte collection" locked={lock('collection')}
          summary={ranged ? tileTypeOf(p.ttype).label : null}>
          <div data-tiles-arte>
            <Select
              value={ranged ? p.ttype : ''}
              options={arteCollectionOptions(p)}
              onChange={(ttype) => setSpec({ ttype }, 'collection')}
            />
          </div>
          {specRefused?.where === 'collection' && (
            <Note tone="warn"><span data-tiles-spec-refused>Not changed: this block is {specRefused.why}. Change its X × Y first.</span></Note>
          )}
        </Field>
      )}

      {/* The face — the range's own options, directly under it, and only once
          there is a range: what a tile looks like depends entirely on which
          range it is. */}
      {!ranged ? null : hasSets ? (
        <PatternSetPicker
          family={family}
          value={p.pattern}
          setValue={p.patternSet ?? null}
          onPick={pickPanel}
          onPickSet={pickSet}
          hint={chosenSet
            ? `${chosenSet.name} · all 4`
            : patternPanelName(family, p.pattern) ?? p.pattern ?? '—'}
          locked={lock('face')}
        />
      ) : styled ? (
        <StripPicker
          family={family}
          value={p.pattern}
          onChange={(pattern) => onChange({ pattern })}
          locked={lock('face')}
        />
      ) : printed ? (
        /* ONE PICTURE, and that is the whole face. A printed tile has no base
           colour under it and no perforation over it — which is why this range
           asks one question where Wood Classic asks two. The chips are wide
           because these are pictures rather than colours: a medallion at 36 px
           square is a smudge, and telling four Heritage designs apart is the
           entire job of this control. */
        <PanelGrid
          // Alpine Frost is a COLOUR; a CT design is a pattern
          label={PHOTO_FAMILIES[family]?.field ?? 'Pattern'}
          hint={p.pattern ?? '—'}
          panels={patterns}
          value={p.pattern}
          onChange={(pattern) => onChange({ pattern })}
          empty={`No artwork in ${family} — run npm run manifest.`}
          art
          dir={PATTERN_TEX}
          locked={lock('face')}
        />
      ) : fabric ? (
        <LockedBlock locked={lock('face')}>
          {/* A fabric-faced tile wears ONE thing, and it is not a colour out
              of a grid: the range is 275 panels — five weaves crossed with 55
              shades — picked COLOUR FIRST, the same way a baffle and a cloud
              pick it. A tile writes it under `textile` rather than `colour`,
              because a tile already has a `wood` and the two are read from
              different maps — hence the field name going in.
              No perforation follows it, because the PF codes are Wood
              Classic's and a fabric face is fabric edge to edge. */}
          <TextileColourPicker colour={p.textile} field="textile" onChange={onChange} />
          <Note>
            A tile shows {Math.round(tile.x)} × {Math.round(tile.z)} mm of cloth,
            cropped from the 1200 × 2800 mm panel — the weave is at life size, so
            a tile and a baffle in this fabric match. Every tile takes the same
            crop, so a large field will repeat.
          </Note>
        </LockedBlock>
      ) : (
        <>
          <PanelGrid
            label="Base colour"
            hint={p.wood ?? '—'}
            panels={woods}
            value={p.wood}
            onChange={(wood) => onChange({ wood })}
            empty="No Wood Classic panels in this size — run npm run manifest."
            wide={wide}
            locked={lock('face')}
          />

          {perforated && (
            <PanelGrid
              label="Perforation"
              hint={p.perforation ?? '—'}
              panels={perfs}
              value={p.perforation}
              onChange={(perforation) => onChange({ perforation })}
              empty="No perforations in this size — run npm run manifest."
              wide={wide}
              locked={lock('perforation')}
            />
          )}
        </>
      )}

      {/* NOT OFFERED. A tile ceiling hangs at one height and it is not a
          decision taken per block: asked for as "there will be no suspension
          height option in ceiling tiles".

          The value is still there and still drives the render — the block hangs
          at the range's own default and the corner rods are scaled to it — it is
          that nobody is asked. A saved file that carries its own drop still
          loads and still draws at that height; this takes away the control, not
          the property. Baffles and clouds keep theirs, because those DO hang at
          a height somebody chooses. */}

      {/* Only where there IS a perforation. It was said under every range —
          the printed families, Designer Textile and Univic Strip included, none
          of which has one — and noticed when Univic Strip arrived. */}
      {ranged && perforated && !printed && !fabric && (
        <Note>
          The perforation is painted over the base, not cut through it — the supplied
          images are opaque JPEGs.
        </Note>
      )}

      {/* Said plainly rather than left for someone to measure off a screenshot:
          the delivered model's tiles are 1265 x 1289 mm, which is neither
          module, so a panel renders a few per cent oversize until the geometry
          is rebuilt from the module. */}
      {!printOnly && spec && drawn && (
        <Note tone={Math.abs(over) > 4 ? 'warn' : 'dim'}>
          {spec.panel.x} × {spec.panel.z} mm panels, drawn at{' '}
          {drawn.x.toFixed(0)} × {drawn.z.toFixed(0)} mm on this model&apos;s{' '}
          {tile.x.toFixed(0)} × {tile.z.toFixed(0)} mm tile — about{' '}
          {Math.abs(Math.round(over))}% {over > 0 ? 'oversize' : 'undersize'}.
        </Note>
      )}
    </div>
  )
}
