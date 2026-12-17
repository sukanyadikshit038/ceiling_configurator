// Paint: lay a finish on a placed set with one click — a finish picked off
// another set, or one chosen.
//
// Asked for: "there should be a paint option, thru which i can click on any
// model and it will be painted to our desire … custom or pick an existing
// paint … u will have to check for compatibility issue, u cannot paint ceiling
// tiles texture in baffles, cannot paint 600x600 into some other size". Decided
// with the user:
//
//   PICKED paint stays on its own product — picked off a cloud, it paints
//   clouds. CUSTOM paint (a finish, then its colour) goes on any product that
//   offers that finish.
//
//   A TILE's paint is its range and its face (veneer, perforation, artwork or
//   fabric), so a CT2 tile painted onto a Wood Classic block of the same size
//   makes it CT2. Picked off a tile, it paints that size only.
//
//   On the ceiling a click paints the WHOLE set, and clears the per-fin or
//   per-tile finishes inside it. In Isolate, one fin or one tile.
//
//   A PEBBLE is the one set painted a part at a time on the ceiling: a left
//   click paints the pebble under it, a right click the whole Pebble (and
//   clears its pebbles' own) — decided with the user. `part` is the pebble.
//
// COMPATIBILITY IS THE APP'S OWN. Whether a finish fits is not a second set of
// rules kept beside the first: the paint is applied to the set's params in a
// dry run through that product's own reconcile, which already drops a code the
// range, size or shape does not have. The paint fits when every painted field
// survives it. The only rules here are the user's: which product a paint may go
// on, and that a picked tile keeps its size.

import { COLOUR_FAMILIES, BAFFLE_TYPES, modelFinFamilies, borrowsModel, finFinish, blendLabel, baffleSwatches } from './catalog.js'
import { tileTypeOf, tileFinishOf, tileRangeMisfit, tileTypesOffered, TILE_SIZES, tileCountOk, tileCountWhy, reconcileTile } from './tiles.js'
import { CLOUD_FAMILIES } from './clouds.js'
import { FLY_OWN_FAMILIES, FLY_FABRICS, flyColourAt } from './fly.js'
import { PEBBLE_OWN_FAMILIES, PEBBLE_FABRICS, pebbleColourAt } from './pebble.js'
import { pebblePresetFor, presetName, PRESET_MODELS } from './pebblePresets.js'
import { flyPresetFor } from './flyPresets.js'

/** What a paint carries, per product: the finish, and nothing of the shape. */
export const PAINT_FIELDS = {
  baffles: ['family', 'colour', 'blend'],
  clouds: ['family', 'colour'],
  fly: ['family', 'colour'],
  pebble: ['family', 'colour'],
  tiles: ['ttype', 'wood', 'perforation', 'textile', 'pattern', 'patternSet'],
}

const TILE_FACE = ['wood', 'perforation', 'textile', 'pattern']

/** How a product is named in a sentence: "it paints clouds only". */
const PLURAL = { tiles: 'ceiling tiles', baffles: 'baffles', clouds: 'clouds', fly: 'Flys', pebble: 'Pebbles' }
const ONE = { tiles: 'a tile block', baffles: 'a baffle', clouds: 'a cloud', fly: 'a Fly', pebble: 'a Pebble' }

/** The colour families a baffle set can wear: its type's — a model on its type's own file too (modelFinFamilies). */
export const baffleFamiliesOf = (p) => (p?.model && !borrowsModel(p)
  ? modelFinFamilies(p)
  : BAFFLE_TYPES[p?.btype]?.families ?? [])

/** Which colour families a product offers, for a given set of it. */
function familiesOn(item) {
  if (item.type === 'baffles') return baffleFamiliesOf(item.params)
  if (item.type === 'clouds') return CLOUD_FAMILIES
  // Not Statement Solution: a Pebble or Fly wears it only as a preset, for
  // now, and a preset is not painted (see PEBBLE_OWN_FAMILIES).
  if (item.type === 'fly') return FLY_OWN_FAMILIES
  if (item.type === 'pebble') return PEBBLE_OWN_FAMILIES
  return []
}

/** "Blade baffles", "a cloud", "a Fly" — the target, in a refusal. */
function targetName(item) {
  if (item.type === 'baffles') return `${BAFFLE_TYPES[item.params?.btype]?.label ?? 'these'} baffles`
  return ONE[item.type] ?? 'this'
}

