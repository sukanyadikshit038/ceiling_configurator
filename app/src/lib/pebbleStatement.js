// Statement Solution: the Pebble's third series.
//
// Supplied as "Statement Solution (Fly & Pebble Series)" — "i have put some
// textures of pebble in textures/pebble folder, please check and apply". Fourteen
// COLLECTIONS, each a print in two to four cuts (A, B, C, D) and the plain
// fabrics made to go with it: Sunwashed is the WP-OR-01 line print beside FB5
// Rust 3 and a straw TP-NE-14, and the Pebble's own product shot is that, one
// pebble in the print and the others in the plains.
//
// Decided with the user: the collection's textures are offered LIKE COLOURS,
// grouped by collection; one dresses the whole Pebble, and the mix is made by
// hand, a pebble at a time, in the editor or with the paint tool — the way any
// Pebble's pebbles already take colours of their own. Pebble only; the Fly
// keeps its ten FB3 shades.
//
// Two kinds of texture, and they go on differently (see lib/pebble.js):
//   a FABRIC is a 1200 x 2800 mm sheet, cut at true scale across the whole
//     Pebble the way the Fly's cloth already is;
//   a PRINT is a square picture of one pebble's face, laid over that pebble.
//
// The images are built from the supplied folder by
// scripts/build-pebble-statement.py, which also writes the manifest this reads.

import * as THREE from 'three'
import { ASSET_BASE, catalogUrl } from './assets.js'

const ROOT = `${ASSET_BASE}textures/pebble/statement`
const MAP = catalogUrl('pebble-statement')

/** Filled by loadStatementManifest(). Live arrays, like SERIES_PANELS. */
export const STATEMENT_COLLECTIONS = []
export const STATEMENT_TEXTURES = []

/** Adopt a parsed manifest. Split from the fetch so Node can drive it too. */
export function applyStatementManifest(data) {
  STATEMENT_COLLECTIONS.length = 0
  STATEMENT_TEXTURES.length = 0
  for (const c of data?.collections ?? []) STATEMENT_COLLECTIONS.push(c)
  for (const t of data?.textures ?? []) STATEMENT_TEXTURES.push(t)
  return STATEMENT_TEXTURES.length
}

