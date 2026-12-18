// Builds a baffle set from catalogue parameters.
//
// Pure three.js: no React, no store. Given the parameters the workbook defines
// — type, thickness, width, length, spacing, count, finish — this returns a
// Group of fins hung from y = 0, which is the ceiling plane. The caller
// positions it.
//
// The set is ONE item in the document but many fins on screen, so a fin can be
// selected and recoloured individually (`params.finOverrides`, keyed by index)
// while quantities still count fins, not sets.

import * as THREE from 'three'
import { MM, COLOUR_FAMILIES, parseWidth, finPitch, baffleExtent, BAFFLE_TYPES, ombreStops, OMBRE_DEFAULT_BLEND, shapeMirrors } from './catalog.js'
import { splitTopEdge, topEdgeMaterial } from './modelFins.js'
import { addHairline } from './hairline.js'
import {
  catalogTexture, realWood, fabricTexture, fabricMeta, WOOD_SHEET, ensurePanelSheet,
} from './textures.js'
import { textileSheet, loadTextileSheet, TEXTILE_SHEET, TEXTILE_FIT } from './textiles.js'
import { surfaceTexture as colourCoreSurface } from './colourCore.js'
import { ombreSurface } from './colourCoreOmbre.js'

// ---------------------------------------------------------------------------
// shared hardware materials — flagged so disposal skips them
// ---------------------------------------------------------------------------

const shared = (m) => { m.userData.shared = true; return m }

export const WIRE_MAT = shared(new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.5, metalness: 0.6 }))

/**
 * What a fin wears while its finish is not ready to be shown.
 *
 * Only reached by a parametric fin, which has no material of its own to fall
 * back to — an imported one keeps the file's. Deliberately a plain neutral and
 * not an approximation of the finish being waited for: a stand-in that looks
 * like the answer is worse than one that obviously is not, because it reads as
 * the finished article and then changes under you.
 */
export const UNFINISHED_MAT = shared(new THREE.MeshStandardMaterial({
  color: 0x9a968e, roughness: 0.92, metalness: 0,
}))

// ---------------------------------------------------------------------------
// finishes
// ---------------------------------------------------------------------------

const swatchOf = (family, code) =>
  COLOUR_FAMILIES[family]?.swatches.find((s) => s.code === code) ??
  COLOUR_FAMILIES[family]?.swatches[0] ?? {}

/**
 * Every finish kind this builder knows how to draw.
 *
 * Exported so the suite can hold it against COLOUR_FAMILIES. A family whose
 * kind is missing here does not fail — it falls through the switch below to
 * `felt` and renders as procedural speckle in roughly the right colour, which
 * reads as "the texture is wrong" rather than "the texture is missing". That is
 * exactly what Colour Core did until this list existed.
 */
export const FINISH_KINDS = new Set([
  'wood', 'concrete', 'ombre', 'textile', 'felt', 'colour-core', 'colour-core-ombre',
  // Cloud Series artwork. A CLOUD family — the image is a picture of one panel
  // face and is placed by lib/cloudSeries against the panel's own projection,
  // so nothing here draws it. It is in this list anyway, and answered below,
  // because the list's whole job is that no family falls through the switch
  // into procedural speckle. Asked for on a baffle it gives a plain board in
  // the design's colour, which is honest: there is no fin-shaped artwork.
  'print',
  // Statement Solution, the same bargain: a PEBBLE family, drawn by the
  // Pebble's own finish (usePebbleFinish), answered here with its colour.
  'statement',
])

/**
 * A material for a catalogue finish. Always returns a fresh material with its
 * own cloned texture, because repeat/offset are per-fin — except for Colour
 * Core, which is a shared photograph and must not be cloned.
 */
/**
 * Solid PET (and solid VMT): the colour, and nothing else.
 *
 * No map, no relief. A solid-coloured PET baffle is a plain coloured board, and
 * the range is sold as colours — Arabian Spice, Marigold, Pomegranate — not as
 * a material you are meant to read the surface of.
 *
 * There were two goes at drawing that surface before this, and both were worse
 * than the flat colour they replaced: the first was a 1%-contrast speckle
 * stretched 3.3:1 across the fin, the second a fibre mat whose octaves were
 * stretched 3:1 and came out looking like wood. Neither was the thing to fix.
 * The whole of the finish is `color`.
 *
 * Roughness 0.96 because PET felt is very matte, and that is a property of the
 * material rather than a texture on it.
 */