const familyName = (f) => COLOUR_FAMILIES[f]?.label ?? f
const sizeName = (s) => TILE_SIZES[s]?.label ?? s

/** A tile range's face, trimmed to what that range wears. */
function tileFace(ttype, f) {
  const spec = tileTypeOf(ttype)
  const pattern = spec.range === 'pattern'
  const fabric = spec.range === 'designerTextile'
  return {
    ttype,
    wood: !pattern && !fabric ? f.wood ?? null : null,
    perforation: !pattern && !fabric && spec.perforated ? f.perforation ?? null : null,
    textile: fabric ? f.textile ?? null : null,
    pattern: pattern ? f.pattern ?? null : null,
    patternSet: pattern ? f.patternSet ?? null : null,
  }
}

/** Is a tile face complete enough to be laid? */
function tileFaceComplete(face) {
  const spec = tileTypeOf(face.ttype)
  if (!face.ttype) return false
  if (spec.range === 'pattern') return !!(face.pattern || face.patternSet)
  if (spec.range === 'designerTextile') return !!face.textile
  return !!face.wood && (!spec.perforated || !!face.perforation)
}

/**
 * The paint on a placed set — or, with `part`, on one of its fins or tiles.
 *
 * Returns `{ paint }`, or `{ why }` when there is nothing to pick: a set with no
 * finish chosen yet, or an imported model still wearing its file's materials.
 */
export function pickPaint(item, part = null) {
  if (!item) return { why: 'Nothing there to pick.' }
  const p = item.params ?? {}
  const base = { source: 'picked', product: item.type }

  if (item.type === 'tiles') {
    const own = part != null ? tileFinishOf(p, part) : p
    const face = tileFace(p.ttype, {
      ...own,
      // One tile of a set wears one panel of it, not the set.
      patternSet: part != null ? null : p.patternSet,
    })
    if (!tileFaceComplete(face)) return { why: 'This block has no finish chosen yet, so there is nothing to pick.' }
    return { paint: { ...base, finish: face, size: p.size ?? null } }
  }

  if (item.type === 'baffles') {
    if (p.model && !borrowsModel(p) && !p.finishAll && part == null) {
      return { why: 'This model still wears its own file\'s materials — give it a finish first.' }
    }
    const f = part != null ? finFinish(p, part) : { family: p.family, colour: p.colour }
    if (!f?.family || !f?.colour) return { why: 'This baffle has no finish chosen yet, so there is nothing to pick.' }
    return {
      paint: {
        ...base,
        finish: { family: f.family, colour: f.colour, ...(f.family === 'signature-ombre' ? { blend: p.blend } : {}) },
      },
    }
  }

  // One pebble: the colour IT wears, its own or the Pebble's.
  if (item.type === 'pebble' && part != null) {
    const c = pebbleColourAt(p, part)
    if (!c) return { why: 'This Pebble has no finish chosen yet, so there is nothing to pick.' }
    return { paint: { ...base, finish: { family: p.family ?? 'pet-solid', colour: c } } }
  }
  // One wing, the same: the colour IT wears.
  if (item.type === 'fly' && part != null) {
    const c = flyColourAt(p, part)
    if (!c) return { why: 'This Fly has no finish chosen yet, so there is nothing to pick.' }
    return { paint: { ...base, finish: { family: p.family ?? 'designer-textiles', colour: c } } }
  }

  if (!p.colour) return { why: `This ${item.type === 'clouds' ? 'cloud' : item.type === 'fly' ? 'Fly' : 'Pebble'} has no finish chosen yet, so there is nothing to pick.` }
  return { paint: { ...base, finish: { family: p.family, colour: p.colour } } }
}

/**
 * A chosen paint: a colour family and its colour (and an ombré's blend), or a
 * tile range and its face. Null until it is complete enough to lay.
 */
export function customPaint(draft) {
  if (!draft) return null
  if (draft.ttype) {
    const face = tileFace(draft.ttype, draft)
    return tileFaceComplete(face) ? { source: 'custom', product: 'tiles', finish: face } : null
  }
  if (!draft.family || !draft.colour) return null
  return {
    source: 'custom',
    product: null,
    finish: {
      family: draft.family,
      colour: draft.colour,
      ...(draft.family === 'signature-ombre' ? { blend: draft.blend } : {}),
    },
  }
}

/** Strip a fin's own colour, keeping the rest of its edits. */
function withoutFinFinishes(finOverrides) {
  const kept = {}
  for (const [index, ov] of Object.entries(finOverrides ?? {})) {
    const { family, colour, ...rest } = ov ?? {}
    if (Object.keys(rest).length) kept[index] = rest
  }
  return kept
}

