// The editor stack for one tile block: which tile (or the whole block) is being
// worked on, and that thing's finish.
//
// Shared by the editor modal and the focus editor, for the same reason
// SetEditor is: "the editor offers the same options as the focus view" is a
// requirement, not a coincidence, and the only way to keep it true is for
// there to be one of these.

import { useState } from 'react'
import { useStore } from '../lib/store.js'
import TileFields, { PatternSetPicker, PanelGrid, StripPicker, tileRangeOptions, useThumbs } from './TileFields.jsx'
import {
  TILE_SIZES, tileFinishOf, tileEditCount, woodsFor, perforationsFor,
  tileIsPattern, tileIsPerforated, tileTypeOf, patternsFor, patternSets, patternPanelName, PATTERN_TEX,
  patternStyles, tileIsField,
} from '../lib/tiles.js'
import { thumbFor, previewUrl } from '../lib/tileThumbs.js'
import { Panel, Note, Button, Field, Select, SWATCHES, SWATCH, WIDE_SWATCHES, WIDE_SWATCH } from './bits.jsx'

/**
 * The block's tiles, in words: how many, how many edited, and the way back to
 * the whole block or to none edited.
 *
 * NO CHIPS: "remove these icons, in the tiles pic". There was a grid of every
 * tile, each a little picture of its panel, to pick one from — 70 of them for
 * a 14 x 5 block. A tile is picked in the 3D view instead (the focus editor,
 * where a tile IS the thing clicked), and this says which one is open.
 */
function TilePicker({ item }) {
  const selectedFin = useStore((s) => s.selectedFin)
  const selectFinOf = useStore((s) => s.selectFinOf)
  const resetAllTilesOf = useStore((s) => s.resetAllTilesOf)

  const p = item.params
  const cols = p.cols ?? 4
  const rows = p.rows ?? 3
  const picked = selectedFin?.id === item.id ? selectedFin.index : null
  const edits = tileEditCount(p)

  return (
    <div className="flex items-baseline justify-between gap-2" data-tile-count>
      <span className="text-[11px] font-medium text-txt-2">
        {cols * rows === 1 ? '1 tile' : picked != null ? `Tile ${picked + 1} of ${cols * rows}` : `${cols} × ${rows} tiles`}
        {edits > 0 && <span className="text-accent"> · {edits} edited</span>}
      </span>
      {picked != null ? (
        <button
          type="button"
          className="text-[11px] text-txt-3 underline decoration-dotted underline-offset-2 hover:text-txt"
          onClick={() => selectFinOf(item.id, null)}
        >
          whole block
        </button>
      ) : edits > 0 ? (
        <button
          type="button"
          className="text-[11px] text-txt-3 underline decoration-dotted underline-offset-2 hover:text-txt"
          onClick={() => resetAllTilesOf(item.id)}
        >
          reset all
        </button>
      ) : null}
    </div>
  )
}

