import { useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { depthRangeOf,
  BAFFLE_TYPES, BAFFLE_SHARED, COLOUR_FAMILIES,
  baffleWidths, baffleExtent, familySwatches, parseWidth,
  fitSizeMm, openingSizeMm, openingModelParams, OPENING_LENGTH,
  MODEL_SPACING, modelPitch, runLimits, modelMinDropMm, modelFinFamilies,
  defaultDepthMm, baffleSwatches, baffleFamilyLabel, baffleThicknessLabel, baffleTypesOffered,
  MODEL_SIZE_LIMITS, baffleRequired, borrowsModel, modelTypeOf,
  OMBRE_BLENDS, OMBRE_DEFAULT_BLEND, blendLabel, shapeMirrors,
} from '../lib/catalog.js'
import { gateOf } from '../lib/gate.js'
import { FABRICS, subscribe as subscribeFabrics, fabricURL } from '../lib/fabrics.js'
import {
  MODELS, getModelEntry, subscribe as subscribeModels, statusOf, errorOf,
} from '../lib/models.js'
import { useStore } from '../lib/store.js'
import { toMm } from '../lib/units.js'
import ColourCorePicker from './ColourCorePicker.jsx'
import FinishViewer, { DetailButton } from './FinishViewer.jsx'
import TextileColourPicker from './TextileColourPicker.jsx'
import OmbrePicker from './OmbrePicker.jsx'
import { gridOf } from '../lib/grid.js'
import { Field, Choice, Stepper, HeightStepper, SliderStepper, Select, Note, Button, LockedBlock, SubLabel, SWATCHES, SWATCH, DropdownChoices } from './bits.jsx'

/**
 * The parameter editor for a baffle set.
 *
 * Shared by the left panel (editing the brush — defaults for the next set
 * placed) and the right panel (editing the selected set). Keeping it in one
 * place is deliberate: two copies of a form like this drift, and the drift is
 * silent — a control that edits a field the other side never reads just
 * quietly does nothing.
 */

// An unanswered field has no figure to show. "null mm" beside a row of
// unselected buttons reads as a bug rather than as a question.
const mm = (v) => (v == null ? '—' : `${v} mm`)
const mmOpts = (arr) => arr.map((v) => ({ value: v, label: String(v) }))

/** Subscribes to the fabric store so uploads appear without a reload. */
function useFabrics() {
  return useSyncExternalStore(
    subscribeFabrics,
    () => FABRICS,
    () => FABRICS
  )
}

export function swatchStyle(sw) {
  if (sw.fabric) {
    const url = fabricURL(sw.fabric.id)
    return url ? { backgroundImage: `url(${url})`, backgroundSize: 'cover' } : { background: '#5b6770' }
  }
  if (sw.from) return { background: `linear-gradient(90deg, ${sw.from}, ${sw.to})` }
  // The photo itself, where a swatch is one (Univic Strip, VMT's Wood Classic
  // and Concrete): the real face, with its colour beneath it for the moment
  // before it has loaded. Before the flat hex, which Concrete has as well.
  if (sw.thumb) {
    return {
      backgroundImage: `url(${sw.thumb}), linear-gradient(160deg, ${sw.base ?? sw.hex}, ${sw.grain ?? sw.hex})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  }
  if (sw.hex) return { background: sw.hex }
  if (sw.base) return { background: `linear-gradient(160deg, ${sw.base}, ${sw.grain})` }
  return { background: '#5b6770' }
}

/**
 * Colour family, then a swatch from it. Uploaded fabrics join their family.
 *
 * `showSeries` false leaves the family's own box off — the Paint panel's
 * Custom picker asks for the finish itself, in one list with the tile ranges,
 * and only borrows the colour half of this.
 */
export function FinishPicker({ families, family, colour, onChange, colourLocked = true, showSeries = true, btype = null }) {
  const fabrics = useFabrics()
  // The series' "View in detail" — every finish big (FinishViewer). Before any
  // return below: a hook runs on every render or none.
  const [viewing, setViewing] = useState(false)
  // `btype`, for a catalogue baffle: its own part of a family (VMT's eight
  // Wood Classic codes) and its own name for one (the Coloured PET Blade's
  // "Coloured HD PET") — see baffleSwatches and baffleFamilyLabel. Without
  // it (the Paint panel), every family whole, by its own name.
  const swatchesOf = (f) => (btype ? baffleSwatches(btype, f, fabrics) : familySwatches(f, fabrics))
  const nameOf = (f) => (btype ? baffleFamilyLabel(btype, f) : COLOUR_FAMILIES[f]?.label ?? f)
  const swatches = swatchesOf(family)
  const current = swatches.find((s) => s.code === colour)

  const familyField = (
    <Field label="Series" summary={family ? nameOf(family) : null}
      help="Selecting a series automatically selects its first colour. Hover over a swatch or open View in detail to compare finishes at a larger scale.">
      <Select
        value={family}
        options={[
          // shown while no series is chosen — never offered as a row
          { value: '', label: 'Choose a series…' },
          ...families.map((f) => ({ value: f, label: nameOf(f) })),
        ]}
        /* the family's first swatch comes with it: a colour code from the old
           family is not one the new family publishes, and a finish naming a
           colour its family has never heard of renders as neither */
        onChange={(f) => onChange({ family: f, colour: swatchesOf(f)[0]?.code ?? null })}
      />
    </Field>
  )

  // NO SERIES YET: the colour waits for it, like every later field waits for the
  // one above. Series and Colour share one lock block with the rest of the
  // panel, so without this they opened together and Colour sat unlocked — an
  // empty grid — below an unanswered Series. It was hidden while the Series box
  // showed "Solid Coloured PET" for nothing chosen, which read as answered.
  //
  // Its lock comes FROM THE PANEL, which knows whether this is the field that
  // should say what it is waiting for or one that should only dim — only the
  // topmost locked field speaks. Deciding here gave two explanations at once.
  if (family == null) {
    return (
      <>
        {showSeries && familyField}
        <Field label="Colour" hint="—" locked={colourLocked}>
          <div className="h-7" />
        </Field>
      </>
    )
  }

  // An ombré is a base colour and the overlay it fades into — two steps, like
  // the weave, and 106 of them.
  if (COLOUR_FAMILIES[family]?.kind === 'colour-core-ombre') {
    return (
      <>
        {showSeries && familyField}
        <OmbrePicker colour={colour} onChange={(patch) => onChange({ family, ...patch })} />
      </>
    )
  }

  // Designer Textile is 275 panels — five fabrics by 55 shades — which is a
  // wall rather than a grid. Picked COLOUR FIRST here: every shade on screen at
  // once under its group heading, then the five weaves as thumbnails of the
  // colour just chosen. Still written as one code.
  //
  // Baffles, clouds and tiles all pick it this way now.
  if (COLOUR_FAMILIES[family]?.sheet) {
    return (
      <>
        {showSeries && familyField}
        <TextileColourPicker colour={colour} onChange={(patch) => onChange({ family, ...patch })} />
      </>
    )
  }

  // Colour Core is a colour and a weave, not one swatch out of a grid.
  if (COLOUR_FAMILIES[family]?.kind === 'colour-core') {
    return (
      <>
        {showSeries && familyField}
        <ColourCorePicker colour={colour} onChange={(patch) => onChange({ family, ...patch })} />
      </>
    )
  }

  return (
    <>
      {showSeries && <Field label="Series" summary={family ? nameOf(family) : null}
        help="Selecting a series automatically selects its first colour. Hover over a swatch or open View in detail to compare finishes at a larger scale.">
        <Select
          value={family}
          options={[
          // shown while no series is chosen — never offered as a row
          { value: '', label: 'Choose a series…' },
          ...families.map((f) => ({ value: f, label: nameOf(f) })),
        ]}
          /* the family's first swatch comes with it: a colour code from the
             old family is not one the new family publishes, and a finish that
             names a colour its family has never heard of renders as neither */
          onChange={(f) => onChange({ family: f, colour: swatchesOf(f)[0]?.code ?? null })}
        />
      </Field>}

      <Field label="Colour" hint={current?.label ?? current?.code ?? '—'}>
        <div className={SWATCHES}>
          {swatches.map((sw) => (
            <button
              key={sw.code}
              type="button"
              title={sw.label ?? sw.code}
              /* the family travels with the colour — see finFinish(): a colour
                 paired with someone else's family resolves to that family's
                 first swatch, so every swatch here would paint the same thing */
              onClick={() => onChange({ family, colour: sw.code })}
              style={swatchStyle(sw)}
              className={`${SWATCH} ${
                colour === sw.code ? 'ring-2 ring-accent' : 'ring-1 ring-line'
              }`}
            />
          ))}
        </div>
        {/* VIEW IN DETAIL: "we want a view in detail modal for every product" —
            the series' finishes big, in the faces their swatches wear */}
        {swatches.length > 0 && (
          <DetailButton name="baffles" hint={`${swatches.length} ${nameOf(family)} finish${swatches.length === 1 ? '' : 'es'}`} onOpen={() => setViewing(true)} />
        )}
        {viewing && (
          <FinishViewer
            kind="baffles"
            title={nameOf(family)}
            subtitle="Click any finish to select it."
            groups={[{ id: family, label: nameOf(family), items: swatches.map((sw) => ({ code: sw.code, name: sw.label ?? sw.code, sub: sw.label && sw.label !== sw.code ? sw.code : null, style: swatchStyle(sw) })) }]}
            value={colour}
            onPick={(code) => onChange({ family, colour: code })}
            onClose={() => setViewing(false)}
          />
        )}
        {COLOUR_FAMILIES[family]?.userFabrics && !fabrics.length && (
          <Note>Fabrics you add appear here — see Fabrics in the top bar.</Note>
        )}
      </Field>
    </>
  )
}

/** Subscribes to the model registry so load state and errors show up live. */
function useModels() {
  return useSyncExternalStore(subscribeModels, () => MODELS, () => MODELS)
}

/**
 * Where a baffle's geometry comes from: the catalogue, or a file dropped into
 * assets/models/baffles.
 *
 * Without this control a model in that folder is measured into the manifest and
 * then unreachable — there is nothing in the app that would ever render it.
 */
function withoutFinFinishes(finOverrides) {
  const kept = {}
  let cleared = 0
  for (const [index, ov] of Object.entries(finOverrides ?? {})) {
    const { family, colour, ...rest } = ov
    if (family !== undefined || colour !== undefined) cleared++
    if (Object.keys(rest).length) kept[index] = rest
  }
  return { kept, cleared }
}

/** How many fins in this set carry a finish of their own. */
function finishOverrideCount(finOverrides) {
  return withoutFinFinishes(finOverrides).cleared
}

/**
 * The finish of the WHOLE set — the same control a single fin gets, one scope up.
 *
 * There used to be a Model's own / Catalogue switch in front of this, and the
 * swatches only appeared once it was flipped: selecting "All" showed a toggle
 * and no way to colour anything, which is not an option anyone goes looking
 * for. Now the picker is simply there, exactly as it is for a fin.
 *
 * An imported set that has not been given a finish yet shows an empty
 * selection, again like a fin: the file's own materials are what "nothing
 * picked" looks like. Picking a swatch is what adopts the catalogue, so the
 * flag that used to be a button is now a consequence of the choice.
 */
export function SetFinish({ params, onChange, blank = false, colourLocked }) {
  const p = params
  const bt = BAFFLE_TYPES[p.btype] ?? BAFFLE_TYPES.vmt
  // how many fins carry a finish of their own — this picker is about to
  // replace them, and says so
  const finFinishes = finishOverrideCount(p.finOverrides)

  // A catalogue set always has a finish. A model set has one only once it has
  // been chosen, because until then its fins are still wearing the file's.
  const chosen = !p.model || borrowsModel(p) || !!p.finishAll

  // The finish here is the SET's finish, so it paints every fin — a fin that
  // was given its own colour included. Leaving those behind would mean the
  // whole-set colour visibly failed to apply to the whole set.
  const setFinish = (patch) => {
    const next = p.model && !borrowsModel(p) ? { ...patch, finishAll: true } : patch
    if (!finFinishes) return onChange(next)
    onChange({ ...next, finOverrides: withoutFinFinishes(p.finOverrides).kept })
  }

  return (
    <>
      <FinishPicker
        // a model's are its type's too — a Blade on its own file is Solid
        // Coloured PET alone (modelFinFamilies)
        families={p.model && !borrowsModel(p) ? modelFinFamilies(p) : bt.families}
        // THE BRUSH SHOWS WHAT IS CHOSEN, which is nothing until it is. A
        // placed model set with no finish of its own opens on the first family
        // so its colours are one click away; the brush used to do the same, and
        // its Series box read "Solid Coloured PET" while the line above it said
        // Series was still to choose. Noticed once Baffle height had a default,
        // which brings you to this field a step sooner.
        family={blank ? p.family : (chosen ? p.family : modelFinFamilies(p)[0])}
        colour={chosen ? p.colour : null}
        onChange={setFinish}
        colourLocked={colourLocked}
        // the type's own swatches and names on a model set too: a Blade on its
        // file reads its series as the Blade does
        btype={p.btype}
      />

      {/* Signature Ombré's split — "Blend" in the live configurator: 30/70,
          40/60 or 50/50. Comes answered, at 30/70. */}
      {p.family === 'signature-ombre' && chosen && (
        <Field label="Blend" help="How the fade is split between the pale end and the full colour."
          summary={blendLabel(p.blend ?? OMBRE_DEFAULT_BLEND)}>
          <div data-ombre-blend>
            <Select
              value={p.blend ?? OMBRE_DEFAULT_BLEND}
              options={OMBRE_BLENDS.map((b) => ({ value: b, label: blendLabel(b) }))}
              onChange={(blend) => onChange({ blend: Number(blend) })}
            />
          </div>
        </Field>
      )}

      {p.model && !chosen && (
        <Note>Until a colour is picked, every fin keeps the material the file was authored with.</Note>
      )}

      {finFinishes > 0 && (
        <Note tone="warn">
          {finFinishes} fin{finFinishes === 1 ? ' has' : 's have'} their own colour. Picking one
          here repaints the whole set, those included.
        </Note>
      )}
    </>
  )
}

/**
 * `finish` is off when the caller is already showing SetFinish somewhere else —
 * the focus editor puts it beside the selection, so repeating it in the form
 * below would be two controls for one value.
 */

// ---------------------------------------------------------------------------
// the product: type, then shape, then the dimensions the workbook publishes
// ---------------------------------------------------------------------------

/**
 * A type or shape is buildable when a model file sits in the tree for it —
 * assets/models/baffles/<Type>/<Shape>.fbx. Everything the workbook lists is
 * still shown; what has no file is offered as coming soon, which is truer than
 * omitting a product that exists on paper.
 */
function useAvailability() {
  const models = useModels()
  // A type that borrows another's files (VMT, Blade's) is ready when they are.
  return {
    forType: (btype) => models.filter((m) => m.type === modelTypeOf(btype)),
    forShape: (btype, shape) => models.find((m) => m.type === modelTypeOf(btype) && m.shape === shape) ?? null,
  }
}

/**
 * Adopt a type/shape pair, bringing its model with it.
 *
 * `blank` is the brush: choosing a type there chooses ONLY the type. Picking
 * its first shape on the user's behalf is what "nothing is pre-selected" is
 * meant to stop, and it would carry a model in with it.
 */
function pickProduct(onChange, avail, btype, shape, blank = false) {
  if (blank) { onChange({ btype, shape: null, model: null, modelName: null }); return }
  const model = shape ? avail.forShape(btype, shape) : (avail.forType(btype)[0] ?? null)
  onChange({ btype, shape: shape ?? null, model: model?.id ?? null, modelName: model?.name ?? null })
}

function TypeField({ params: p, onChange, blank = false }) {
  const avail = useAvailability()
  const dropdown = useContext(DropdownChoices)

  return (
    <Field label="Baffle type" summary={BAFFLE_TYPES[p.btype]?.label ?? null}>
      {/* A dropdown in the editor (see DropdownChoices), buttons elsewhere. */}
      {dropdown ? (
        <Select
          value={p.btype ?? ''}
          options={[
            { value: '', label: 'Choose…', disabled: true },
            // the types offered — not Box and Embossed (`withdrawn`)
            ...baffleTypesOffered().map((key) => [key, BAFFLE_TYPES[key]]).map(([key, t]) => {
              const ready = avail.forType(key).length > 0
              return { value: key, label: t.label, disabled: !ready, note: ready ? undefined : 'no model yet' }
            }),
          ]}
          onChange={(key) => pickProduct(
            onChange, avail, key, blank ? null : (BAFFLE_TYPES[key].shapes ? Object.keys(BAFFLE_TYPES[key].shapes)[0] : null), blank,
          )}
        />
      ) : (
      <div className="grid grid-cols-2 gap-1.5">
        {baffleTypesOffered().map((key) => [key, BAFFLE_TYPES[key]]).map(([key, t]) => {
          const ready = avail.forType(key).length > 0
          return (
            <Button
              key={key}
              active={p.btype === key}
              disabled={!ready}
              title={ready ? t.label : t.label + ' — no model yet'}
              className="h-7 px-0"
              onClick={() => pickProduct(
                onChange, avail, key, blank ? null : (t.shapes ? Object.keys(t.shapes)[0] : null), blank,
              )}
            >
              {/* its short name: the first word of "Coloured PET Blade" was
                  "Coloured", which names no product */}
              {t.short ?? t.label.split(' ')[0]}
            </Button>
          )
        })}
      </div>
      )}
      {p.btype != null && !avail.forType(p.btype).length && (
        <div className="mt-1.5">
          <Note tone="warn">
            No model for this type yet. Drop one into assets/models/baffles/ under a folder
            named for the type and it appears here.
          </Note>
        </div>
      )}
    </Field>
  )
}

function ShapeField({ params: p, onChange }) {
  const avail = useAvailability()
  const dropdown = useContext(DropdownChoices)
  const bt = BAFFLE_TYPES[p.btype]
  if (!bt?.shapes) return null

  return (
    <Field
      label="Shape"
      summary={bt.shapes[p.shape]?.label ?? null}
      // THE FIELDS' HELP, from the walkthrough review's proposed copy: the tour
      // is ten cards now, and what its cards said about each question is said
      // here, on hover over the question's name.
      help="Linear baffles have constant depth; Tapered changes depth from end to end, while Flow undulates. Alternate mirrored reverses every second baffle."
    >
      {dropdown ? (
        <Select
          value={p.shape ?? ''}
          options={[
            { value: '', label: 'Choose…', disabled: true },
            ...Object.entries(bt.shapes).map(([key, sh]) => {
              const ready = !!avail.forShape(p.btype, key)
              return { value: key, label: sh.label, disabled: !ready, note: ready ? undefined : 'no model yet' }
            }),
          ]}
          onChange={(key) => pickProduct(onChange, avail, p.btype, key)}
        />
      ) : (
      <div className="grid grid-cols-3 gap-1.5">
        {Object.entries(bt.shapes).map(([key, sh]) => {
          const ready = !!avail.forShape(p.btype, key)
          return (
            <Button
              key={key}
              active={p.shape === key}
              disabled={!ready}
              title={ready ? sh.label : sh.label + ' — no model yet'}
              className="h-7 px-0"
              onClick={() => pickProduct(onChange, avail, p.btype, key)}
            >
              {sh.label}
            </Button>
          )
        })}
      </div>
      )}
    </Field>
  )
}

/**
 * Fin count, capped at what the ceiling can hold.
 *
 * The cap is the point: update() refuses a run that will not fit, and refuses it
 * silently, so an uncapped control would just snap back.
 */
function CountField({ params: p, onChange, locked = null, blank = false }) {
  const room = useStore((s) => s.room())
  const limits = runLimits(p, gridOf(room))
  const maxCount = Math.min(24, limits.maxCount)
  // Asked BEFORE the spacing, so the cap is only a rough one until the gap is
  // in, and can tighten under a count already chosen — and a thickness or
  // length changed afterwards tightens it too. On a placed set update() would
  // refuse such a run; on the brush nothing would, and Place would then
  // silently do nothing. So the brush's count comes down to what fits, in step
  // with the warning below. Only the brush: a placed set never holds a run
  // that does not fit.
  useEffect(() => {
    if (blank && !locked && Number.isFinite(maxCount) && p.count > Math.max(1, maxCount)) {
      onChange({ count: Math.max(1, maxCount) })
    }
  }, [blank, locked, maxCount, p.count]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* "change 'no. of fins' to 'no. of baffles' without changing its
          actual functionality": the words only. It still counts the fins of
          one run, as `count` always has (it was "Fins in the baffle", and
          before that "Baffles in the set"). */}
      <Field
        label="No. of baffles"
        help="How many baffles in this baffle set. Its footprint grows with it."
        locked={locked}
        summary={p.count == null ? null : `${p.count} ${p.count === 1 ? 'baffle' : 'baffles'}`}
      >
        <Stepper
          value={Math.min(p.count, Math.max(1, maxCount))}
          min={1} max={Math.max(1, maxCount)} step={1}
          unit={p.count === 1 ? 'baffle' : 'baffles'}
          onChange={(count) => onChange({ count })}
        />
      </Field>
      {/* Not while the field is locked. runLimits measures a fin that has no
          length or spacing yet, so the cap it reports is arithmetic on blanks —
          a warning about a run nobody has described. */}
      {!locked && maxCount < 24 && (
        <Note tone="warn">
          Limited by the ceiling: this baffle set holds {maxCount} baffle{maxCount === 1 ? '' : 's'}.
        </Note>
      )}
    </>
  )
}

/**
 * Spacing: the four the workbook publishes, and anything else in range.
 *
 * The four were the whole offer, which is fine until the gap you want is 120.
 * reconcile has never held spacing to that list — it clamps to a RANGE — so a
 * value off the list was always legal and there was simply no way to type one.
 *
 * THE RANGE IS NOT THE SAME FOR EVERY SET. reconcile gives a catalogue run
 * 50–200 mm, scaled for 25 mm fins, and a model run 0–2000, because the
 * catalogue's numbers are far too tight for a metre-wide object. This reads the
 * same two, or they would drift apart and the stepper would offer values the
 * store then quietly changed.
 *
 * And the CEILING caps it above that: runLimits knows how far apart this many
 * fins of this length can sit and still fit. Offering more would be offering a
 * run that cannot be placed — the same bargain the fin count makes.
 *
 * EDGE TO EDGE ONLY. Edge-to-edge is the clear gap the workbook quotes, and the
 * one number stored. A centre-to-centre box beside it (the pitch a setting-out
 * drawing quotes, the gap plus the fin's own width) was taken out: "Remove
 * centre to centre spacing input field in baffles". The pitch is still worked
 * out from the gap where the geometry needs it (acrossUnitMm, pitchOf).
 */
function SpacingField({ params: p, onChange, locked = null, blank = false }) {
  const room = useStore((s) => s.room())
  const limits = runLimits(p, gridOf(room))
  const range = p.model && !borrowsModel(p) ? MODEL_SPACING : { min: 50, max: 200 }
  const capped = Number.isFinite(limits.maxSpacing)
    ? Math.min(range.max, limits.maxSpacing)
    : range.max
  const max = Math.max(range.min, capped)
  // The brush's spacing comes down to what fits when the count or the fin
  // above it changes afterwards — see the same in CountField.
  useEffect(() => {
    if (blank && !locked && p.spacing != null && p.spacing > max) onChange({ spacing: max })
  }, [blank, locked, max, p.spacing]) // eslint-disable-line react-hooks/exhaustive-deps
  // A preset the ceiling cannot take is not offered. A button that snaps back
  // is worse than no button.
  const opts = BAFFLE_SHARED.spacings.filter((v) => v >= range.min && v <= max)
  const start = Math.min(max, 100)

  return (
    <>
      <Field
        label="Baffle spacing"
        hint={mm(p.spacing)}
        help="Spacing is the clear gap between baffles, measured edge to edge. Baffle count and spacing affect the set’s footprint; the ceiling size may limit the count."
        locked={locked}
      >
        {/* The workbook's own measure, so its four figures belong under it. */}
        <SubLabel>Edge to edge</SubLabel>
        {!!opts.length && (
          <Choice
            cols={Math.min(4, opts.length)}
            value={p.spacing}
            options={mmOpts(opts)}
            custom="Other — typed below"
            onChange={(spacing) => onChange({ spacing })}
          />
        )}
        {/* Anything in between. Nothing lights above when the value is not one
            of the four, which is exactly right: the buttons are shortcuts, not
            the range. */}
        <div className={opts.length ? 'mt-1.5' : ''}>
          <Stepper
            value={p.spacing}
            min={range.min} max={max} step={5}
            startAt={start}
            unit="mm"
            onChange={(spacing) => onChange({ spacing })}
          />
        </div>
      </Field>
      {!locked && max < range.max && (
        <Note tone="warn">
          Limited by the ceiling: this baffle set allows up to {max} mm edge to edge.
        </Note>
      )}
    </>
  )
}

/**
 * How high a baffle may hang, in millimetres.
 *
 * FLOORED AT THE MODEL'S OWN HARDWARE. Hang it shallower and the clamps come
 * through the slab, and the renderer refuses to go higher anyway — modelFins
 * does its own `Math.max(drop, hardwareTop)` — so a control that offered less
 * would be showing a number the scene does not use.
 *
 * Exported because A SINGLE FIN HANGS AT ITS OWN HEIGHT TOO, and had its own
 * copy of this: a hardcoded 50–1200 with no hardware floor, so the fin control
 * could read 50 mm while the fin in front of you hung at the clamp height. The
 * floor is the set's, because a fin hangs from the set's model.
 */
export function dropRangeMm(p) {
  const entry = p?.model ? getModelEntry(p.model) : null
  const hardware = modelMinDropMm(entry, p?.sizeMm)
  return {
    min: Math.max(Math.round(BAFFLE_SHARED.drop.min * 1000), hardware),
    max: Math.round(BAFFLE_SHARED.drop.max * 1000),
    hardware,
  }
}

/** The note that goes with it, wherever the control is shown. */
export function DropNote({ params: p }) {
  const { min, hardware } = dropRangeMm(p)
  if (!(hardware > BAFFLE_SHARED.drop.min * 1000)) return null
  return (
    <Note>
      Measured to the top of the fin. It cannot hang closer than {min} mm — that is the
      height of the model&apos;s own clamps.
    </Note>
  )
}

// `slider`: always a slider over the box. Isolate asked for it — "make the
// suspension height in the modal a slider" — when HeightStepper gave the box
// outside the editor. HeightStepper is a slider everywhere now ("make the
// suspension on the sidebar a slider"), so both ways it is one.
function DropField({ params: p, onChange, locked = null, slider = false }) {
  const { min, max } = dropRangeMm(p)
  const Control = slider ? SliderStepper : HeightStepper

  return (
    <>
      <Field label="Suspension height" locked={locked}
        help="Slab to top of baffle, 50–1200 mm. The field shows clamp limits. Hardware is indicative."
        summary={p.drop == null ? null : `${Math.max(Math.round(p.drop * 1000), min)} mm`}>
        <Control
          value={Math.max(Math.round(p.drop * 1000), min)}
          min={min} max={max}
          step={10} unit="mm"
          onChange={(v) => onChange({ drop: v / 1000 })}
        />
      </Field>
      {!locked && <DropNote params={p} />}
    </>
  )
}

/**
 * `finish` is off when the caller already shows SetFinish elsewhere — the focus
 * editor puts it beside the selection, so repeating it here would be two
 * controls for one value.
 */
export default function BaffleFields({
  params,
  onChange,
  finish = true,
  // Show Pattern only for a finish that fades along the baffle. Asked for on
  // the left sidebar, where the control was landing in front of people setting
  // up a plain colour, for which it does nothing they can see.
  //
  // Worth knowing if this is ever widened: mirroring is NOT ombre-only in
  // effect. It reverses wood grain and embossed patterns too, so gating it
  // takes that away from those finishes as well.
  patternForOmbreOnly = false,
  // The brush, where a field nobody has chosen must stay unchosen.
  blank = false,
  // (There is no single-fin copy of this panel any more. It stood beside one
  // fin with some of the set's fields; then "nothing other than [the
  // suspension] can be changed for when the single fin is selected", so the
  // set editor hides it while a fin is picked — see SetEditor and FinEditor.)
  //
  // Inside the focus modal, where the baffle is the whole subject. What it is
  // and which way the run lies are decisions taken before you get here, so they
  // are not offered again beside a close-up of one product.
  inFocus = false,
  // THE FILL BUTTONS, BELOW DIRECTION, the brush's own (LeftPanel hands them
  // in). They sat in the X × Y that was here — "the x y thing will shifted
  // below baffle direction" — and stay where it was now it is gone: "remove x
  // y thing from baffle altogether". Nothing elsewhere — a placed set has
  // neither.
  fill = null,
}) {
  const p = params
  const bt = BAFFLE_TYPES[p.btype] ?? BAFFLE_TYPES.blade
  const widths = baffleWidths(p)
  const extent = baffleExtent(p)
  const w = parseWidth(p.width)
  // parseWidth answers 150 for a width nobody has set, which would show as a
  // depth already chosen beside buttons that are all unselected
  const depthLabel = p.width == null ? '—' : (w.a === w.b ? mm(w.a) : w.a + '–' + w.b + ' mm')
  const depthRange = depthRangeOf(p)

  // Which fields this copy of the panel shows, in one place. Three surfaces ask
  // for three different subsets, and spelling the rules out here beats reading
  // them off a scatter of negations further down.
  //
  //                      type  shape  dims  direction  spacing  susp  pattern
  //   left defaults       yes   yes   yes     yes       yes      yes   ombre only
  //   right, whole set    yes   yes   yes     yes       yes      yes   always
  //   focus, whole baffle  -     -    yes      -        yes      yes   ombre only
  //
  // A single fin selected shows none of it: the fin's own panel offers its
  // suspension height alone (FinEditor). `dims` is thickness, length and height.
  // Which way the run LIES, which is not the same as the angle it is at: Rotate
  // steps a quarter turn at a time, so two presses leave a vertical run at 180.
  // That is the same axis, and folding it to 0 keeps a button lit rather than
  // dropping the field to "unchosen" for a set plainly lying one way.
  const lies = p.rot == null ? null : p.rot % 180
  const showType = !inFocus
  const showShape = showType
  const showDirection = !inFocus
  const showSpacing = true
  const showDrop = true
  const showDims = true
  const ombreOnlyPattern = patternForOmbreOnly || inFocus
  // Read from the SET's family, not the selected fin's — see the field itself.
  // And always for a Flow (wave) or Tapered run, whatever its finish: there
  // Alternate mirrored turns the SHAPE of every other fin — "needs to be
  // activated and placed in the side bar for the wave and the tapered".
  const showPattern = !ombreOnlyPattern || COLOUR_FAMILIES[p.family]?.kind === 'colour-core-ombre' || shapeMirrors(p)

  // One question at a time — see lib/gate.js. Every field stays on screen and
  // locks until the answers above it exist, in the order REQUIRED already
  // declares, so the staircase and the "still to choose" line on Place can
  // never disagree about what is outstanding.
  //
  // A type with no shapes drops Shape from its own chain, and `gate.before`
  // then leaves Direction free rather than waiting for a question that range
  // never asks. Baffle type heads the chain — the brush opens without one —
  // and is never locked itself: it is the first question, and the answer
  // everything else descends from.
  //
  // On the other three surfaces this costs nothing: a set that has been placed
  // has answered all of REQUIRED (that is what Place waits for), so every gate
  // reads null and the panel is exactly what it was.
  //
  // THE FIN FIRST — see REQUIRED in lib/catalog.js. Asked for as "type, shape,
  // thickness, length, height, alternate direction option, and everything
  // after that": the fin's thickness, length and height; Pattern; then, as
  // before, direction, how many and how far apart, the finish, and the
  // suspension height last, because it is optional.
  const gate = gateOf(p, baffleRequired(p))
  const waits = {
    thickness: gate.before('thickness'),
    length: gate.before('length'),
    width: gate.before('width'),
    // Not in the chain — it always has a value — so it waits on the field
    // above it, the height.
    mirror: gate('width'),
    rot: gate.before('rot'),
    // not in the chain either: it waits on the direction above it
    count: gate('rot'),
    spacing: gate.before('spacing'),
    finish: gate.before('family'),
    // inside the finish block, after Series: open only once a series is chosen
    colour: gate.before('colour'),
    drop: gate('colour'),
  }
  // Only the topmost locked field says what it is waiting for; the rest just
  // dim. See Field: a string explains, `true` is silent.
  //
  // THE ORDER LISTS WHAT THIS COPY OF THE PANEL RENDERS, and only that. Four
  // surfaces show four different subsets, and handing the explanation to a
  // field that is not on screen — Pattern, which the left sidebar hides for a
  // finish that does not fade — leaves every locked field dimmed in silence
  // with nothing anywhere saying why.
  const order = [
    ...(showDims ? ['thickness', 'length', 'width'] : []),
    ...(showPattern ? ['mirror'] : []),
    ...(showDirection ? ['rot'] : []),
    'count',
    ...(showSpacing ? ['spacing'] : []),
    ...(finish ? ['finish', 'colour'] : []),
    ...(showDrop ? ['drop'] : []),
  ]
  const first = order.find((k) => waits[k])
  const lock = (k) => (waits[k] ? (k === first ? waits[k] : true) : null)

  return (
    <div className="space-y-3.5">
      {showType && <TypeField params={p} onChange={onChange} blank={blank} />}
      {showShape && <ShapeField params={p} onChange={onChange} />}

      {/* THE FIN FIRST, asked for as "type, shape, thickness, length, height,
          alternate direction option, and everything after that": the fin's
          thickness, length and height; Pattern; then which way the run lies,
          how many and how far apart; the finish; the suspension height. The
          spacing still comes after the thickness and length it is set against.
          See REQUIRED in lib/catalog. */}
      {showDims && (
      <Field label="Thickness" hint={p.thickness == null ? '—' : baffleThicknessLabel(p.btype, p.thickness)} locked={lock('thickness')}
        help="Thickness options appear after the type and shape are selected.">
        {/* by the type's own names where it has them: VMT's "20 mm HD" and
            "40 mm PET Wool", from the baffle collection sheet */}
        <Choice
          cols={Math.min(4, bt.thicknesses.length)}
          value={p.thickness}
          options={bt.thicknesses.map((t) => ({ value: t, label: bt.thicknessLabels?.[t] ?? String(t) }))}
          onChange={(thickness) => onChange({ thickness })}
        />
      </Field>
      )}

      {showDims && (
      <Field label="Baffle length" hint={mm(p.length)} help="The horizontal length of each fin."
        locked={lock('length')}>
        <Choice cols={4} value={p.length} options={mmOpts(bt.lengths)} onChange={(length) => onChange({ length })} />
      </Field>
      )}

      {showDims && (
      <Field
        label="Baffle height"
        hint={depthLabel}
        locked={lock('width')}
        help={'Baffle height is the depth of each baffle. Available heights depend on your selected dimensions.'
          + (depthRange
            ? ' This shape’s depth varies along the baffle and scales with the figure you set.'
            : p.shape === 'flow'
              ? ' A Flow baffle is 75 mm deep at one end and 300 mm at the other.'
              : '')}
      >
        {/* EVEN ONE HEIGHT IS A BUTTON: Flow's 75-300 — "the 75-300 needs to
            be a button, actually 75 is height of shorter end 300 the height
            of longer end". It was a sentence, then a stepper over the range. */}
        {widths.length >= 1 && (
          <Choice
            // never wider than a third: Flow's one button is the size of a
            // taper's, not a bar across the panel
            cols={Math.min(5, Math.max(3, widths.length))}
            value={p.width}
            options={widths.map((v) => ({ value: v, label: String(v) }))}
            // a height typed in between only where the shape is sold as a
            // range (Flow); Standard and Tapered are the sheet's heights alone
            custom={depthRange ? 'Other — typed below' : undefined}
            onChange={(width) => onChange({ width })}
          />
        )}
        {/* The sizes above are shortcuts; this is the range they are drawn
            from. The figure is the fin at its DEEPEST — for a taper the hint
            above shows both ends of what that gives. Nothing lights up when
            the depth is not one of the published sizes, which is right. */}
        {depthRange && (
          <div className={widths.length > 1 ? 'mt-1.5' : ''}>
            <Stepper
              value={p.width == null ? null : Math.max(w.a, w.b)}
              min={depthRange.min}
              max={depthRange.max}
              step={depthRange.step}
              startAt={defaultDepthMm(p) ?? depthRange.max}
              unit="mm"
              onChange={(width) => onChange({ width })}
            />
          </div>
        )}
      </Field>
      )}

      {/* showPattern reads the SET's family, not the selected fin's: mirroring
          alternates the whole run, so it is the run's finish that decides
          whether there is anything to see. A single fin wearing an ombre inside
          a plain set does not bring the control back. */}
      {showPattern && (
        <Field
          label="Pattern"
          help={shapeMirrors(p)
            ? 'Alternate turns every second fin round, so the wave or taper goes one way, then the other.'
            : 'Alternate mirrors every second baffle, so a directional finish reverses down the baffle set.'}
          locked={lock('mirror')}
          summary={BAFFLE_SHARED.mirrors.find((m) => m.value === (p.mirror ?? 'straight'))?.label ?? null}
        >
          <Choice
            cols={2}
            value={p.mirror ?? 'straight'}
            options={BAFFLE_SHARED.mirrors}
            onChange={(mirror) => onChange({ mirror })}
          />
        </Field>
      )}

      {showDirection && (
        <Field
          label="Direction"
          hint={lies == null ? '—' : (lies === 0 ? 'Vertical' : 'Horizontal')}
          help="Which way the baffle set lies on the ceiling."
          locked={lock('rot')}
        >
          {/* `p.rot`, not `p.rot ?? 0`. Direction is a field somebody has to
              choose — it is in REQUIRED and Place stays faded until it is
              answered — so defaulting the DISPLAY to 0 lit Vertical under a
              question nobody had answered, beside a Place button whose tooltip
              still listed Direction as outstanding. The same trap the depth
              label fell into with parseWidth. */}
          <Choice
            cols={2}
            value={lies}
            options={[{ value: 0, label: 'Vertical' }, { value: 90, label: 'Horizontal' }]}
            onChange={(rot) => onChange({ rot })}
          />
        </Field>
      )}

      {fill}

      <CountField params={p} onChange={onChange} locked={lock('count')} blank={blank} />
      {showSpacing && <SpacingField params={p} onChange={onChange} locked={lock('spacing')} blank={blank} />}

      {/* SetFinish brings its own Fields — family, then the swatches, then
          whatever notes apply — so the block is wrapped rather than each one
          gated. Silent, because the locked field above it is already saying
          which answer everything is waiting on. */}
      {finish && (
        <LockedBlock locked={lock('finish')} className="space-y-3.5">
          <SetFinish params={p} onChange={onChange} blank={blank} colourLocked={lock('colour')} />
        </LockedBlock>
      )}

      {showDrop && <DropField params={p} onChange={onChange} locked={lock('drop')} slider={inFocus} />}

      {Number.isFinite(extent.length) && Number.isFinite(extent.width) ? (
        <Note>
          Set covers {toMm(extent.length)} × {toMm(extent.width)} mm
          {' · '}{p.count} fin{p.count === 1 ? '' : 's'}
        </Note>
      ) : (
        <Note>The set's footprint follows from the choices above.</Note>
      )}
    </div>
  )
}