/**
 * Can this paint go on this set (or one of its fins or tiles), and what does it
 * change? `reconcileOf(type)` is the product's own reconcile, passed in by the
 * store so this module needs nothing of it.
 *
 * Returns `{ ok: true, patch, same }` — `same` when the set already wears it —
 * or `{ ok: false, why }`, the reason in a sentence.
 */
export function paintFor(paint, item, reconcileOf, part = null) {
  if (!paint) return { ok: false, why: 'No paint yet.' }
  if (!item) return { ok: false, why: 'Nothing there to paint.' }
  const p = item.params ?? {}
  const f = paint.finish

  // A PRESET PEBBLE OR FLY KEEPS ITS TEXTURES — see lib/pebblePresets.js and
  // lib/flyPresets.js. Said first and in its own words: the reconcile would put
  // them back anyway, and the dry run below would then call the paint "not
  // offered", which is not why.
  const preset = item.type === 'pebble' ? pebblePresetFor(p.preset)
    : item.type === 'fly' ? flyPresetFor(p.preset) : null
  if (preset) {
    // A Pebble preset in its own model's words: a Flower's are wings.
    const [name, parts] = item.type === 'fly' ? [preset.name, 'wings']
      : [presetName(preset), PRESET_MODELS[preset.model]?.parts ?? 'pebbles']
    return { ok: false, why: `${name} is a preset — its ${parts} keep their textures. It can still be moved, turned or removed.` }
  }

  // --- which product it may go on ---------------------------------------------
  if (paint.source === 'picked' && paint.product !== item.type) {
    return { ok: false, why: `Picked from ${ONE[paint.product]} — it paints ${PLURAL[paint.product]} only.` }
  }
  if (paint.product === 'tiles' && item.type !== 'tiles') {
    return { ok: false, why: 'A ceiling-tile finish paints ceiling tiles only.' }
  }
  if (paint.product !== 'tiles' && item.type === 'tiles') {
    return { ok: false, why: `${familyName(f.family)} is not a ceiling-tile finish.` }
  }
  if (item.type !== 'tiles' && !familiesOn(item).includes(f.family)) {
    return { ok: false, why: `${familyName(f.family)} isn't offered on ${targetName(item)}.` }
  }
  // ...nor a colour outside the part of a family a baffle type offers: VMT's
  // Wood Classic is the collection sheet's eight codes (baffleSwatches)
  if (item.type === 'baffles' && !(p.model && !borrowsModel(p)) && BAFFLE_TYPES[p.btype]?.swatchCodes?.[f.family]
    && !baffleSwatches(p.btype, f.family).some((s) => s.code === f.colour)) {
    return { ok: false, why: `${f.colour} isn't offered in ${familyName(f.family)} on ${BAFFLE_TYPES[p.btype].label}.` }
  }

  // --- tiles: the size, then the range ------------------------------------------
  if (item.type === 'tiles') {
    if (paint.size && p.size && paint.size !== p.size) {
      return { ok: false, why: `Picked from a ${sizeName(paint.size)} tile — this block is ${sizeName(p.size)}.` }
    }
    const misfit = tileRangeMisfit(f.ttype, { size: p.size, thickness: p.thickness })
    if (misfit) return { ok: false, why: `${tileTypeOf(f.ttype).label} is ${misfit}.` }
    if (part != null && f.ttype !== p.ttype) {
      return {
        ok: false,
        why: `One tile can't change range — this block is ${tileTypeOf(p.ttype).label}. Paint the whole block on the ceiling instead.`,
      }
    }
    // A range whose blocks are not this block's count: a 1 x 1 printed block
    // painted Wood Classic would be one tile of a range sold 8 at least.
    if (part == null && f.ttype && f.ttype !== p.ttype && tileCountOk(p, Infinity)) {
      const why = tileCountWhy(reconcileTile({ ...p, ttype: f.ttype }), Infinity)
      if (why) return { ok: false, why: `${tileTypeOf(f.ttype).label}: this block is ${why}.` }
    }
  }
  if (item.type === 'fly' && f.family === 'designer-textiles' && !FLY_FABRICS.includes(f.colour)) {
    return { ok: false, why: 'A Fly\'s Designer Textiles are its ten FB3 shades, and this is not one of them.' }
  }
  // One wing keeps its Fly's series, as one pebble keeps its Pebble's.
  if (item.type === 'fly' && part != null && f.family !== (p.family ?? 'designer-textiles')) {
    return {
      ok: false,
      why: `One wing can't change series — this Fly is ${familyName(p.family ?? 'designer-textiles')}. Paint the whole Fly (right click) instead.`,
    }
  }
  if (item.type === 'pebble' && f.family === 'designer-textiles' && !PEBBLE_FABRICS.includes(f.colour)) {
    return { ok: false, why: 'A Pebble\'s Designer Textiles are the ten FB3 shades the Fly comes in, and this is not one of them.' }
  }
  // One pebble keeps its Pebble's series, as one tile keeps its block's range.
  if (item.type === 'pebble' && part != null && f.family !== (p.family ?? 'designer-textiles')) {
    return {
      ok: false,
      why: `One pebble can't change series — this Pebble is ${familyName(p.family ?? 'designer-textiles')}. Paint the whole Pebble (right click) instead.`,
    }
  }

  // --- the patch ------------------------------------------------------------------
  let patch
  if (item.type === 'tiles') {
    if (part != null) {
      const ov = {}
      for (const k of TILE_FACE) if (f[k] != null) ov[k] = f[k]
      // A set's paint on ONE tile is its first panel.
      if (!ov.pattern && f.patternSet) ov.pattern = `${f.patternSet}_1`
      patch = { tileOverrides: { ...(p.tileOverrides ?? {}), [part]: ov } }
    } else {
      // The whole block, its tiles' own edits with it.
      patch = { ...f, tileOverrides: {} }
    }
  } else if (item.type === 'baffles') {
    // ONE FIN TAKES NO PAINT. Its only setting of its own is its suspension
    // height — "we shouldn't be allowed to change anything other than the
    // suspension of a single fin" — so a set is painted whole, or not at all.
    if (part != null) {
      return { ok: false, why: 'One fin can\'t be painted on its own — only its suspension height is its own. Paint the whole set instead.' }
    } else {
      patch = {
        family: f.family,
        colour: f.colour,
        ...(f.family === 'signature-ombre' && f.blend != null ? { blend: f.blend } : {}),
        finOverrides: withoutFinFinishes(p.finOverrides),
        // An imported model adopts the catalogue finish by being given one.
        ...(p.model && !borrowsModel(p) ? { finishAll: true } : {}),
      }
    }
  } else if (item.type === 'clouds') {
    patch = { family: f.family, colour: f.colour }
  } else if (item.type === 'fly') {
    if (part != null) {
      // ONE WING: its own colour, or none when the paint is the Fly's.
      const own = { ...(p.wingOverrides ?? {}) }
      if (f.colour === p.colour) delete own[part]
      else own[part] = { colour: f.colour }
      patch = { wingOverrides: own }
    } else {
      // The whole Fly — its series too — its wings' own colours with it.
      patch = { family: f.family, colour: f.colour, wingOverrides: {} }
    }
  } else if (item.type === 'pebble') {
    if (part != null) {
      // ONE PEBBLE: its own colour, or none when the paint is the Pebble's —
      // an override holds only what differs.
      const own = { ...(p.pebbleOverrides ?? {}) }
      if (f.colour === p.colour) delete own[part]
      else own[part] = { colour: f.colour }
      patch = { pebbleOverrides: own }
    } else {
      // The whole Pebble — its series too — its pebbles' own colours with it.
      patch = { family: f.family, colour: f.colour, pebbleOverrides: {} }
    }
  } else {
    patch = { colour: f.colour }
  }

  // --- the dry run: every painted field has to survive the product's own rules --
  const next = reconcileOf(item.type)({ ...p, ...patch })
  if (item.type === 'tiles' && part != null) {
    const got = next.tileOverrides?.[part] ?? {}
    const lost = Object.keys(patch.tileOverrides[part]).find((k) => got[k] !== patch.tileOverrides[part][k])
    if (lost) return { ok: false, why: `${patch.tileOverrides[part][lost]} isn't made for this block.` }
  } else if (item.type === 'pebble' && part != null) {
    if (pebbleColourAt(next, part) !== f.colour) return { ok: false, why: `${f.colour} isn't offered on ${targetName(item)}.` }
  } else if (item.type === 'fly' && part != null) {
    if (flyColourAt(next, part) !== f.colour) return { ok: false, why: `${f.colour} isn't offered on ${targetName(item)}.` }
  } else {
    for (const k of PAINT_FIELDS[item.type]) {
      if (patch[k] === undefined || patch[k] === null) continue
      if (next[k] !== patch[k]) {
        if (k === 'ttype') return { ok: false, why: `${tileTypeOf(f.ttype).label} doesn't fit this block.` }
        if (item.type === 'tiles') return { ok: false, why: `${patch[k]} isn't made in ${sizeName(p.size)}.` }
        return { ok: false, why: `${patch[k]} isn't offered on ${targetName(item)}.` }
      }
    }
  }

  // --- already wearing it? ----------------------------------------------------------
  const same = part != null
    ? (item.type === 'tiles'
      ? Object.entries(patch.tileOverrides[part]).every(([k, v]) => tileFinishOf(p, part)[k] === v)
      : item.type === 'pebble'
        ? pebbleColourAt(p, part) === f.colour
        : item.type === 'fly'
          ? flyColourAt(p, part) === f.colour
        : (() => { const cur = finFinish(p, part); return cur.family === f.family && cur.colour === f.colour })())
    : PAINT_FIELDS[item.type].every((k) => patch[k] === undefined || (p[k] ?? null) === (patch[k] ?? null))
      && (item.type !== 'tiles' || !Object.keys(p.tileOverrides ?? {}).length)
      && (item.type !== 'pebble' || !Object.keys(p.pebbleOverrides ?? {}).length)
      && (item.type !== 'fly' || !Object.keys(p.wingOverrides ?? {}).length)
      && (item.type !== 'baffles' || JSON.stringify(withoutFinFinishes(p.finOverrides)) === JSON.stringify(p.finOverrides ?? {}))

  return { ok: true, patch, same }
}