function feltFinMaterial(hex) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness: 0.96, metalness: 0 })
}

export function finishMaterial(
  family, colour,
  { repeatX = 1, repeatY = 1, flip = false, lengthMm, depthMm, finIndex = 0, faceBand = null, blend = OMBRE_DEFAULT_BLEND, seed = 0 } = {}
) {
  let tex = null
  let rough = 0.92

  // A photographed ombré panel: the same slot, cropped so the fade runs the
  // length of the fin, and mirrored for the alternating layout. Mirroring is a
  // second VIEW of the one panel — clones share their source, so the twin costs
  // a small JS object and no GPU memory (measured on three 0.183: two Texture
  // objects, one WebGLTexture).
  if (COLOUR_FAMILIES[family]?.kind === 'colour-core-ombre') {
    const got = ombreSurface(colour, { lengthMm, depthMm, mirror: flip })
    if (got) {
      const mat = new THREE.MeshStandardMaterial({ map: got.texture, roughness: 0.9, metalness: 0 })
      mat.userData.sharedMap = got.shared
      return mat
    }
    // Nothing decoded yet, and NOTHING IS PAINTED ON IN THE MEANTIME. There is
    // no thumbnail in this range, and the obvious stand-in — drawing the fade
    // from the two hexes — was worse than nothing: it looks like the finished
    // article, so the baffle appears to be done and then visibly changes when
    // the photograph lands. Null here, and the caller keeps whatever the fin
    // already had until there is something real to show.
    return null
  }

  // Colour Core fabric is a photographed panel, held once on the GPU
  // (lib/colourCore). It carries its own true-scale crop, and it takes no flip:
  // a repeating weave looks the same mirrored, so there would be nothing to
  // see for the trouble.
  if (COLOUR_FAMILIES[family]?.kind === 'colour-core') {
    const got = colourCoreSurface(colour, { lengthMm, depthMm })
    if (got) {
      const mat = new THREE.MeshStandardMaterial({ map: got.texture, roughness: 0.9, metalness: 0 })
      mat.userData.sharedMap = got.shared // the panel belongs to colourCore, not to us
      return mat
    }
    // nothing decoded yet, not even a thumbnail: the flat colour still reads
    const sw = swatchOf(family, colour)
    return new THREE.MeshStandardMaterial({ color: sw.hex ?? '#b0aca3', roughness: 0.9, metalness: 0 })
  }

  // A photographed sheet whose pattern has a PITCH, cut to the fin at true
  // scale on EVERY caller, a model run included.
  //
  // WOOD CLASSIC AND CONCRETE SET `cutToScale` — VMT's photographed panels,
  // now that a VMT is drawn on Blade's models. Univic Strip did too, as a
  // baffle series, until it was moved to the ceiling tiles. It is the fix for
  // an open finding: every photographed finish on Blade Standard lands on 7%
  // of the face's depth (see faceUVBand), which faceBand cures here. The
  // generic branch below would hand an imported fin a square crop of the photo
  // repeated per 500 mm, which on a 150 mm blade squeezes 600 mm of panel into
  // the fin's depth: seams along the fin, and a grain or a groove several
  // times too fine. Colour Core still takes that branch.
  //
  // Not here yet, it falls through to the swatch's colours like a veneer does.
  if (COLOUR_FAMILIES[family]?.cutToScale) {
    const rw = realWood(colour)
    if (rw) {
      return sheetFinMaterial(
        rw.tex, rw.sheet ?? WOOD_SHEET, lengthMm ?? 2400, depthMm ?? 150, finIndex, flip, 0.6,
        'strip', faceBand,
        // a veneer's grain varied fin to fin (finGrainCut); not a concrete
        COLOUR_FAMILIES[family]?.kind === 'wood' ? seed : null,
      )
    }
  }

  // A SHEET family — Designer Textile — is a photographed panel a fin is cut
  // out of, exactly like a veneer. Handled here as well as in buildBaffleSet so
  // that every caller gets it: a run built from an imported model goes through
  // this function and nothing else, and used to land in the generic branch
  // below.
  //
  // That branch is why this matters. It drew a PROCEDURAL twill on the shade's
  // flat hex and then stretched it by repeatX — 2400/500 by 200/500 on a normal
  // fin, which is a 12:1 squash. That is the distortion, and it showed both
  // before a panel landed and permanently on a model run.
  if (COLOUR_FAMILIES[family]?.sheet) {
    const sheet = textileSheet(colour)
    if (sheet) {
      return sheetFinMaterial(
        sheet.tex, TEXTILE_SHEET, lengthMm ?? 2400, depthMm ?? 150, finIndex, flip, 0.95,
        TEXTILE_FIT
      )
    }
    // Not here yet — so the flat shade colour, and NOT a woven stand-in. The
    // same call Colour Core makes for the same reason: a placeholder weave at
    // the wrong scale reads as a fault, where a flat colour reads as a colour.
    loadTextileSheet(colour)
    const sw = swatchOf(family, colour)
    return new THREE.MeshStandardMaterial({
      color: sw?.hex ?? '#b0aca3', roughness: 0.95, metalness: 0,
    })
  }

  // a fabric the user uploaded into their own browser
  if (typeof colour === 'string' && colour.startsWith('fabric:')) {
    const id = colour.slice(7)
    const meta = fabricMeta(id)
    const src = meta && fabricTexture(id)
    if (src) {
      tex = src.clone()
      const s = meta.scale || 0.5
      tex.repeat.set(repeatX / s, repeatY / s)
    }
    // a missing fabric (cleared site data, another machine) falls through to
    // the family's own swatch rather than rendering nothing
  }

  if (!tex) {
    const fam = COLOUR_FAMILIES[family] ?? COLOUR_FAMILIES['pet-solid']
    const sw = swatchOf(family, colour)
    // Felt leaves before the switch because it wears no texture at all, and
    // every path below ends on a `map`. The generic tail would put one there.
    if (fam.kind === 'felt') return feltFinMaterial(sw?.hex ?? '#b0aca3')
    // And a printed finish, for the same reason and one more: its artwork is a
    // picture of a CLOUD PANEL, drawn to that panel's outline. There is no
    // fin-shaped version of it, so a fin wears the design's colour flat rather
    // than a crop of a hexagon.
    if (fam.kind === 'print' || fam.kind === 'statement') {
      return new THREE.MeshStandardMaterial({
        color: sw?.hex ?? '#b0aca3', roughness: 0.88, metalness: 0,
      })
    }
    // A photographed VMT panel (Wood Classic, Concrete) is asked for here,
    // the first time anything wears it — see ensurePanelSheet. `real` is in
    // the texture's key so the stand-in cached for the wait is not what is
    // handed out once the photo has landed.
    const real = (fam.kind === 'wood' || fam.kind === 'concrete') && !!realWood(sw.code)
    if ((fam.kind === 'wood' || fam.kind === 'concrete') && !real) ensurePanelSheet(sw)
    switch (fam.kind) {
      case 'wood':
        tex = catalogTexture({ kind: 'wood', base: sw.base, grain: sw.grain, code: sw.code, real })
        rough = 0.55
        break
      case 'concrete':
        tex = catalogTexture({ kind: 'concrete', hex: sw.hex, code: sw.code, real })
        rough = 0.85
        break
      case 'ombre':
        tex = catalogTexture({ kind: 'ombre', stops: ombreStops(sw.hex, blend) })
        break
      case 'textile':
        tex = catalogTexture({ kind: 'textile', hex: sw.hex })
        break
      default:
        tex = catalogTexture({ kind: 'felt', hex: sw.hex })
    }
    tex = tex.clone()
    // A fade runs ONCE along the fin, whatever the caller's repeat: repeated,
    // a 2400 mm fin would fade five times. And over the part of the map the
    // fin's faces really use — Blade Standard's are half of it (see faceBand
    // and matchFaceUVs) — or a face shows only half the fade.
    if (fam.kind === 'ombre') {
      const x = bandRepeat(flip ? -1 : 1, flip ? 1 : 0, faceBand?.u)
      tex.repeat.set(x.repeat, repeatY)
      tex.offset.set(x.offset, 0)
      // Clamped, not repeated: the fade is one run, and wrapping would blend
      // its pale start into the last pixels of the dark end — a light line
      // along the end of every fin.
      tex.wrapS = THREE.ClampToEdgeWrapping
      tex.needsUpdate = true
      return new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0 })
    }
    tex.repeat.set(repeatX, repeatY)
  }

  if (flip) {
    tex.repeat.x = -Math.abs(tex.repeat.x)
    tex.offset.x = 1
  }
  tex.needsUpdate = true
  return new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0 })
}