export async function loadStatementManifest() {
  try {
    const res = await fetch(MAP, { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    return applyStatementManifest(await res.json())
  } catch (e) {
    console.warn('Statement Solution textures unavailable:', e.message)
    return 0
  }
}

export const statementReady = () => STATEMENT_TEXTURES.length > 0

/** One texture's entry, by its key ("WP-OR-01_A", "FB5_Rust_3"). */
export const statementTexture = (key) => STATEMENT_TEXTURES.find((t) => t.key === key) ?? null

const urlOf = (rel) => `${ROOT}/${rel.split('/').map(encodeURIComponent).join('/')}`

/** The picker's chip: a print whole, a fabric as a 300 mm patch of it. */
export const statementThumbUrl = (key) => {
  const t = statementTexture(key)
  return t?.thumb ? urlOf(t.thumb) : null
}

/**
 * The swatches of the series: one per texture, in collection order — a
 * fabric two collections share is one swatch, listed under the first. The
 * pickers group them by collection themselves (STATEMENT_COLLECTIONS).
 */
export function statementSwatches() {
  const seen = new Set()
  const out = []
  for (const c of STATEMENT_COLLECTIONS) {
    for (const key of c.textures) {
      const t = statementTexture(key)
      if (!t || seen.has(key)) continue
      seen.add(key)
      out.push({ code: key, label: t.label, hex: t.hex, kind: t.kind, thumb: statementThumbUrl(key) })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// loading
// ---------------------------------------------------------------------------

const textures = new Map()   // key -> THREE.Texture
const coming = new Map()     // key -> promise
const listeners = new Set()
let version = 0

export function subscribeStatement(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Bumped when a texture lands, so a Pebble wearing it can paint itself. */
export const statementVersion = () => version

/**
 * One texture, decoded once and shared: a Pebble takes CLONES of it, one per
 * pebble, each placed on its pebble — a clone shares its source, so a whole
 * ceiling in one texture is still one upload.
 *
 * Flipped at decode, as Cloud Series' are and for its reason: three's flipY is
 * ignored for an ImageBitmap, so it is done here and turned off. A fabric
 * repeats, as a textile sheet does; a print is clamped, so the one pixel past
 * its edge a rim can round to is its own edge colour, not the far side.
 */
export function loadStatementTexture(key) {
  if (textures.has(key)) return Promise.resolve(textures.get(key))
  if (coming.has(key)) return coming.get(key)
  const t = statementTexture(key)
  if (!t) return Promise.resolve(null)

  const promise = (async () => {
    // Its size in the address: a texture rebuilt — cropped, or whole again —
    // is a different file at the same path, and a cache holding the old one
    // would be laid by the new one's crop.
    const res = await fetch(`${urlOf(t.file)}?v=${t.bytes}`)
    if (!res.ok) throw new Error(`${res.status} fetching ${key}`)
    const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY' })
    const tex = new THREE.Texture(bmp)
    tex.flipY = false
    tex.colorSpace = THREE.SRGBColorSpace
    // A CROPPED copy (a Fly design's, see "crops" in build-pebble-statement.py)
    // is clamped too: what lies past its edge is not the sheet's far side.
    const wrap = t.kind === 'fabric' && !t.crop ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
    tex.wrapS = wrap
    tex.wrapT = wrap
    tex.generateMipmaps = true
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.needsUpdate = true
    textures.set(key, tex)
    version += 1
    listeners.forEach((l) => l())
    return tex
  })()

  coming.set(key, promise)
  promise.catch((e) => {
    console.warn(`[statement] ${key}:`, e.message)
    coming.delete(key)
  })
  return promise
}

/** How many textures are decoded right now. */
export const statementLoaded = () => textures.size

// HELD: textures a picture being taken is wearing (lib/statementShots), key
// -> how many hold it. Not the document's, so retainStatement would free them
// — and it runs on every change to what the document wears, a click on a
// design in the Statement viewer among them. Freed mid-picture, a design was
// drawn with its pebbles black ("why these are black"). Held, they stay until
// the picture is done, and then go unless the document wears them.
const held = new Map()
let lastWorn = null // what retainStatement was last told the document wears

/**
 * Keep these textures through retainStatement until the function this returns
 * is called; then they are freed, unless the document wears them or another
 * still holds them.
 */
export function holdStatement(keys) {
  const ks = [...new Set(keys)].filter(Boolean)
  for (const k of ks) held.set(k, (held.get(k) ?? 0) + 1)
  let let_go = false
  return () => {
    if (let_go) return
    let_go = true
    for (const k of ks) {
      const n = (held.get(k) ?? 1) - 1
      if (n > 0) held.set(k, n)
      else held.delete(k)
    }
    // Not told yet what the document wears: nothing is freed on a guess.
    if (lastWorn) retainStatement(lastWorn)
  }
}

/** The keys held now (for the checks). */
export const heldStatement = () => [...held.keys()]

/**
 * Keep only the textures these keys name, and those held (holdStatement),
 * and free the rest — main.jsx says which the document wears, as it does for
 * the textile sheets and Cloud Series. A sheet here is 3584 x 1536, 22 MB
 * decoded.
 */
export function retainStatement(keys) {
  lastWorn = [...keys]
  const keep = new Set(keys)
  for (const k of held.keys()) keep.add(k)
  for (const [k, tex] of [...textures]) {
    if (keep.has(k)) continue
    tex.image?.close?.()
    tex.dispose()
    textures.delete(k)
    coming.delete(k)
  }
  return textures.size
}

if (import.meta.env?.DEV && typeof window !== 'undefined') {
  window.__statement = { collections: STATEMENT_COLLECTIONS, textures: STATEMENT_TEXTURES, loaded: textures }
}