/** The paint in words: "Designer Textiles · FB3_Rust_4", "Perforation · WD-NC-05 + PF-NC-03". */
export function paintLabel(paint) {
  if (!paint) return ''
  const f = paint.finish
  if (paint.product === 'tiles' || f.ttype) {
    const range = tileTypeOf(f.ttype)?.label ?? f.ttype
    const face = f.patternSet ? `${f.patternSet} (all 4)`
      : f.pattern ?? f.textile ?? [f.wood, f.perforation].filter(Boolean).join(' + ')
    return `${range} · ${face}`
  }
  const sw = COLOUR_FAMILIES[f.family]?.swatches?.find((s) => s.code === f.colour)
  const colour = sw?.label ?? f.colour
  return `${familyName(f.family)} · ${colour}${f.family === 'signature-ombre' && f.blend ? ` · ${blendLabel(f.blend)}` : ''}`
}

/** Where a paint came from, in words: "picked from a cloud", "custom". */
export function paintSource(paint) {
  if (!paint) return ''
  if (paint.source === 'custom') return 'custom'
  const size = paint.size ? ` (${sizeName(paint.size)})` : ''
  return `picked from ${ONE[paint.product]}${size} — paints ${PLURAL[paint.product]} only`
}

/**
 * Every finish a custom paint can be: each colour family some product offers,
 * then each ceiling-tile range. `paints` names who takes it.
 */