/**
 * How the fins of a run take a photographed sheet — Wood Classic, Univic
 * Strip, and a Designer Textile set to 'strip'.
 *
 *   'same'       — EVERY FIN THE SAME CUT: the middle strip of the sheet, on
 *                  every fin of the run. Asked for: "apply the same pattern in
 *                  every fin instead of dividing that texture among fins". The
 *                  choice the ceiling tiles already make — one centred crop,
 *                  repeated — so a fin and a tile in one finish agree.
 *   'successive' — each fin takes the NEXT strip across the sheet, the way
 *                  production cuts a run from one panel, so neighbouring fins
 *                  vary like a real run. What this did until it was asked not to.
 *
 * Either way a fin is cut to scale: 150 mm of fin shows 150 mm of panel. Only
 * WHICH 150 mm changes. One line, because which of these is wanted is a
 * question about the product, not about the code.
 */
export const FIN_CUT = 'same'

/**
 * Where across the sheet fin `finIndex` is cut from, as a texture offset, for
 * a strip `repY` of the sheet wide. 'same' is the centred strip for every fin;
 * 'successive' steps one strip per fin and wraps after the last one that fits.
 */
/**
 * THE GRAIN VARIED, FIN TO FIN — for a veneer (Wood Classic). Asked for: "for
 * wooden textures on baffle, we need a little variety, their grain looks all
 * the same right now, so what we are thinking is to randomize the grain, when
 * u are wrapping textures in baffles, try wrapping it differently each time,
 * the direction of the grains or the angle should not change". So each fin is
 * cut from its own place on the sheet — a strip across it, and a shift along
 * it where the fin is shorter than the sheet — still at true scale, still
 * along the grain, never turned or mirrored by this. Seeded by the set
 * (grainSeed of its id) and the fin's number: the same fin shows the same
 * grain every time it is drawn, and two sets differ. Returns texture offsets,
 * { dx, dy }, each inside the sheet so no fin straddles its edge.
 */
