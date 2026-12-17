// The Paint tool's options, in the panel that opens beside the bucket (see
// PaintButton). It was a panel in the sidebar under the Tool panel, until the
// user asked to "keep the paint button as a bucket icon on the right side under
// ortho button" — and the options went with the button.
//
// Asked for: "there will be a paint icon and on clicking it, it will show u
// option for either custom or pick an existing paint". Two ways to get a paint:
//
//   PICK FROM A SET — the next set clicked gives up its finish; every click
//   after that lays it. Picked paint stays on its own product.
//
//   CUSTOM — a finish, then its colour (decided with the user: finish first).
//   One list: every colour family some product offers, saying who takes it,
//   then the ceiling-tile ranges. It goes on anything that offers it.
//
// The rules are lib/paint's; this only chooses. What a click did is said in
// the bar over the canvas (PaintBar), where the clicking is.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useStore, ISOLATE_OFFERED } from '../lib/store.js'
import { customFinishes, customPaint, paintLabel, paintSource } from '../lib/paint.js'
import { OMBRE_BLENDS, OMBRE_DEFAULT_BLEND, blendLabel, familySwatches } from '../lib/catalog.js'
import {
  tileTypeOf, woodsFor, perforationsFor, patternsFor, patternSets, patternStyles,
  PATTERN_TEX, PHOTO_FAMILIES, woodOf, patternOf, tileSizesOffered, patternPanelName, patternSetOf,
} from '../lib/tiles.js'
import { warmThumbs, thumbFor, subscribeThumbs, thumbVersion } from '../lib/tileThumbs.js'
import { Field, Choice, Note, Select, Button } from './bits.jsx'
import { FinishPicker, swatchStyle } from './BaffleFields.jsx'
import { PanelGrid, StripPicker, PatternSetPicker } from './TileFields.jsx'

function useThumbs(files, dir = undefined) {
  useEffect(() => { warmThumbs(files, dir) }, [files.join('|'), dir]) // eslint-disable-line react-hooks/exhaustive-deps
  return useSyncExternalStore(subscribeThumbs, thumbVersion, thumbVersion)
}

// The sizes a tile range's veneers are listed at. Both publish the same codes
// today; the paint is checked against the block's own size when it is laid.
const anySize = () => tileSizesOffered()[0] ?? '600x600'

/** What a paint looks like, small: its swatch, or its tile's picture. */
/** The picture file behind a tile paint, and the folder it is under. */
function tilePicture(paint) {
  const f = paint?.finish
  if (!f?.ttype) return null
  const spec = tileTypeOf(f.ttype)
  if (spec.range === 'pattern') {
    const file = patternOf(spec.family, f.patternSet ? `${f.patternSet}_1` : f.pattern)?.file
    return file ? { file, dir: PATTERN_TEX } : null
  }
  const file = woodOf(paint.size ?? anySize(), f.wood)?.file
  return file ? { file, dir: undefined } : null
}

export function PaintSwatch({ paint, className = 'h-6 w-6' }) {
  const pic = tilePicture(paint)
  useThumbs(pic ? [pic.file] : [], pic?.dir)
  if (!paint) return <span className={`${className} shrink-0 rounded-md bg-fill ring-1 ring-line`} />
  const f = paint.finish
  let style = { background: '#5b6770' }
  if (f.ttype) {
    const src = pic ? thumbFor(pic.file, pic.dir) : null
    if (src) style = { backgroundImage: `url(${src})`, backgroundSize: 'cover' }
  } else {
    const sw = familySwatches(f.family).find((s) => s.code === f.colour)
    if (sw) style = swatchStyle(sw)
  }
  return <span data-paint-swatch className={`${className} shrink-0 rounded-md ring-1 ring-line`} style={style} />
}

/** The paint in hand, as a line: swatch, name, where it came from. */
function PaintInHand({ paint }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-fill px-2 py-1.5" data-paint-in-hand>
      <PaintSwatch paint={paint} className="h-7 w-7" />
      <div className="min-w-0">
        <div className="truncate text-[12px] font-medium text-txt" title={paintLabel(paint)}>{paintLabel(paint)}</div>
        <div className="truncate text-[10px] text-txt-3" title={paintSource(paint)}>{paintSource(paint)}</div>
      </div>
    </div>
  )
}

/** A tile range's face — the same pickers its own fields use. */
function TileFace({ draft, setDraft }) {
  const spec = tileTypeOf(draft.ttype)
  const family = spec.family ?? null
  const size = anySize()
  const woods = spec.range === 'pattern' ? [] : woodsFor(size)
  const perfs = spec.perforated ? perforationsFor(size) : []
  const patterns = family ? patternsFor(family) : []
  useThumbs([...woods, ...perfs].map((x) => x.file))
  useThumbs(patterns.map((x) => x.file), PATTERN_TEX)

  if (spec.range === 'pattern') {
    if (patternSets(family).length) {
      const chosenSet = patternSetOf(family, draft.patternSet)
      return (
        <PatternSetPicker
          family={family}
          value={draft.pattern}
          setValue={draft.patternSet ?? null}
          onPick={(pattern) => setDraft({ ...draft, pattern, patternSet: null })}
          onPickSet={(id) => setDraft({ ...draft, patternSet: id, pattern: `${id}_1` })}
          hint={chosenSet ? `${chosenSet.name} · all 4` : patternPanelName(family, draft.pattern) ?? draft.pattern ?? '—'}
        />
      )
    }
    if (patternStyles(family).length) {
      return <StripPicker family={family} value={draft.pattern} onChange={(pattern) => setDraft({ ...draft, pattern })} />
    }
    return (
      <PanelGrid
        label={PHOTO_FAMILIES[family]?.field ?? 'Pattern'}
        hint={draft.pattern ?? '—'}
        panels={patterns}
        value={draft.pattern}
        onChange={(pattern) => setDraft({ ...draft, pattern })}
        empty={`No artwork in ${family} — run npm run manifest.`}
        wide
        dir={PATTERN_TEX}
      />
    )
  }
  return (
    <>
      <PanelGrid
        label="Base colour"
        hint={draft.wood ?? '—'}
        panels={woods}
        value={draft.wood}
        onChange={(wood) => setDraft({ ...draft, wood })}
        empty="No Wood Classic panels — run npm run manifest."
      />
      {spec.perforated && (
        <PanelGrid
          label="Perforation"
          hint={draft.perforation ?? '—'}
          panels={perfs}
          value={draft.perforation}
          onChange={(perforation) => setDraft({ ...draft, perforation })}
          empty="No perforations — run npm run manifest."
        />
      )}
    </>
  )
}