export function customFinishes() {
  const out = []
  const takers = new Map()
  const add = (fam, who) => { if (!takers.has(fam)) takers.set(fam, []); if (!takers.get(fam).includes(who)) takers.get(fam).push(who) }
  // the types offered only: not Box and Embossed (`withdrawn`)
  for (const bt of Object.values(BAFFLE_TYPES).filter((t) => !t.withdrawn)) for (const fam of bt.families ?? []) add(fam, `${bt.label} baffles`)
  for (const fam of CLOUD_FAMILIES) add(fam, 'clouds')
  for (const fam of FLY_OWN_FAMILIES) add(fam, fam === 'designer-textiles' ? 'Fly (its ten FB3 shades)' : 'Fly')
  for (const fam of PEBBLE_OWN_FAMILIES) add(fam, fam === 'designer-textiles' ? 'Pebble (the Fly\'s ten FB3 shades)' : 'Pebble')
  for (const [fam, who] of takers) {
    if (!COLOUR_FAMILIES[fam]) continue
    out.push({ key: fam, kind: 'colour', label: familyName(fam), paints: who })
  }
  out.sort((a, b) => a.label.localeCompare(b.label))
  for (const t of tileTypesOffered()) {
    out.push({ key: `tile:${t.id}`, kind: 'tile', ttype: t.id, label: `Ceiling tiles · ${t.label}`, paints: ['ceiling tiles of a size it is made in'] })
  }
  return out
}