export function finGrainCut(seed, finIndex, repX, repY) {
  let s = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(finIndex + 1, 0xc2b2ae35)) | 0
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const dy = rand() * Math.max(0, 1 - repY)
  const dx = rand() * Math.max(0, 1 - Math.abs(repX))
  return { dx, dy }
}

/** A set's grain seed, from its id: a whole number, the same every time. */
export function grainSeed(id) {
  let h = 0x811c9dc5
  for (const c of String(id ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  return h >>> 0
}

export function finCutOffset(finIndex, repY, mode = FIN_CUT) {
  if (mode === 'successive') {
    const strips = Math.max(1, Math.floor(1 / repY))
    return (finIndex % strips) * repY
  }
  return Math.max(0, (1 - repY) / 2)
}

/** Real veneer, cut to scale — every fin from the same place; see FIN_CUT. */
function realWoodFinMaterial(code, lengthMM, depthMM, finIndex, flip, grain = null) {
  const rw = realWood(code)
  if (!rw) return null
  // The sheet the PHOTO is of — Wood Classic's 1220 x 2800, Univic Strip's
  // panel — so a fin is cut at the scale of the thing it was photographed from.
  return sheetFinMaterial(rw.tex, rw.sheet ?? WOOD_SHEET, lengthMM, depthMM, finIndex, flip, 0.6, 'strip', null, grain)
}

/**
 * A fin cut from a photographed SHEET — veneer or fabric, the same arithmetic.
 *
 * The sheet is stored rotated so its length runs along U, so a fin is
 * repeat.x = its length over the sheet's, and repeat.y one strip of the width.
 * Which strip is FIN_CUT's choice: the same centred one on every fin.
 */
/**
 * Stretch a 0..1 mapping so it lands on the part of the map a face really uses.
 *
 * The cut is worked out as if the face ran u and v from 0 to 1 — texture
 * coordinate = uv * repeat + offset. A face that only spans [lo, hi] would show
 * (hi - lo) of it; this returns the repeat and offset that put `offset` at lo
 * and `offset + repeat` at hi instead. Works for a negative (mirrored) repeat
 * too. With no band, or the whole of 0..1, it changes nothing.
 */
export function bandRepeat(repeat, offset, band) {
  if (!band) return { repeat, offset }
  const [lo, hi] = band
  if (!(hi > lo)) return { repeat, offset }
  const r = repeat / (hi - lo)
  return { repeat: r, offset: offset - lo * r }
}

function sheetFinMaterial(sheetTex, sheet, lengthMM, depthMM, finIndex, flip, roughness, fit = 'strip', faceBand = null, grain = null) {
  const tex = sheetTex.clone()
  if (fit === 'panel') {
    // The WHOLE panel on this one fin. Not to scale — a 1200 mm sheet across a
    // 200 mm fin is a 6:1 squash — but every fin then carries the entire
    // photograph rather than one cut out of it. See TEXTILE_FIT.
    tex.repeat.set(flip ? -1 : 1, 1)
    tex.offset.set(flip ? 1 : 0, 0)
    tex.needsUpdate = true
    return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness: 0 })
  }
  const repX = (lengthMM * MM) / sheet.h // along the length of the sheet
  const repY = Math.min(1, (depthMM * MM) / sheet.w) // strip width
  // Worked out for a face running 0..1, then fitted to the band the face really
  // uses — identity for a catalogue fin, whose faces do run 0..1.
  // A veneer's fin from its own place on the sheet (finGrainCut, `grain` the
  // set's seed); anything else as FIN_CUT says. Offsets only: the grain's
  // direction and angle are the sheet's.
  const cut = grain != null ? finGrainCut(grain, finIndex, repX, repY) : null
  const x = bandRepeat(flip ? -repX : repX, (flip ? repX : 0) + (cut?.dx ?? 0), faceBand?.u)
  const y = bandRepeat(repY, cut ? cut.dy : finCutOffset(finIndex, repY), faceBand?.v)
  tex.repeat.set(x.repeat, y.repeat)
  tex.offset.set(x.offset, y.offset)
  tex.needsUpdate = true
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness: 0 })
}