/** Custom: a finish, then its colour. Laid as soon as it is complete. */
function CustomPicker() {
  const paint = useStore((s) => s.paint)
  const setPaint = useStore((s) => s.setPaint)
  const finishes = useMemo(() => customFinishes(), [])
  // What is being chosen. Started from the paint in hand when that is a custom
  // one, so coming back to the panel shows what is on the brush.
  const [draft, setDraftState] = useState(() => (paint?.source === 'custom' ? { ...paint.finish } : {}))
  const setDraft = (d) => {
    setDraftState(d)
    setPaint(customPaint(d))
  }
  const key = draft.ttype ? `tile:${draft.ttype}` : draft.family ?? ''
  const entry = finishes.find((x) => x.key === key)
  const pick = (k) => {
    const e = finishes.find((x) => x.key === k)
    if (!e) return setDraft({})
    setDraft(e.kind === 'tile' ? { ttype: e.ttype } : { family: e.key, ...(e.key === 'signature-ombre' ? { blend: OMBRE_DEFAULT_BLEND } : {}) })
  }
  const colourKinds = finishes.filter((x) => x.kind === 'colour')
  const tileKinds = finishes.filter((x) => x.kind === 'tile')

  return (
    <div className="space-y-3" data-paint-custom>
      <Field label="Finish" hint={entry ? undefined : '—'}>
        <div data-paint-finish>
          <Select
            value={key}
            options={[
              { value: '', label: 'Choose a finish…', disabled: true },
              // Headed groups: the colour finishes every product shares, then
              // the tile ranges, which only tiles take.
              ...colourKinds.map((x) => ({ value: x.key, label: x.label, group: 'Baffles · clouds · Fly · Pebble' })),
              ...tileKinds.map((x) => ({ value: x.key, label: x.label.replace(/^Ceiling tiles · /, ''), group: 'Ceiling tiles' })),
            ]}
            onChange={pick}
          />
        </div>
        {entry && <div className="mt-1"><Note small>Paints {entry.paints.join(', ')}.</Note></div>}
      </Field>

      {draft.ttype ? (
        <TileFace draft={draft} setDraft={setDraft} />
      ) : draft.family ? (
        <>
          <FinishPicker
            families={[draft.family]}
            family={draft.family}
            colour={draft.colour ?? null}
            onChange={(patch) => setDraft({ ...draft, ...patch })}
            colourLocked={false}
            showSeries={false}
          />
          {draft.family === 'signature-ombre' && (
            <Field label="Blend">
              <Select
                value={draft.blend ?? OMBRE_DEFAULT_BLEND}
                options={OMBRE_BLENDS.map((b) => ({ value: b, label: blendLabel(b) }))}
                onChange={(blend) => setDraft({ ...draft, blend: Number(blend) })}
              />
            </Field>
          )}
        </>
      ) : null}

      {paint ? <PaintInHand paint={paint} />
        : key ? <Note small>Choose {draft.ttype ? 'the face' : 'a colour'} to start painting.</Note>
          : null}
    </div>
  )
}

/** Pick from a set, or Custom — what the bucket's panel holds. */
export function PaintOptions() {
  const paint = useStore((s) => s.paint)
  const paintMode = useStore((s) => s.paintMode)
  const setPaintMode = useStore((s) => s.setPaintMode)
  const pickAgain = useStore((s) => s.pickAgain)

  return (
    <div className="space-y-3" data-paint-panel={paintMode}>
      <Choice
        cols={2}
        value={paintMode}
        options={[
          { value: 'pick', label: 'Pick from a set' },
          { value: 'custom', label: 'Custom' },
        ]}
        onChange={setPaintMode}
      />
      {paintMode === 'pick' ? (
        paint ? (
          <div className="space-y-2">
            <PaintInHand paint={paint} />
            <Note small>Click a set to paint it. One click is one undo step.</Note>
            <Button variant="outline" className="h-7 w-full" onClick={pickAgain} data-paint-pick-again>
              Pick another
            </Button>
          </div>
        ) : (
          <Note>Click a set on the ceiling to pick up its finish.</Note>
        )
      ) : (
        <CustomPicker />
      )}
      {/* Isolate is hidden for now (ISOLATE_OFFERED), so the note does not
          send anyone there to paint one tile. */}
      <Note small>
        {ISOLATE_OFFERED
          ? 'Paint goes on whole sets here; open a tile block in Isolate to paint one tile. Esc puts the tool down.'
          : 'Paint goes on whole sets. Esc puts the tool down.'}
      </Note>
    </div>
  )
}