/** The finish of ONE tile: what it inherits, and what it has been given. */
function TileFinishEditor({ item, index, printOnly = false }) {
  const updateTileOf = useStore((s) => s.updateTileOf)
  const resetTileOf = useStore((s) => s.resetTileOf)
  const setTileRange = useStore((s) => s.setTileRange)
  // A range that would not go: said here, nothing changed (setTileRange).
  const [refused, setRefused] = useState(null)

  const p = item.params
  const blockOf = (p.cols ?? 1) * (p.rows ?? 1)
  const ov = p.tileOverrides?.[index] ?? {}
  const f = tileFinishOf(p, index)
  const woods = p.size ? woodsFor(p.size) : []
  // One tile of a Wood Classic block is offered veneers and nothing else —
  // the range is the veneer alone. Only Perforation offers a perforation.
  const perfs = tileIsPerforated(p) && p.size ? perforationsFor(p.size) : []
  // A printed tile's face is ONE picture — no base colour, no perforation — so
  // that is what one tile is offered. It used to be offered Wood Classic's
  // veneers and perforations, which a printed board does not have.
  const printed = tileIsPattern(p)
  const family = tileTypeOf(p.ttype)?.family ?? null
  const pickPattern = (pattern) => updateTileOf(item.id, index, { pattern })
  const patternHint = ov.pattern
    ? `${patternPanelName(family, ov.pattern) ?? ov.pattern} · own`
    : `${patternPanelName(family, f.pattern) ?? f.pattern ?? '—'} · inherited`

  // The same chips as the sidebar's: a square face five to a row, a 2:1 face
  // three to a row at 2:1 — see SWATCHES and WIDE_SWATCHES.
  const wide = p.size === '1200x600'
  const chips = (panels, value, own, onPick) => (
    <div className={wide ? WIDE_SWATCHES : SWATCHES}>
      {panels.map((panel) => {
        const src = thumbFor(panel.file)
        const isOwn = own === panel.code
        return (
          <button
            key={panel.code}
            type="button"
            title={panel.code}
            data-zoom-src={previewUrl(panel.file) ?? undefined}
            onClick={() => onPick(panel.code)}
            className={`overflow-hidden ${wide ? WIDE_SWATCH : SWATCH} ${
              isOwn ? 'ring-2 ring-accent'
                : value === panel.code ? 'ring-2 ring-line-strong' : 'ring-1 ring-line'
            }`}
            style={src
              ? { backgroundImage: `url(${src})`, backgroundSize: 'cover' }
              : { background: '#4a5058' }}
          />
        )
      })}
    </div>
  )

  return (
    <Panel title={`Tile ${index + 1}`}>
      <div className="space-y-3">
        {f.edited ? (
          <div className="flex items-center justify-between gap-2">
            <Note>This tile has its own finish.</Note>
            <Button variant="outline" className="h-7 shrink-0 px-2.5"
              onClick={() => resetTileOf(item.id, index)}>
              Reset
            </Button>
          </div>
        ) : (
          <Note>Following the block. Pick a panel to give this tile its own.</Note>
        )}

        {/* THE RANGE, FOR THIS TILE: "we should be able to change the range
            too not just the textures of the tiles". The same list as the
            block's; a tile of a block takes it as a piece of its own, the
            block going down as its tiles (setTileRange). Not for a file that
            is a block already — its tiles are one model. */}
        {/* in the editor modal too: "we should be able to change the range
            too here" */}
        {(blockOf === 1 || tileIsField(p)) && (
          <Field label="VMT Print Series" hint={blockOf > 1 ? `${tileTypeOf(p.ttype).label} · the block's` : tileTypeOf(p.ttype).label}>
            <div data-tile-range={index}>
              <Select
                value={p.ttype ?? ''}
                options={tileRangeOptions(p)}
                onChange={(ttype) => {
                  const id = setTileRange(item.id, index, ttype)
                  setRefused(id ? null : `${tileTypeOf(ttype).label} would not fit here beside its neighbours`)
                }}
              />
            </div>
            {refused && <Note tone="warn"><span data-tile-range-refused>Not changed: {refused}.</span></Note>}
            {blockOf > 1 && (
              <Note>
                Another range makes this tile a piece of its own: the block goes down as its {blockOf} tiles, in one
                group, each keeping its finish.
              </Note>
            )}
          </Field>
        )}

        {printed ? (
          patternStyles(family).length ? (
            // Univic Strip: one tile can take its own style and colour.
            <StripPicker family={family} value={f.pattern} onChange={pickPattern} hint={patternHint} />
          ) : patternSets(family).length ? (
            <PatternSetPicker
              family={family}
              value={f.pattern}
              onPick={pickPattern}
              hint={patternHint}
              whole={false}
            />
          ) : (
            <PanelGrid
              label="Pattern"
              hint={patternHint}
              panels={patternsFor(family)}
              value={f.pattern}
              onChange={pickPattern}
              empty={`No artwork in ${family}.`}
              art
              dir={PATTERN_TEX}
            />
          )
        ) : (<>
        {/* A solid ring means the tile was given this itself; a faint one means
            it is inheriting it from the block. Without the distinction there is
            no way to tell a tile that matches the block by choice from one that
            matches it by default — and only the first survives a change to the
            block's own finish. */}
        <Field label="Base colour" hint={ov.wood ? `${ov.wood} · own` : `${f.wood ?? '—'} · inherited`}>
          {chips(woods, f.wood, ov.wood, (wood) => updateTileOf(item.id, index, { wood }))}
        </Field>

        {tileIsPerforated(p) && (
        <Field
          label="Perforation"
          hint={ov.perforation ? `${ov.perforation} · own` : `${f.perforation ?? '—'} · inherited`}
        >
          {chips(perfs, f.perforation, ov.perforation,
            (perforation) => updateTileOf(item.id, index, { perforation }))}
        </Field>
        )}
        </>)}
      </div>
    </Panel>
  )
}

/**
 * `printOnly`: the editor modal's — the range and the print, nothing else
 * (TileFields `printOnly`): "we should be able to change the range too here".
 * One tile's range too. Isolate keeps it all.
 */
export default function TileEditor({ item, printOnly = false }) {
  const selectedFin = useStore((s) => s.selectedFin)
  const update = useStore((s) => s.update)

  const patch = (params) => update(item.id, { params })
  const count = (item.params.cols ?? 4) * (item.params.rows ?? 3)
  // THE PICTURES OF THIS TILE'S RANGE, warmed here: the block's form warms
  // its own, but a tile moved to another range in the tile's panel shows
  // that range's prints, which nothing else has asked for (setTileRange).
  const fam = tileIsPattern(item.params) ? tileTypeOf(item.params.ttype)?.family : null
  useThumbs(fam ? patternsFor(fam).map((x) => x.file) : [], PATTERN_TEX)
  useThumbs(item.params.size ? [...woodsFor(item.params.size), ...perforationsFor(item.params.size)].map((x) => x.file) : [])
  const index = selectedFin?.id === item.id ? selectedFin.index : null
  const tileOpen = index != null && index < count

  return (
    <>
      <Panel>
        <TilePicker item={item} />
      </Panel>

      {/* One slot, whichever is selected: the tile's editor or the block's. The
          two are the same kind of thing at different scopes, so they belong in
          the same place rather than one being buried under the other. */}
      {tileOpen ? (
        <TileFinishEditor item={item} index={index} printOnly={printOnly} />
      ) : (
        <Panel title={`Whole block — all ${count} tiles`}>
          <div className="space-y-3">
            <Note>
              Every tile takes this finish.
              {count > 1 && (printOnly
                ? ' To give one tile its own, Zoom into view and pick it there.'
                : ' Pick a single tile in the view to give that one its own.')}
            </Note>
            <TileFields params={item.params} onChange={patch} printOnly={printOnly} />
          </div>
        </Panel>
      )}

      {tileOpen && (
        <Panel title="Block">
          <Note>
            {TILE_SIZES[item.params.size]?.label ?? '—'} panels ·{' '}
            {tileIsPattern(item.params)
              ? item.params.patternSet ?? item.params.pattern ?? '—'
              : `${item.params.wood ?? '—'}${item.params.perforation ? ` + ${item.params.perforation}` : ''}`} ·{' '}
            {count} tiles. Choose the whole block above to change these.
          </Note>
        </Panel>
      )}
    </>
  )
}