/**
 * A Designer Textile fin.
 *
 * Null while the sheet is still coming — 275 panels on a CDN cannot all be
 * held, so one is fetched the first time it is worn and the fin falls back to
 * its flat shade colour until it lands. Rougher than a veneer, because woven
 * fabric is.
 */
function textileFinMaterial(code, lengthMM, depthMM, finIndex, flip) {
  const sheet = textileSheet(code)
  if (!sheet) { loadTextileSheet(code); return null }
  return sheetFinMaterial(
    sheet.tex, TEXTILE_SHEET, lengthMM, depthMM, finIndex, flip, 0.95, TEXTILE_FIT
  )
}

/** The finish for one fin, honouring type, family and mirroring. */
function finMaterial(p, flip) {
  if (p.btype === 'embossed') {
    const sw = swatchOf(p.family, p.colour)
    const tex = catalogTexture({ kind: 'embossc', code: 'EM-A', hex: sw.hex || '#41586e' }).clone()
    tex.repeat.set(p.length / 600, 1)
    if (flip) { tex.repeat.x = -Math.abs(tex.repeat.x); tex.offset.x = 1 }
    tex.needsUpdate = true
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 })
  }
  const { a, b } = parseWidth(p.width)
  const isOmbre = COLOUR_FAMILIES[p.family]?.kind === 'ombre'
  return finishMaterial(p.family, p.colour, {
    // an ombre grades once along the whole fin, so it must not repeat
    repeatX: isOmbre ? 1 : (p.length * MM) / 0.5,
    repeatY: Math.max(1, (Math.max(a, b) * MM) / 0.5),
    flip,
    // a photographed panel is cropped to the fin at true scale, so it needs the
    // fin's real dimensions rather than a repeat count
    lengthMm: p.length,
    depthMm: Math.max(a, b),
    blend: p.blend,
  })
}

// ---------------------------------------------------------------------------
// fin geometry
// ---------------------------------------------------------------------------

/** Extruded profiles are built in shape space; remap their UVs to 0..1. */
function normalizeProfileUV(geo, L, maxD) {
  const uv = geo.attributes.uv
  if (!uv) return
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / L + 0.5, uv.getY(i) / maxD + 1)
  }
  uv.needsUpdate = true
}

/**
 * One fin: length along X, depth hanging down (−Y), thickness in Z.
 * Blade shapes are extruded profiles; everything else is a box.
 */
export function finGeometry(p) {
  const L = p.length * MM
  const t = p.thickness * MM
  const { a, b } = parseWidth(p.width)
  const dA = a * MM
  const dB = b * MM
  const maxD = Math.max(dA, dB)

  if (p.btype === 'blade' && p.shape === 'flow') {
    // depth undulates 75..300 mm along the run
    const lo = 0.075
    const hi = 0.3
    const shape = new THREE.Shape()
    shape.moveTo(-L / 2, 0)
    const steps = 24
    for (let i = 0; i <= steps; i++) {
      const x = -L / 2 + (i / steps) * L
      const d = lo + (hi - lo) * (0.5 + 0.5 * Math.sin((i / steps) * Math.PI * 2 - Math.PI / 2))
      shape.lineTo(x, -d)
    }
    shape.lineTo(L / 2, 0)
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false })
    normalizeProfileUV(geo, L, hi)
    geo.translate(0, 0, -t / 2)
    return { geo, maxDepth: hi }
  }

  if (p.btype === 'blade' && p.shape === 'tapered') {
    const shape = new THREE.Shape()
    shape.moveTo(-L / 2, 0)
    shape.lineTo(-L / 2, -dA)
    shape.lineTo(L / 2, -dB)
    shape.lineTo(L / 2, 0)
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false })
    normalizeProfileUV(geo, L, maxD)
    geo.translate(0, 0, -t / 2)
    return { geo, maxDepth: maxD }
  }

  const geo = new THREE.BoxGeometry(L, dA, t)
  geo.translate(0, -dA / 2, 0)
  return { geo, maxDepth: dA }
}

// ---------------------------------------------------------------------------
// the set
// ---------------------------------------------------------------------------

/**
 * Build a baffle set hanging from y = 0.
 *
 * Fins run along X and are spread along Z; the group's origin is the top of the
 * suspension, so the caller only has to place it on the ceiling plane. Each fin
 * mesh carries `userData.finIndex` so a single fin can be picked.
 */
export function buildBaffleSet(p, { seed = 0 } = {}) {
  const g = new THREE.Group()
  const t = p.thickness * MM
  const pitch = finPitch(p)
  const count = Math.max(1, p.count | 0)
  const span = (count - 1) * pitch
  const L = p.length * MM

  const matA = finMaterial(p, false)
  const matB = p.mirror === 'alternate' ? finMaterial(p, true) : matA
  const wireGeo = new THREE.CylinderGeometry(0.005, 0.005, Math.max(0.01, p.drop), 6)

  // profile shapes mirror at the MESH so the renderer flips winding for us;
  // baking scale(-1) into the geometry would render fins inside-out. Any type
  // with a Flow or Tapered shape — VMT borrows Blade's — not Blade's alone:
  // see shapeMirrors.
  const geoMirrors = shapeMirrors(p)
  // Blade's white top edge, on a fin built from the catalogue as on one drawn
  // from its model file: the profile's top as a second group, in white.
  const topHex = BAFFLE_TYPES[p.btype]?.topEdge
  const topEdge = topHex ? topEdgeMaterial(topHex) : null
  const edged = (geo) => (topEdge ? splitTopEdge(geo) : geo)
  const overrides = p.finOverrides ?? {}
  const ovMats = new Map()
  let sharedGeo = null

  for (let i = 0; i < count; i++) {
    const z = -span / 2 + i * pitch
    const ov = overrides[i]
    // A HALF TURN ON ONE FIN, composed with whatever the run's Pattern already
    // does to it.
    //
    // XOR rather than override, because "turn this fin round" means reverse it
    // from where it is: flipping a fin that Alternate has already mirrored puts
    // it back in line with its neighbours, which is what somebody looking at it
    // is asking for.
    //
    // It goes through the SAME mirror machinery the Pattern uses — scale.x for
    // a profile that varies along the fin, the material's flip for a finish
    // that runs one way — so a turned fin looks exactly like an alternated one
    // rather than nearly like it. A half turn about Y is that mirror for a fin
    // symmetric across its own thickness, which every one of these is.
    //
    // `rotDeg` is the field the model builder already reads; one idea, one
    // name. Only a half turn is offered, so anything else is ignored here
    // rather than half-applied.
    const turned = Math.abs((ov?.rotDeg ?? 0) % 360) === 180
    const mirrored = (p.mirror === 'alternate' && i % 2 === 1) !== turned
    const finP = ov ? { ...p, ...ov } : p
    const drop = finP.drop ?? p.drop

    // A fin with dimensions of its own needs geometry of its own; the rest
    // share one.
    //
    // THICKNESS AND LENGTH JOIN WIDTH HERE. finGeometry reads all three, and
    // finP above already merges the override in — but only a width override
    // used to reach this branch, so a fin given its own thickness or length was
    // merged, measured, and then handed the SET's geometry. The override looked
    // ignored because the only thing that still read it was the maths.
    const ownGeo = !!ov && (ov.width !== undefined
      || ov.thickness !== undefined || ov.length !== undefined)
    let geo
    if (ownGeo) {
      geo = edged(finGeometry(finP).geo)
    } else {
      if (!sharedGeo) sharedGeo = edged(finGeometry(p).geo)
      geo = sharedGeo
    }

    const family = ov?.family ?? p.family
    const colour = ov?.colour ?? p.colour
    const { a: wa, b: wb } = parseWidth(finP.width)
    const flip = mirrored && !geoMirrors

    let mat
    // A photographed panel — a veneer, or Concrete's — once it is here, cut to
    // scale; until then finMaterial's stand-in, which asks for it.
    const panelKind = COLOUR_FAMILIES[family]?.kind === 'wood' || COLOUR_FAMILIES[family]?.kind === 'concrete'
    if (p.btype !== 'embossed' && panelKind && realWood(colour)) {
      // a veneer's grain varied fin to fin, by the set's seed (finGrainCut)
      mat = realWoodFinMaterial(colour, finP.length, Math.max(wa, wb), i, flip, COLOUR_FAMILIES[family]?.kind === 'wood' ? seed : null)
    } else if (p.btype !== 'embossed' && COLOUR_FAMILIES[family]?.sheet) {
      // A textile is a sheet too. Null until the panel arrives, and the branches
      // below then give it the shade's flat colour to wear meanwhile.
      mat = textileFinMaterial(colour, finP.length, Math.max(wa, wb), i, flip)
    }
    if (!mat) {
      // Only where a sheet did not supply one. Written as a guard rather than
      // an `else if` chain because a textile whose panel has not arrived yet
      // falls through to here for its flat shade colour, and an `else` would
      // have overwritten a sheet material that HAD arrived.
      if (ov && (ov.colour || ov.family)) {
        const key = `${family}|${colour}|${flip}`
        if (!ovMats.has(key)) ovMats.set(key, finMaterial(finP, flip))
        mat = ovMats.get(key)
      } else {
        mat = flip ? matB : matA
      }
    }

    const face = mat ?? matA ?? UNFINISHED_MAT
    const fin = new THREE.Mesh(geo, topEdge ? [face, topEdge] : face)
    if (mirrored && geoMirrors) fin.scale.x = -1
    fin.position.set(0, -drop, z)
    fin.userData.finIndex = i
    // The fin itself, not its wires (which carry its index too): what the
    // DXF export outlines. See lib/dxf.js.
    fin.userData.finBlade = true
    fin.castShadow = true
    fin.receiveShadow = true
    g.add(fin)

    // suspension wires
    const finWireGeo = drop === p.drop ? wireGeo : new THREE.CylinderGeometry(0.005, 0.005, Math.max(0.01, drop), 6)
    for (const sx of [-L * 0.4, L * 0.4]) {
      const wire = new THREE.Mesh(finWireGeo, WIRE_MAT)
      wire.position.set(sx, -drop / 2, z)
      wire.raycast = () => {} // hardware is not a pick target
      // tagged with its fin so a view showing one fin can hide the rest of the
      // run wholesale, suspension included
      wire.userData.finIndex = i
      addHairline(wire) // never in pieces when thinner than a pixel (lib/hairline)
      g.add(wire)
    }
  }

  g.userData.extent = baffleExtent(p)
  return g
}

/** Free everything a built set owns, skipping shared hardware materials. */
export function disposeGroup(g) {
  g.traverse((o) => {
    if (!o.isMesh) return
    if (!o.geometry.userData.shared) o.geometry.dispose()
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      if (!m || m.userData.shared) continue
      // `sharedMap` means the material is ours to free but its texture is not.
      // Colour Core panels are owned by lib/colourCore, which holds exactly one
      // and hands the same instance to every fin wearing that finish. Freeing
      // it here pulled it out from under the group being built to replace this
      // one — three.js then re-uploaded it, which is what the flicker was.
      if (!m.userData.sharedMap) m.map?.dispose()
      m.dispose()
    }
  })
}
