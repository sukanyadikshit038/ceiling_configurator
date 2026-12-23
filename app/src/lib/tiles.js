// Ceiling tiles: what the model is made of, and how a finish is put on it.
//
// A tile finish is TWO images. A Wood Classic panel is the base, and a
// perforation is laid over it — a white sheet with dark holes, which is what
// the supplied JPEGs are. They carry no alpha, so "overlay" here means
// multiply: white leaves the wood alone and the holes darken it. The two are
// combined once, into one texture, rather than asked of the renderer every
// frame.
//
// The range comes in two panel sizes, 600 x 600 and 1200 x 600, and each is a
// folder of its own under textures/ceiling-tiles/wood-classic. How many times
// a panel repeats across a tile is DERIVED from the module and the tile it is
// going on, not
// declared — so a model on a truer module needs no change here.
//
// A caveat that belongs in the file rather than in a commit message: the
// delivered model's tiles are 1265 x 1289 mm, which is neither module. Measured
// off the file — the tile centres step 1259/1308/1301 mm along x and the rails
// come in three different lengths — so it is a visual mock-up rather than a
// setting-out model, and every panel renders about 6-8% oversize. That was a
// deliberate call: the finishes are real and worth seeing now, and the geometry
// is to be rebuilt from the module later.
//
// One mesh in the file, `vicstripceiling_sneha001`, is the perimeter frame, the
// cross-tees AND the four suspension rods. It spans the whole model, so a
// footprint test called it surrounding ceiling and dropped it; it is not, and
// 98.8% of its 225,920 triangles sit at grid height filling 11% of their
// footprint, which is what a frame looks like and what a ceiling does not.
//
// The rods inside it are 6.4 mm across and run the full 2,928 mm from the grid
// to the slab. They cannot be found by looking at vertex heights — a cylinder
// has vertices only at its two ends, so the middle 2.8 m of a rod holds no
// vertex and reads as empty. splitAtHeight tests TRIANGLES for that reason.

import * as THREE from 'three'
import { flipWinding } from './models.js'
// The rod is hardware, and hardware is one declared finish across the app —
// the same grey a cloud's clamps and wires take.
import { CLOUD_HARDWARE_FINISH } from './catalog.js'
import {
  TEXTILE_SHEET, textileSheet, loadTextileSheet, panelFor, textileReady,
} from './textiles.js'
import { ASSET_BASE, assetUrl, catalogUrl, modelUrl } from './assets.js'
// A tile's grain field is placed by footprint and seeded the way a baffle
// set's is (tileGrainKey).
import { footprint } from './grid.js'
import { grainSeed } from './baffle.js'


/**
 * Where one tile category's panels live.
 *
 * The tree is textures/ceiling-tiles/<category>/<range>/<size>/, and this is
 * Wood Classic's. univicstrip sits alongside it, but its photos are the whole
 * finish — strip colour, base and grooves in one image — so it is read as a
 * FAMILY (see PATTERN_TEX and PHOTO_FAMILIES): one photo per tile face.
 */
export const TILE_TEX = 'textures/ceiling-tiles/wood-classic/'

/**
 * The panel sizes the range is made in.
 *
 * `module` is the setting-out square the panel belongs to; `panel` is the panel
 * itself, 5 mm smaller on each axis for the grid it drops into — which is what
 * the filenames say (595x595 and 1195x595) and what a real tile measures.
 *
 * The key is the folder name under the category's <range>/ directory, so adding
 * a size is adding a folder and one entry here.
 */
export const TILE_SIZES = {
  '600x600': {
    id: '600x600',
    label: '600 × 600',
    module: { x: 600, z: 600 },
    panel: { x: 595, z: 595 },
  },
  '1200x600': {
    id: '1200x600',
    // Said short side first, as the client sells it. The KEY stays long edge
    // first — every file and saved layout is keyed that way — so only what is
    // read on screen changes.
    label: '600 × 1200',
    module: { x: 1200, z: 600 },
    // The long axis runs along X — the tile face's u, measured: the mapping is
    // planar with R2 = 1.0000, u spanning the tile's 1265 mm x and v its 1289 mm z.
    panel: { x: 1195, z: 595 },
  },
}

/**
 * How far a block hangs below the slab, in metres.
 *
 * Measured from the slab to the TILE FACE, which is how a suspended ceiling is
 * quoted — not to the top of the grid, which is 43 mm of rail nobody specifies
 * against. Zero is allowed: a block tight to the soffit is a real detail, and it
 * is where this sat before the control existed.
 *
 * Nothing is drawn in the void. A real grid hangs on wire, and the delivered
 * model has none — inventing some would be inventing product geometry.
 */
export const TILE_DROP = { min: 0, max: 1.2, default: 0.15 }

/**
 * The board thicknesses the range is made in, in millimetres.
 *
 * SPECIFICATION ONLY. Nothing here reaches the model, the footprint or the
 * grid: the supplied files are one thickness each and a 40 mm tile renders
 * exactly as a 25 mm one does. It is on the schedule because it is on the
 * order, and it is asked for because a tile block should BE the tile somebody
 * specified — the same reason the size and the perforation are asked for.
 *
 * Not to be confused with the GRID, which is the 15 or 24 mm exposed tee. That
 * one does change the model, because it is a different file.
 *
 * 25 and 40. There was a 12 mm board too, until "remove 12mm tile thickness
 * option". A block saved at 12 mm comes back with its thickness unanswered
 * (reconcileTile drops a board nothing is offered in), to be chosen again.
 */
export const TILE_THICKNESSES = [25, 40]

/**
 * The shallowest a block can hang, in metres — the depth of grid above the tile
 * face. Measured off the loaded model; 0 until it has loaded, which lets the
 * control exist before the file does rather than inventing a number for it.
 */
export const tileFaceOffset = (p) => tileModel(p)?.faceOffset ?? 0

/** The size a tile opens on, and the one every fallback uses. */
export const DEFAULT_TILE_SIZE = '600x600'

/**
 * The grid width a tile spec opens on.
 *
 * 24 mm because it is the common lay-in tee and because it is what the
 * generated model this range used to draw was built at, so the default
 * appearance does not change under anyone who had one placed.
 */
export const DEFAULT_TILE_GRID = 24

/**
 * How many tiles a field may be, per axis.
 *
 * A field exists because the placement grid cannot express the module. The
 * supplied tiles are on a 617 or 632 mm module and the grid counts in 100 mm
 * cells, so two SEPARATELY placed blocks can never be nearer than 700 mm and
 * leave an 83 mm joint. Inside one field the tiles are laid at the module
 * itself, exactly, so the joint does not exist — the grid only decides where
 * the field starts.
 *
 * Capped at 16 at first, because every tile is its own draw: 16 x 16 is 9.9 m
 * of ceiling and about 1,700 rail meshes. Then the X × Y picker's grid was to
 * be "the same as the quantity" each way — "the rows and columns will be the
 * same as the quantity i told u" — so a block may be as long as the Quantity
 * may be, TILE_QUANTITY_MAX (a literal here: it is declared further down, and
 * verify holds the two together). The brush's block is held to what is left
 * of the Quantity anyway, and one too big for the ceiling isn't placed
 * (canPlace). FILL keeps the old 16: see TILE_FILL_MAX.
 */
// 4 x 4 to start: "keep the x y default as 4 by 4" (a block of 16).
export const TILE_FIELD = { min: 1, max: 2000, default: 4 }

/**
 * The biggest block Fill and the layout presets lay, a side: the 16 every
 * block was held to before the limit above went up. They cut a ceiling into
 * blocks of at most this, evenly, as they always have.
 */
export const TILE_FILL_MAX = 16

/**
 * HOW MANY TILES, COUNTED ON THE WHOLE CEILING, BY SIZE.
 *
 * First "in ceiling tiles, u should only be able to put minimum 8 tiles plus
 * multiples of 4 ... dont let them place it", for every block. Then, by size:
 * "600x600: has to be 8, and then they can increase it by 4 at a time;
 * 600x1200: has to be 4 and then they can keep on increasing by 4; print has
 * no limit, can be varied for all". Then, as the ceiling's total: "we want
 * minimum 8 and if there are 8 total ceiling ones on the ceiling then only u
 * can do stuff like 2x2, total should be multiple of 4, this is for 600x600
 * size, for 600x1200, minimum should be 4 and then multiples of 4". And "print
 * has no limits means the prints of each tile can be changed after placing
 * them" — a printed range is NOT exempt; it counts like any other.
 *
 * So, of one size, every range together, the ceiling's TOTAL with a new
 * block is at least `min` and a multiple of `step`: 8, 16, 24 … of
 * 600 x 600 (it was 8, 12, 16 … until "600x600 ceiling tiles will have tiles
 * in multiples of 8 and 1200 ones in multiples of 4"), so the first block is
 * 8 or more and the next takes the total to the next eight; 8, 12, 16 … of
 * 600 x 1200 (it was 4, 8, 12 … until "the minimum quantity for ceiling
 * tiles is 8, so we will start from 8 only": 8 at least, either size). It was each block in fours, until a placed block
 * went down as its tiles, each its own piece ("when we put tiles, they will be
 * ungrouped after putting immediately"; one group as they land, and
 * Ungroup frees them): with one tile deletable at a time, a
 * ceiling can be left at 7 or 13, and blocks in fours could never bring it
 * back to a four. So the total is what is held, as was asked — "total should
 * be multiple of 4" — and with 7 up, one tile may go up.
 *
 * Deleting is allowed below the minimum ("they can delete, but there will be
 * reminder saying place X more to continue"): see tileShortfall. Until the
 * size is chosen, the 600 x 600 rule, the size a tile opens on. Only where the
 * count is the user's: a range whose file is already a block keeps its own,
 * and a fill lays its own blocks.
 */
export const TILE_COUNT_RULES = Object.freeze({
  '600x600': Object.freeze({ min: 8, step: 8 }),
  '1200x600': Object.freeze({ min: 8, step: 4 }),
})
/** The 600 x 600 rule, the one a block opens on. */
export const TILE_COUNT_MIN = TILE_COUNT_RULES['600x600'].min
export const TILE_COUNT_STEP = TILE_COUNT_RULES['600x600'].step

/** The rule a block's count keeps to: its size's (every range, printed too). */
export const tileCountRule = (p) => TILE_COUNT_RULES[p?.size] ?? TILE_COUNT_RULES[DEFAULT_TILE_SIZE]

/**
 * Is n a count a block may go up as, with `onCeiling` tiles of its size up
 * already? The total with it at least the minimum and a multiple of the step.
 * Infinity for `onCeiling` is a change to a placed block (one saved as a
 * block): held to fours on its own, and the reminder says if the total is
 * short.
 */
export const tileCountAllowed = (n, rule = TILE_COUNT_RULES[DEFAULT_TILE_SIZE], onCeiling = 0) => {
  if (!(Number.isInteger(n) && n >= 1)) return false
  if (!rule) return true
  if (!Number.isFinite(onCeiling)) return n >= rule.step && n % rule.step === 0
  const total = onCeiling + n
  return total >= rule.min && total % rule.step === 0
}

/** Is a ceiling's total of a size one it may be: none, or the minimum or more, in its multiples? */
export const tileTotalOk = (rule, total) => total === 0 || (total >= rule.min && total % rule.step === 0)

/** The counts a rule allows a block, said: "8, 16, 24 …". */
export const tileCountSeries = (rule) =>
  (rule ? [1, 2, 3].map((k) => k * rule.step).join(', ') + ' …' : 'any number')

const sizeLabel = (p) => (TILE_SIZES[p?.size] ?? TILE_SIZES[DEFAULT_TILE_SIZE]).label

/** How many tiles of a size are on the ceiling — every block of it, every range — but `except` (an id). */
export function tilesOnCeiling(items, size = DEFAULT_TILE_SIZE, { except = null } = {}) {
  let n = 0
  for (const it of items ?? []) {
    if (it?.type !== 'tiles' || it.id === except) continue
    if ((it.params?.size ?? DEFAULT_TILE_SIZE) !== size || !tileIsField(it.params)) continue
    n += tileCountOf(it.params)
  }
  return n
}

/** The smallest block that may go up now: the one bringing the total to the next it may be. */
export const tileFirstBlock = (rule, onCeiling = 0) =>
  Math.max(rule.min, Math.ceil((onCeiling + 1) / rule.step) * rule.step) - onCeiling

/**
 * Why this many may not go up, in words, or null: "a block of 600 × 600 is
 * in multiples of 8 (8, 16, 24 …)", or "the ceiling needs 8 of 600 × 600 at least and
 * has none — the first block is 8 or more". The rule as a whole when n is
 * not given.
 */
export function tileCountRuleText(p, onCeiling = 0, n = null, batch = null) {
  const rule = tileCountRule(p)
  const label = sizeLabel(p)
  // `batch` the brush's (tileBatch), or a number: a quantity counted from none
  const b = typeof batch === 'number' ? { quantity: batch, total: batch } : batch
  // past the quantity: placing stops at it
  if (n != null && b && Number.isFinite(onCeiling) && onCeiling + n > b.total) {
    const left = Math.min(b.quantity, tilesLeft(b.total, onCeiling))
    return left
      ? `more than the quantity, ${b.quantity}, allows — make the block ${left} or fewer`
      : `the quantity, ${b.quantity}, is used up — raise it to place more`
  }
  const first = tileFirstBlock(rule, onCeiling)
  const series = [first, first + rule.step, first + 2 * rule.step].join(', ')
  if (n == null) return `the ceiling's tiles of ${label} are ${rule.min} at least, in multiples of ${rule.step}`
  if (!Number.isFinite(onCeiling)) {
    return n >= rule.step && n % rule.step === 0 ? null : `a block of ${label} is in multiples of ${rule.step} (${tileCountSeries(rule)})`
  }
  if (onCeiling + n < rule.min) {
    return `the ceiling needs ${rule.min} of ${label} at least and has ${onCeiling || 'none'} — `
      + `${onCeiling ? 'the next block' : 'the first block'} is ${first} or more`
  }
  if ((onCeiling + n) % rule.step) {
    return `the ceiling's tiles of ${label} go in multiples of ${rule.step} — with ${onCeiling} up, a block of ${series} …`
  }
  return null
}

/**
 * The reminder, for each size the ceiling has some of but not a total it may
 * be — under its minimum, or not in its multiples, after a delete: [{ size, label,
 * onCeiling, min, more }], `more` the tiles still to place.
 */
export function tileShortfall(items) {
  const out = []
  for (const [size, rule] of Object.entries(TILE_COUNT_RULES)) {
    const onCeiling = tilesOnCeiling(items, size)
    if (!tileTotalOk(rule, onCeiling)) {
      out.push({ size, label: TILE_SIZES[size].label, onCeiling, min: rule.min, step: rule.step, more: tileFirstBlock(rule, onCeiling) })
    }
  }
  return out
}

/**
 * THE QUANTITY — the order's total. "Before tiles xy input field, put in a
 * quantity input field where the user puts in the quantity it wants, it will
 * start from minimum 8 and then increase by 4, user can also custom put but
 * these conditions should still apply". Decided with the user: how many tiles
 * of its size go on the ceiling in all, laid in X x Y blocks until it is
 * reached — a counter while placing ("Ceiling tiles: 8 of 16 placed"), and no
 * block past it.
 *
 * Held to the size's rule: 600 x 600 in multiples of 8, 600 x 1200 in
 * multiples of 4; a number typed between is taken up to the next it may be
 * (10 → 16 of 600 x 600, 10 → 12 of 600 x 1200), and never under 8 of either:
 * "the minimum quantity for ceiling tiles is 8, so we will start from 8 only".
 * Asked, not given (empty until chosen); a number that can't be read falls
 * back on 8, the least (it was 16, the 4 x 4 block the X x Y once opened on).
 * On the BRUSH only: a placed block does not carry it (placeAt).
 */
export const TILE_QUANTITY_DEFAULT = 8
export const TILE_QUANTITY_MAX = 2000
/**
 * HOW MANY TO PLACE NOW, held so the ceiling's total comes out one it may be.
 * Then: "no the quantity flow wouldnt be like that, even if there are 40 on
 * ceiling, u can still place lesser quantities, it should just be that the
 * total should be eligible". So the Quantity is a batch, not the ceiling's
 * total: with `from` of its size up when it is set, `from` + quantity is at
 * least the size's minimum and in its multiples — 40 up, 16 is fine (56); 7
 * up (one deleted) of 600 x 600, 9 or 17; none up, 8, 16 … as before. A
 * number between is taken up to the next it may be.
 */
export function tileQuantity(q, size = DEFAULT_TILE_SIZE, from = 0) {
  const rule = TILE_COUNT_RULES[size] ?? TILE_COUNT_RULES[DEFAULT_TILE_SIZE]
  const n = Number(q)
  const want = q == null || q === '' || !Number.isFinite(n) ? TILE_QUANTITY_DEFAULT : n
  const base = Number.isFinite(from) && from > 0 ? from : 0
  const first = tileFirstBlock(rule, base)
  const top = Math.floor((base + TILE_QUANTITY_MAX) / rule.step) * rule.step - base
  if (want <= first) return first
  return Math.min(top, Math.ceil((base + want) / rule.step) * rule.step - base)
}

/**
 * THE QUANTITY, AGAINST THE CEILING AS IT IS NOW: { quantity, left, total } —
 * or null before one is chosen. "the quantity on the input field is NOT the
 * quantity on the ceiling, it just what the user is deciding to put on the
 * screen. it doesnt matter how much quantity is on the ceiling ... the
 * total (value in quantity field + number on ceiling) should be eligible".
 * So nothing is counted down: every placement may lay up to the Quantity,
 * again and again, the Quantity held so that it and the tiles up now make a
 * total that may be (tileQuantity). `total`, the ceiling with this placement
 * on it, is what the count rules and the block's fit are held to; `left` is
 * the Quantity itself. (It was a batch, counted down as it went up, with
 * "Place 16 more" to start another: "it actually can place 8 more, idk why
 * this shows it".)
 */
export function tileBatch(p, onCeiling = 0) {
  if (p?.quantity == null) return null
  const quantity = tileQuantity(p.quantity, p.size ?? DEFAULT_TILE_SIZE, onCeiling)
  return { quantity, left: quantity, total: onCeiling + quantity }
}

/**
 * A tile's width over its depth as a block lays it — 2 for 600 x 1200, long
 * side across; 1 for 600 x 600, and until the size is chosen — off the
 * module the model gives, or the size's own.
 */
export function tileAspect(p, mod = null) {
  const m = p?.size ? (mod ?? TILE_SIZES[p.size]?.module) : null
  return m && m.x > 0 && m.z > 0 ? m.x / m.z : 1
}

/** How many of the quantity are still to place, with `onCeiling` of its size up. */
export const tilesLeft = (quantity, onCeiling = 0) => Math.max(0, quantity - onCeiling)

/** The label the count goes by among the questions — the field's own. */
export const TILE_COUNT_LABEL = 'Tiles X × Y'

export const clampField = (n, fallback = TILE_FIELD.default) =>
  Math.min(TILE_FIELD.max, Math.max(TILE_FIELD.min,
    Number.isFinite(n) ? Math.round(n) : fallback))

/**
 * How many panels fit across a tile of the given size, per axis.
 *
 * Derived rather than declared. On the delivered 1265 x 1289 mm tile a 600 mm
 * module gives 2 x 2 and a 1200 x 600 gives 1 x 2 — and on a model built to a
 * true module it would give the right answer there too, with nothing to change.
 */
export function tileRepeat(sizeKey, tileMm = { x: 1265, z: 1289 }) {
  const size = TILE_SIZES[sizeKey] ?? TILE_SIZES[DEFAULT_TILE_SIZE]
  return [
    Math.max(1, Math.round(tileMm.x / size.module.x)),
    Math.max(1, Math.round(tileMm.z / size.module.z)),
  ]
}

/** What one panel actually renders as, once stretched over the tile it is on. */
export function drawnPanelMm(sizeKey, tileMm = { x: 1265, z: 1289 }) {
  const [rx, rz] = tileRepeat(sizeKey, tileMm)
  return { x: tileMm.x / rx, z: tileMm.z / rz }
}

/**
 * How wide a tile texture is kept once decoded.
 *
 * The supplied files are 7205 px square — 52 megapixels for a 600 mm panel,
 * which is 12 pixels per millimetre and about 200 MB decoded. A tile is a metre
 * or so of ceiling seen from four metres away. 1024 across 600 mm is 1.7 px/mm,
 * which is more than the screen can show and a two-hundredth of the memory.
 */
export const TILE_PX = 1024

/**
 * How much of a perforation sheet is bleed rather than panel.
 *
 * The perforation files are PREPRESS SHEETS, not textures. Each carries
 * registration crop marks at the four corners and a printed caption below the
 * panel — "PF-NC-08_595x595" — and drawing the whole sheet onto a tile puts
 * both of them on the ceiling.
 *
 * Measured on all twelve files at the pixel: the crop marks end at 87 px of
 * 7205 on every one, so the panel is the middle 1.207%..98.793%. Declared here
 * rather than detected per image because it is one artwork template and twelve
 * files agree to the pixel; a sheet on a different template would show a hair
 * of its marks at the tile edge, which is the failure this would have.
 *
 * The WOOD files need none of this — they are edge-to-edge veneer with no marks
 * and no caption, which is why only the perforation is cropped.
 */
export const PERF_BLEED = 87 / 7205

/** Filled by loadTileFinishes(). A live object, like COLOUR_CORE. */
export const TILE_FINISHES = {
  ready: false,
  // size key -> { woodClassic: [{ code, file, px, bytes }], perforation: [...] }
  sizes: {},
}

/** The sizes the folders actually publish, in the order the picker offers them. */
export const tileSizeKeys = () =>
  Object.keys(TILE_SIZES).filter((k) => TILE_FINISHES.sizes[k]?.woodClassic?.length)

const setFor = (size) => TILE_FINISHES.sizes[size] ?? TILE_FINISHES.sizes[DEFAULT_TILE_SIZE] ?? null

export const woodsFor = (size) => setFor(size)?.woodClassic ?? []
export const perforationsFor = (size) => setFor(size)?.perforation ?? []

export const woodOf = (size, code) => woodsFor(size).find((w) => w.code === code) ?? null
export const perforationOf = (size, code) => perforationsFor(size).find((p) => p.code === code) ?? null

/** Adopt a parsed finish map. Split from the fetch so Node can drive it too. */
export function applyTileFinishes(data) {
  TILE_FINISHES.sizes = {}
  for (const [key, set] of Object.entries(data?.sizes ?? {})) {
    TILE_FINISHES.sizes[key] = {
      woodClassic: Array.isArray(set?.woodClassic) ? set.woodClassic : [],
      perforation: Array.isArray(set?.perforation) ? set.perforation : [],
    }
  }
  TILE_FINISHES.ready = tileSizeKeys().length > 0
  return tileSizeKeys().reduce((n, k) => n + TILE_FINISHES.sizes[k].woodClassic.length, 0)
}

// ---------------------------------------------------------------------------
// the pattern families — CT1, CT2, ...
// ---------------------------------------------------------------------------

/**
 * Where the printed families live: textures/ceiling-tiles/<family>/<file>.
 *
 * A flatter tree than Wood Classic's, because there is less to say. A wood
 * tile is two photographs — a veneer and a perforation laid over it — chosen
 * per size. A pattern is ONE printed face, supplied square at 595 mm, so the
 * range needs neither a size folder nor a second picker.
 */
export const PATTERN_TEX = 'textures/ceiling-tiles/'

/**
 * What each family is CALLED.
 *
 * In code rather than in the folder, because a folder named CT2 does not know
 * it is the Arabic range — that is catalogue knowledge, and the day a family is
 * renamed is not the day anybody wants to rename a folder full of artwork.
 * A family on disk with no entry here is still offered, under its own id.
 */
/**
 * Where a printed family is made in fewer boards than the range.
 *
 * NONE NOW. Embossed was held to 40 mm, as the Embossed BAFFLE is, until
 * "embossed tiles are not only for 40mm its for every thickness": the tile
 * comes in every board the range sells. The map stays for a family that is
 * made in fewer, which then greys out at the others ("40 mm only") and is
 * dropped by reconcileTile from a board it is not made in.
 *
 * Beside the labels for the same reason they are here: a folder named CT6 does
 * not know what it is made of, and a family with no entry is offered the
 * range's full list.
 */
export const PATTERN_THICKNESSES = {}

/**
 * Where a printed family is made in more than the one square panel.
 *
 * Everything supplied is drawn for a 595 square, and the families are sold as
 * that and nothing else. NONE IS OFFERED AT 600 x 1200 NOW: "remove arte
 * series in ceiling tiles from 600x1200 size". Sculpt (CT6, once Embossed)
 * was the one Arte collection also pressed as a 600 x 1200 board; at 600 x
 * 1200 the Range list now greys Arte out, "600 × 600 only", as it does Nest.
 *
 * The long panel still works should a family be given it again here — e.g.
 * CT6: ['600x600', '1200x600'] — which this catalogue calls 1200 x 600,
 * because applyTileModels keys every grid file long edge first and carries
 * the other orientation as a quarter turn (Grid_600x1200 and Grid_1200x600
 * are the same panel; a placed tile is turned rather than a different size).
 *
 * Beside the labels and the boards for the same reason: a folder named CT6
 * does not know what shapes it is pressed in, and a family with no entry here
 * is the square alone.
 */
export const PATTERN_SIZES = {}

// THE ARTE GRID TILES' NAMES, from the catalogue page ("these will be the
// names for arte grid tiles"): Paisley, Aster, Ornate, Sculpt — CT1, CT5, CT3,
// CT6 by the codes printed under them (CT5-NC-01, CT3-NC-01, CT6-NC-01;
// Paisley's is the CT1 artwork). They were Artwork, Floral, Heritage and
// Embossed. Names only: the folders, the codes and the files stay. Arabic and
// Ornamental are not on that page and keep their names.
export const PATTERN_LABELS = {
  univicstrip: 'Univic Strip',
  CT1: 'Paisley',
  CT2: 'Arabic',
  CT3: 'Ornate',
  CT4: 'Ornamental',
  CT5: 'Aster',
  CT6: 'Sculpt',
  // "Change heraboard name to nest in ceiling tiles" — it was HeraBoard. A
  // rename only: the folder, the codes (CT7-Oat, CT7-Latte) and the files stay.
  CT7: 'Nest',
}

/**
 * Families whose face is a PHOTOGRAPHED FINISH rather than printed artwork.
 *
 * Univic Strip: asked for as a ceiling-tile range, on the same 600 x 600 lay-in
 * tile the CT ranges use, one photo per face — mechanically a family exactly
 * like them. But it is not printed, and saying so matters in two places: the
 * Type list puts it among the ranges rather than under "— printed —", and its
 * picker asks for a Colour, because Alpine Frost is a colour and not a pattern.
 */
export const PHOTO_FAMILIES = {
  univicstrip: { hint: 'strip lay-in tile', field: 'Colour' },
}

/** Filled by loadPatterns(). A live object, like TILE_FINISHES. */
export const PATTERNS = {
  ready: false,
  // family id -> [{ code, file, px, bytes }]
  families: {},
  order: [],
}

export function applyPatterns(data) {
  PATTERNS.families = {}
  PATTERNS.order = []
  for (const f of Array.isArray(data?.families) ? data.families : []) {
    if (!f?.id || !Array.isArray(f.textures) || !f.textures.length) continue
    PATTERNS.families[f.id] = f.textures.filter((t) => t?.code && t?.file)
    PATTERNS.order.push(f.id)
  }
  PATTERNS.ready = PATTERNS.order.length > 0
  return PATTERNS.order.length
}

export async function loadPatterns() {
  try {
    const res = await fetch(catalogUrl('tile-patterns'), { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    return applyPatterns(await res.json())
  } catch (e) {
    console.warn('Tile pattern map unavailable:', e.message)
    return 0
  }
}

/** The textures a family publishes, in the order the folder lists them. */
export const patternsFor = (family) => PATTERNS.families[family] ?? []
export const patternOf = (family, code) =>
  patternsFor(family).find((t) => t.code === code) ?? null

/**
 * The STYLES a family's faces come in, in the order offered — Univic Strip's
 * Single Groove and Double Groove — and the faces of one style.
 * (Square and Double Square are on disk and not offered: see
 * PANEL_STYLES_WITHDRAWN in build-manifest.) Empty for a family without styles, which is every printed one.
 * A face's code is its style and colour together: "Single Groove · Alpine
 * Frost". See listPanelFaces in build-manifest.
 */
export const patternStyles = (family) =>
  [...new Set(patternsFor(family).map((t) => t.style).filter(Boolean))]
export const patternsInStyle = (family, style) =>
  patternsFor(family).filter((t) => t.style === style)

/**
 * Codes a family has been renamed from. Univic Strip's single 600 x 600 photo,
 * "Alpine Frost", gave way to its panels — four styles by sixteen colours — and
 * a layout saved with it comes back in the style that photo was: straight
 * slats, Single Groove, in the same colour. Only when the old code is not
 * itself a face: a folder that still offers it keeps it.
 */
export const PATTERN_RENAMED = {
  univicstrip: { 'Alpine Frost': 'Single Groove · Alpine Frost' },
}

/**
 * Whole STYLES a family has withdrawn, and the style that takes each one's
 * place, colour kept. "we won't have square textures": Square was Univic
 * Strip's single groove laid in alternating squares and Double Square its
 * double groove laid the same way, so a ceiling saved in Square · Merlot comes
 * back in the same groove laid straight — Single Groove · Merlot — rather than
 * losing its finish. Only to a face that exists.
 */
export const PATTERN_STYLE_RENAMED = {
  univicstrip: { Square: 'Single Groove', 'Double Square': 'Double Groove' },
}

export function currentPattern(family, code) {
  if (code == null || patternOf(family, code)) return code
  const exact = PATTERN_RENAMED[family]?.[code]
  if (exact) return exact
  const [style, colour] = String(code).split(' · ')
  const to = PATTERN_STYLE_RENAMED[family]?.[style]
  return to && colour && patternOf(family, `${to} · ${colour}`) ? `${to} · ${colour}` : code
}

// ---------------------------------------------------------------------------
// pattern SETS — one design in four panels
// ---------------------------------------------------------------------------
//
// Floral is supplied as quarters: CT5-NC-01_1 … _4 are the four panels of ONE
// design, and the pattern only appears when they are laid 2 x 2 in reading
// order — _1 top-left, _2 top-right, _3 bottom-left, _4 bottom-right. Checked
// on the pixels: across those seams an edge differs from its neighbour by 1–5
// grey levels, against 5–9 for edges that do not belong together.
//
// A set is read off the CODES, not listed here: any family whose files come as
// <design>_1 … _4 has sets, so another range supplied the same way gets the
// same treatment by being dropped in the folder.
//
// Named as asked: "Pattern 1", "Pattern 2" … in code order, and the panels in
// a set A, B, C, D in the order they are laid.

const SET_RE = /^(.+)_([1-4])$/
export const SET_LETTERS = ['A', 'B', 'C', 'D']

/** A family's sets: [{ id: 'CT5-NC-01', name: 'Pattern 1', panels: [_1, _2, _3, _4] }]. */
export function patternSets(family) {
  const by = new Map()
  for (const t of patternsFor(family)) {
    const m = SET_RE.exec(t.code)
    if (!m) continue
    if (!by.has(m[1])) by.set(m[1], [])
    by.get(m[1])[Number(m[2]) - 1] = t
  }
  // Only a COMPLETE set is one: three quarters of a design cannot be laid as it.
  return [...by]
    .filter(([, panels]) => panels.length === 4 && panels.every(Boolean))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, panels], k) => ({ id, name: `Pattern ${k + 1}`, panels }))
}

export const patternSetOf = (family, id) =>
  (id ? patternSets(family).find((s) => s.id === id) ?? null : null)

/** "Pattern 1 · A" for a panel that is a quarter of a set; null for any other. */
export function patternPanelName(family, code) {
  const m = SET_RE.exec(code ?? '')
  const set = m && patternSetOf(family, m[1])
  return set ? `${set.name} · ${SET_LETTERS[Number(m[2]) - 1]}` : null
}

/**
 * Which quarter, 1–4, tile `index` of a cols x rows block wears when the block
 * is laid in a whole set — the 2 x 2 repeated across it.
 *
 * MEASURED, NOT ASSUMED, which way up that is. A tile's u runs along +x and its
 * v along +z (correlation 1.000 on every face of a placed block), and
 * tilePatternTexture flips the bitmap at decode so v = 1 is the TOP of the
 * image — the top lands on the block's +z edge, which the Below view puts at
 * the top of the screen. The quarters have to follow the same axes or the
 * seams do not meet: _1 and _2 on the +z row, _1 at the −x end. Indices are
 * reading order along x, rows along z (useTileBlock), so a row counted from the
 * image's top is rows − 1 − j.
 *
 * Checked on the render, not only here: each tile of a placed set matched by
 * pixels against the four files and four orientations, and the four meet.
 *
 * A block taller or wider than 2 repeats the set, starting from that top-left
 * corner; an odd count ends on half a set at the far edges.
 */
export function setQuarter(index, cols, rows) {
  const i = index % cols
  const j = Math.floor(index / cols)
  return ((rows - 1 - j) % 2) * 2 + (i % 2) + 1
}

/** A family's selling name, falling back to its own id. */
export const patternLabel = (family) => PATTERN_LABELS[family] ?? family

export async function loadTileFinishes() {
  try {
    const res = await fetch(catalogUrl('tile-wood-classic'), { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    return applyTileFinishes(await res.json())
  } catch (e) {
    console.warn('Tile finish map unavailable:', e.message)
    return 0
  }
}

/** The tile MODELS, from the same manifest the rooms and clouds come from. */
export async function loadTileManifest() {
  try {
    const res = await fetch(catalogUrl('models'), { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    return applyTileModels((await res.json()).tiles)
  } catch (e) {
    console.warn('Tile models unavailable:', e.message)
    return 0
  }
}

// ---------------------------------------------------------------------------
// what the model is made of
// ---------------------------------------------------------------------------

/**
 * How much of its own footprint a mesh's horizontal surfaces actually fill.
 *
 * Only faces pointing up or down count — the edges of a frame are vertical and
 * would otherwise let a thin rail read as solid. Returned as a fraction of one
 * side, so a slab modelled with a top and a bottom comes out near 1 rather than
 * near 2.
 */
function flatCoverage(mesh, size) {
  const g = mesh.geometry
  const plan = Math.max(1e-9, size.x * size.z)
  const p = g.attributes.position
  const idx = g.index
  const n = idx ? idx.count : p.count
  const A = new THREE.Vector3()
  const B = new THREE.Vector3()
  const C = new THREE.Vector3()
  const u = new THREE.Vector3()
  const v = new THREE.Vector3()
  let flat = 0
  for (let t = 0; t < n; t += 3) {
    const a = idx ? idx.getX(t) : t
    const b = idx ? idx.getX(t + 1) : t + 1
    const c = idx ? idx.getX(t + 2) : t + 2
    A.fromBufferAttribute(p, a).applyMatrix4(mesh.matrixWorld)
    B.fromBufferAttribute(p, b).applyMatrix4(mesh.matrixWorld)
    C.fromBufferAttribute(p, c).applyMatrix4(mesh.matrixWorld)
    u.subVectors(B, A)
    v.subVectors(C, A)
    u.cross(v)
    const len = u.length()
    if (len && Math.abs(u.y / len) > 0.9) flat += len / 2
  }
  // halved: a solid panel presents both a top and a bottom
  return flat / 2 / plan
}

/**
 * THE REVEAL IN A RAIL — the narrow strip down the middle of a Silhouette
 * tee's face, seen from below as a thin line. Asked for: "The border has a thin
 * line running in middle of it, its slightly dark, we have to make it darker,
 * make it black".
 *
 * In the Silhouette files it is a mesh of its own: a strip about 3 mm wide
 * (Rail5 to Rail8) lying in the slot along the middle of each 14.7 mm rail
 * (Rail1 to Rail4). It was drawn in the grid's colour with the rest, so on a
 * white grid it read only as a faint shade where it sits a hair proud.
 *
 * Found by shape, not by name: a grid piece no wider across than
 * REVEAL_MAX_M, running along the same edge as a wider rail and inside its
 * width. A Tegular file has none — its four rails are each 15 or 24 mm — so
 * it is left alone. `rails` are the grid meshes with their railSide; returns
 * the ones that are reveals.
 */
export const REVEAL_MAX_M = 0.006
export const REVEAL_COLOUR = 0x050505
/**
 * The reveal's colour on a grid of this colour: black on a white grid, WHITE
 * ON A BLACK ONE — "now if the grid color is black, it will be white lines,
 * silhoutte only". The white is the white grid's own. Only a Silhouette has a
 * reveal, so only a Silhouette ever shows it. Unanswered is the default grid
 * colour, black, so white.
 */
export const revealColourFor = (gridColour) =>
  ((gridColour ?? DEFAULT_GRID_COLOUR) === 'black' ? GRID_COLOURS.white.hex : REVEAL_COLOUR)
const REVEAL_MAT = new THREE.MeshStandardMaterial({ name: 'GridReveal', color: REVEAL_COLOUR, roughness: 0.7, metalness: 0 })
/**
 * How far each reveal strip runs past the strip across it, at each end — the
 * part to cut where no tile carries the line on (see revealEnds and
 * useRevealTrim): "the corners dont overextend". A strip runs the whole length
 * of its rail, out to the far edge of the rail across it, so at a block's
 * outer edge it stood a few millimetres proud of the corner, past the strip it
 * meets.
 *
 * `{ xNeg, xPos, zNeg, zPos }` in metres: the strips along x (on z± rails)
 * cut back at their x- and x+ ends to the outer edge of the x- and x+ strips,
 * and the strips along z likewise. 0 where a side has no strip.
 */
export function revealTrim(strips) {
  const boxOf = (m) => new THREE.Box3().setFromObject(m)
  const on = (sides) => strips.filter((m) => sides.includes(m.userData.railSide)).map(boxOf)
  const alongZ = on(['x-', 'x+'])
  const alongX = on(['z-', 'z+'])
  const sideBox = (side) => { const m = strips.find((s2) => s2.userData.railSide === side); return m ? boxOf(m) : null }
  const cut = (runs, axis, negSide, posSide) => {
    if (!runs.length) return [0, 0]
    const a = Math.min(...runs.map((b) => b.min[axis]))
    const b = Math.max(...runs.map((q) => q.max[axis]))
    const n = sideBox(negSide); const p2 = sideBox(posSide)
    return [n ? Math.max(0, n.min[axis] - a) : 0, p2 ? Math.max(0, b - p2.max[axis]) : 0]
  }
  const [xNeg, xPos] = cut(alongX, 'x', 'x-', 'x+')
  const [zNeg, zPos] = cut(alongZ, 'z', 'z-', 'z+')
  return { xNeg, xPos, zNeg, zPos }
}

export function revealStrips(rails) {
  const across = (m) => {
    const side = m.userData.railSide
    const cross = side === 'x-' || side === 'x+' ? 'x' : side === 'z-' || side === 'z+' ? 'z' : null
    if (!cross) return null
    const b = new THREE.Box3().setFromObject(m)
    return { side, from: b.min[cross], to: b.max[cross], w: b.max[cross] - b.min[cross] }
  }
  const spans = rails.map((m) => [m, across(m)]).filter(([, a]) => a)
  return spans.filter(([, a]) => a.w <= REVEAL_MAX_M && spans.some(([, o]) =>
    o !== a && o.side === a.side && o.w > a.w * 2 && o.from <= a.from && o.to >= a.to)).map(([m]) => m)
}

/**
 * Split a geometry at a height, into what is below it and what reaches above.
 *
 * The frame mesh holds the grid AND the suspension rods — four of them, 6.4 mm
 * across, running the full 2,928 mm from the grid to the slab. They have to be
 * separated because they are scaled to the drop while the grid is not, and they
 * cannot be found by looking at vertex heights: a plain cylinder has vertices
 * only at its two ends, so the middle 2.8 m of a rod contains no vertex at all
 * and reads as empty space. A TRIANGLE that reaches above the cut is the test;
 * a vertex above it is not.
 *
 * Either half is null when it would be empty, so a caller can tell "nothing to
 * split" from "split into two" rather than adding invisible meshes.
 */
export function splitAtHeight(geometry, maxY, matrix) {
  const p = geometry.attributes.position
  const idx = geometry.index
  const n = idx ? idx.count : p.count
  const at = (i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(matrix)

  const under = []
  const over = []
  for (let t = 0; t < n; t += 3) {
    const a = idx ? idx.getX(t) : t
    const b = idx ? idx.getX(t + 1) : t + 1
    const c = idx ? idx.getX(t + 2) : t + 2
    // A triangle belongs to the rods if ANY corner reaches above the grid — one
    // corner on the grid and one at the slab is exactly what a rod's side is.
    const list = (at(a).y <= maxY && at(b).y <= maxY && at(c).y <= maxY) ? under : over
    list.push(a, b, c)
  }
  if (!over.length) return { below: null, above: null } // nothing to split

  const build = (list) => {
    if (!list.length) return null
    const out = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const size = attr.itemSize
      const arr = new Float32Array(list.length * size)
      list.forEach((src, i) => {
        for (let k = 0; k < size; k++) arr[i * size + k] = attr.array[src * size + k]
      })
      out.setAttribute(name, new THREE.BufferAttribute(arr, size))
    }
    return out
  }
  return { below: build(under), above: build(over) }
}

/**
 * Sort a tile model's meshes into the tile faces, the grid, and the context.
 *
 * Sorted by SHAPE rather than by name, because names survive a re-export about
 * as well as they survived the last three baffle files:
 *
 *   context  — its footprint covers most of the whole model AND it fills that
 *              footprint. Both halves are needed, and testing the footprint
 *              alone threw the cross-tees away: see the note in the classifier.
 *   panels   — flat and thin against their own width: the tiles. NOT required
 *              to arrive with UVs. The Wood Classic export ships none at all,
 *              and a flat rectangle has one sensible mapping anyway, so a
 *              planar set is generated on load rather than the tiles being
 *              refused for the want of it.
 *   face     — of those, the thinnest group. A tile here is a 3 mm face with a
 *              35 mm body behind it, and the face is what the room sees.
 *   grid     — everything else: the rails, the tees and the perimeter frame.
 */
/**
 * The height the grid actually occupies, in the model's own units.
 *
 * The MEDIAN of the pieces, not the maximum, and that distinction is the whole
 * function. The frame mesh is one of the grid pieces and reaches 2.9 m, so a
 * maximum puts the ceiling of the grid plane above the soffit it is meant to cut
 * off — nothing is clipped, the block loads 2.9 m tall, and its pick box becomes
 * a room-height slab. Nine of the ten pieces top out at 51 mm; the median says
 * so and the maximum does not.
 *
 * Returns Infinity when there is no grid to measure, which clips nothing — the
 * honest answer when there is nothing to compare against.
 */
export function gridPlaneTop(gridMeshes) {
  if (!gridMeshes?.length) return Infinity
  const boxes = gridMeshes.map((m) => new THREE.Box3().setFromObject(m))
  const mid = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  const top = mid(boxes.map((b) => b.max.y))
  const height = Math.max(1e-6, mid(boxes.map((b) => b.max.y - b.min.y)))
  return top + height * 0.5
}

export function classifyTileMeshes(root) {
  const meshes = []
  root.traverse((o) => {
    if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o)
  })
  if (!meshes.length) return { faces: [], bodies: [], grid: [], context: [] }

  const whole = new THREE.Box3()
  const boxes = new Map()
  for (const m of meshes) {
    const b = new THREE.Box3().setFromObject(m)
    boxes.set(m, b)
    whole.union(b)
  }
  const ws = whole.getSize(new THREE.Vector3())
  const wholePlan = Math.max(1e-9, ws.x * ws.z)

  // A big footprint is not enough to call something context, and believing it
  // was is how this file lost its cross-tees. `vicstripceiling_sneha001` spans
  // the whole model — because it IS the perimeter frame and the tees between the
  // rows — and 98.8% of its 225,920 triangles sit at grid height. Dropping it
  // took every divider running the short way with it.
  //
  // What actually separates a ceiling from a frame is COVERAGE: a ceiling fills
  // its footprint, a frame is mostly hole. Measured on this file, the frame
  // covers 11%; a slab would be near 100% per side.
  const context = []
  const rest = []
  for (const m of meshes) {
    const s = boxes.get(m).getSize(new THREE.Vector3())
    const wide = s.x * s.z > wholePlan * 0.5
    ;(wide && flatCoverage(m, s) > 0.5 ? context : rest).push(m)
  }

  const split = (list) => {
    const panels = []
    const grid = []
    for (const m of list) {
      const s = boxes.get(m).getSize(new THREE.Vector3())
      const plan = Math.min(s.x, s.z)
      const flat = plan > 0 && s.y < plan * 0.25
      ;(flat ? panels : grid).push(m)
    }
    return { panels, grid }
  }

  let { panels, grid } = split(rest)

  // Context only means anything as something a ceiling is SURROUNDED BY. A model
  // of a single tile is mostly tile by footprint and the tile does fill it, so
  // the test above calls the product its own surroundings and drops it, leaving
  // a model with no tiles in it.
  //
  // Nothing that leaves zero tiles was context. Put it back and sort again.
  if (!panels.length && context.length) {
    ({ panels, grid } = split([...rest, ...context]))
    context.length = 0
  }

  // the thinnest group of panels is the face; the rest are the bodies behind it
  const thickness = (m) => +boxes.get(m).getSize(new THREE.Vector3()).y.toFixed(3)
  const thinnest = panels.length ? Math.min(...panels.map(thickness)) : 0
  const faces = panels.filter((m) => thickness(m) <= thinnest * 1.5)
  const bodies = panels.filter((m) => !faces.includes(m))

  return { faces, bodies, grid, context }
}

/**
 * How much of a panel's area faces down, up, and sideways.
 *
 * Measured per triangle from its own winding, because that is the only thing
 * that says which way a surface is meant to be seen. The three ranges disagree
 * completely: the two box models are 0.35 m2 each way, and Univic Strip's panel
 * is 1.35 m2 UP and nothing down — a plane wound inside out.
 */
export function panelFacing(geometry) {
  const pos = geometry.attributes.position
  const idx = geometry.index
  const n = idx ? idx.count / 3 : pos.count / 3
  let down = 0; let up = 0; let edge = 0
  for (let t = 0; t < n; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    const ax = pos.getX(i0); const ay = pos.getY(i0); const az = pos.getZ(i0)
    const ux = pos.getX(i1) - ax; const uy = pos.getY(i1) - ay; const uz = pos.getZ(i1) - az
    const vx = pos.getX(i2) - ax; const vy = pos.getY(i2) - ay; const vz = pos.getZ(i2) - az
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz)
    if (len < 1e-12) continue
    const a = len / 2
    const d = ny / len
    if (d < -FACING) down += a
    else if (d > FACING) up += a
    else edge += a
  }
  return { down, up, edge, tris: n }
}

/** How square-on a triangle must be to count as facing the room, or the slab. */
const FACING = 0.5

/**
 * Reorder a panel's triangles so the room-facing ones come first, and group
 * them, so the mesh can wear the finish on one side and the board on the other.
 *
 * A lay-in tile is finished on ONE side, and the supplied panels are solid
 * boxes with a single material over all six faces — so without this the veneer
 * and the perforation are painted on the top and the edges too.
 *
 * Groups rather than two meshes: geometry is shared by every placed block, so
 * the reordering is paid once per MODEL and a block still draws as one object.
 *
 * A panel with no up-facing area at all is a flat plane, which has no top to
 * paint. There the SAME triangles are grouped twice and the board is drawn on
 * their reverse — see the material array in useTileBlock.
 *
 * Returns what it did, so the loader can report it rather than assume it.
 */
export function splitPanelFaces(geometry) {
  const pos = geometry.attributes.position
  const idx = geometry.index
  const n = idx ? idx.count / 3 : pos.count / 3
  const src = idx
    ? Array.from(idx.array)
    : Array.from({ length: pos.count }, (_, i) => i)

  const face = []
  const back = []
  // The area of what is NOT the face that points at the slab, accumulated here
  // because this loop already has every triangle's normal.
  let topArea = 0
  for (let t = 0; t < n; t++) {
    const [i0, i1, i2] = [src[t * 3], src[t * 3 + 1], src[t * 3 + 2]]
    const ax = pos.getX(i0); const ay = pos.getY(i0); const az = pos.getZ(i0)
    const ux = pos.getX(i1) - ax; const uy = pos.getY(i1) - ay; const uz = pos.getZ(i1) - az
    const vx = pos.getX(i2) - ax; const vy = pos.getY(i2) - ay; const vz = pos.getZ(i2) - az
    const ny = uz * vx - ux * vz
    const len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx)
    const down = len > 1e-12 && ny / len < -FACING
    if (!down && len > 1e-12 && ny / len > FACING) topArea += len / 2
    ;(down ? face : back).push(i0, i1, i2)
  }

  geometry.setIndex(face.concat(back))
  geometry.clearGroups()

  // Does the leftover actually include a TOP? That is the question, not "is
  // there anything left over" — Univic Strip's panel has 0.14 m2 of edges and
  // no top at all, so treating it as a board left a hole you could see the void
  // through from above.
  const noTop = topArea < 1e-6

  geometry.addGroup(0, face.length, 0)
  if (back.length) geometry.addGroup(face.length, back.length, 1)
  // No top of its own: the board goes on the REVERSE of the very triangles the
  // finish is on, so the panel reads as board from above and finish from below.
  if (noTop && face.length) geometry.addGroup(0, face.length, 2)

  return { faceTris: face.length / 3, backTris: back.length / 3, noTop }
}

/** The plan size of one tile, in the model's own units. */
export function tileSize(faces) {
  if (!faces.length) return null
  const b = new THREE.Box3().setFromObject(faces[0])
  const s = b.getSize(new THREE.Vector3())
  return { x: +s.x.toFixed(3), z: +s.z.toFixed(3) }
}

/**
 * The MODULE: rail centre to rail centre, in the model's own units.
 *
 * This, and not the tile and not the bounding box, is what a block occupies on
 * a ceiling. Two blocks laid side by side at the module share one tee, exactly
 * as a real grid does — the rail on the seam is one rail belonging to both. Lay
 * them out at the BOUNDING BOX instead and every seam gains a spare flange.
 *
 * Measured, because the supplied Grid_* files do not have the module their
 * names imply: `Grid_600x600mm _15mm` is a 600 mm PANEL with the rails outside
 * it, so its module is 616 mm rather than 600.
 *
 * Null when the rails are not separate meshes — the Univic Strip file carries
 * its whole frame as one object — so callers fall back to the tile size.
 */
/**
 * The grid pieces that are TEES — deep enough to be a rail. Silhouette's grid
 * also carries black reveal strips, 0.7 mm deep, lying along its tee faces a
 * fraction of a millimetre off their centre lines; counted as rails they put
 * near-zero gaps into the module and a 2.5 mm "flange" into the median.
 */
function tees(gridMeshes) {
  const sized = gridMeshes.map((m) => ({ m, s: new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()) }))
  const deepest = Math.max(...sized.map((x) => x.s.y))
  return sized.filter((x) => x.s.y > 0.25 * deepest).map((x) => x.m)
}

export function tileModule(gridMeshes) {
  if (!gridMeshes?.length) return null
  const V = () => new THREE.Vector3()
  const centres = { x: [], z: [] }
  for (const m of tees(gridMeshes)) {
    const b = new THREE.Box3().setFromObject(m)
    const s = b.getSize(V())
    const c = b.getCenter(V())
    // A rail running the long way down Z is narrow in X, and it is its X
    // position that spaces the grid in X.
    if (s.z > s.x) centres.x.push(c.x)
    else if (s.x > s.z) centres.z.push(c.z)
  }
  // Median gap, not mean: a block with a perimeter rail at each end and cross
  // tees between has one gap per bay, and a mean would be dragged by an odd one.
  const step = (cs) => {
    const sorted = [...cs].sort((a, b) => a - b)
    const gaps = []
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] > 1e-6) gaps.push(sorted[i] - sorted[i - 1])
    }
    if (!gaps.length) return null
    gaps.sort((a, b) => a - b)
    return gaps[Math.floor(gaps.length / 2)]
  }
  const x = step(centres.x)
  const z = step(centres.z)
  return x && z ? { x: +x.toFixed(3), z: +z.toFixed(3) } : null
}

/**
 * The exposed face width of a rail — the "15 mm" or "24 mm" a grid is sold as.
 *
 * A tee is widest at its flange, which is the face the room sees, so the narrow
 * plan dimension of the rail's box IS the flange. Median across the four rails,
 * for the same reason as above.
 */
export function railFlange(gridMeshes) {
  if (!gridMeshes?.length) return null
  const widths = []
  for (const m of tees(gridMeshes)) {
    const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())
    const narrow = Math.min(s.x, s.z)
    if (narrow > 1e-6) widths.push(narrow)
  }
  if (!widths.length) return null
  widths.sort((a, b) => a - b)
  return +widths[Math.floor(widths.length / 2)].toFixed(3)
}

// ---------------------------------------------------------------------------
// the finish
// ---------------------------------------------------------------------------

/**
 * Decode an image down to TILE_PX wide, so a 52 megapixel panel never reaches
 * the GPU.
 *
 * WIDTH only, so the height follows the source aspect. Passing both would make
 * every panel square, and a 1200 x 600 one is 2:1 — its grain would come out at
 * half width and its holes as ovals.
 */
async function decode(url, { flip = false } = {}) {
  const res = await fetch(url, { cache: 'force-cache' })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const blob = await res.blob()
  return createImageBitmap(blob, {
    resizeWidth: TILE_PX,
    resizeQuality: 'high',
    // For a bitmap that becomes a texture DIRECTLY — see tilePatternTexture.
    // One drawn onto a canvas first is flipped by three on upload like any
    // canvas, and must not be flipped here as well.
    ...(flip ? { imageOrientation: 'flipY' } : {}),
  })
}

/**
 * THE GRAIN VARIED, TILE TO TILE. Asked for as "we have to randomize wooden
 * textures for tiles too" — what the baffles got ("randomize the grain … the
 * direction of the grains or the angle should not change", finGrainCut), now
 * on a tile.
 *
 * A baffle's fin is cut from a sheet longer than itself, so each fin can come
 * from its own place on it. A tile cannot: every Wood Classic photo IS one
 * panel, 595 or 1195 mm, edge to edge, so there is no more veneer to move
 * along. So the photo is made to wrap ACROSS its grain — its two edges that
 * run along the grain joined where they agree best, on a line that follows the
 * grain (wrapAcrossGrain) — and each tile is cut from its own place across
 * that endless width, about half of them turned end for end. At true scale,
 * the grain along the same edge as before, never mirrored.
 *
 * Not along the grain as well: tried, and every photo is lighter at one end
 * than the other, so a join ACROSS the grain showed as a step on every tile.
 */

/** How much of the width across the grain the join overlaps. */
export const GRAIN_OVERLAP = 0.15

/**
 * Which way the grain runs in a photo: 'x' or 'y', the image axis it runs
 * along. MEASURED, not declared by size — the 600 x 600 photos run down the
 * image and the 1200 x 600 ones along it, and a photo filed the other way
 * round must not be wrapped along its grain. Along the grain a pixel is like
 * its neighbour; across it the streaks change from one to the next.
 */
export function grainAxis(data, w, h) {
  const lum = (i) => data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
  let dx = 0, nx = 0, dy = 0, ny = 0
  for (let y = 0; y < h - 1; y += 4) {
    for (let x = 0; x < w - 1; x += 4) {
      const i = (y * w + x) * 4
      dx += Math.abs(lum(i + 4) - lum(i)); nx++
      dy += Math.abs(lum(i + w * 4) - lum(i)); ny++
    }
  }
  return dx / Math.max(1, nx) <= dy / Math.max(1, ny) ? 'x' : 'y'
}

/**
 * A photo made to wrap across its grain (see the note above). RGBA in, RGBA
 * out, no canvas: the last GRAIN_OVERLAP of the width across the grain is laid
 * over the first, and each line along the grain changes from one to the other
 * at the place the two agree best — a path found by dynamic programming that
 * moves at most a pixel across per pixel along, so it follows a streak rather
 * than cutting through one. What comes back is narrower across the grain by
 * the overlap, and repeats across it without a join to be seen.
 *
 * `along` is grainAxis's answer. Returns { data, width, height, period, full,
 * path }: `period` the new width across, `full` the old one, `path` where the
 * join crosses each line along the grain.
 */
export function wrapAcrossGrain(data, w, h, along, overlap = GRAIN_OVERLAP) {
  const A = along === 'y' ? w : h // across the grain
  const N = along === 'y' ? h : w // along it
  const O = Math.max(2, Math.min(A - 2, Math.round(A * overlap)))
  const P = A - O
  const at = along === 'y' ? (a, n) => (n * w + a) * 4 : (a, n) => (a * w + n) * 4
  // e[r * N + n]: how far the tail (P + r) and the head (r) disagree there
  const e = new Float64Array(O * N)
  for (let n = 0; n < N; n++) {
    for (let r = 0; r < O; r++) {
      const t = at(P + r, n)
      const s = at(r, n)
      const d0 = data[t] - data[s], d1 = data[t + 1] - data[s + 1], d2 = data[t + 2] - data[s + 2]
      e[r * N + n] = d0 * d0 + d1 * d1 + d2 * d2
    }
  }
  // the cheapest path along the grain, one place across per line
  const cost = new Float64Array(O * N)
  const back = new Int8Array(O * N)
  for (let r = 0; r < O; r++) cost[r * N] = e[r * N]
  for (let n = 1; n < N; n++) {
    for (let r = 0; r < O; r++) {
      let best = cost[r * N + n - 1], k = 0
      if (r > 0 && cost[(r - 1) * N + n - 1] < best) { best = cost[(r - 1) * N + n - 1]; k = -1 }
      if (r < O - 1 && cost[(r + 1) * N + n - 1] < best) { best = cost[(r + 1) * N + n - 1]; k = 1 }
      cost[r * N + n] = best + e[r * N + n]
      back[r * N + n] = k
    }
  }
  let r = 0
  for (let q = 1; q < O; q++) if (cost[q * N + N - 1] < cost[r * N + N - 1]) r = q
  const path = new Int16Array(N)
  for (let n = N - 1; n >= 0; n--) { path[n] = r; r += back[r * N + n] }
  // before the join the tail, from it on the head; past the overlap the photo
  const width = along === 'y' ? P : w
  const height = along === 'y' ? h : P
  const out = new Uint8ClampedArray(width * height * 4)
  const put = along === 'y' ? (a, n) => (n * width + a) * 4 : (a, n) => (a * width + n) * 4
  for (let n = 0; n < N; n++) {
    for (let a = 0; a < P; a++) {
      const from = at(a < O && a < path[n] ? P + a : a, n)
      const to = put(a, n)
      out[to] = data[from]; out[to + 1] = data[from + 1]; out[to + 2] = data[from + 2]; out[to + 3] = 255
    }
  }
  return { data: out, width, height, period: P, full: A, path }
}

/**
 * Two cuts too alike to sit side by side: the same way round, and less than
 * this far apart across the wrapped width (as a fraction of it).
 */
export const GRAIN_APART = 0.2

/**
 * The cuts a perforated tile chooses between. Its holes are part of the same
 * picture as its wood, and the holes may not move, so it cannot be cut
 * anywhere at all the way a plain veneer is — each of these is drawn into its
 * own copy of the perforated face (tileTexture), four in all.
 */
export const PERF_GRAIN_CUTS = [
  { shift: 0, turn: false },
  { shift: 0.25, turn: true },
  { shift: 0.5, turn: false },
  { shift: 0.75, turn: true },
]

/**
 * Where each tile of a block is cut from: { shift, turn } per tile, in reading
 * order. `shift` is a place across the wrapped width, 0 to 1; `turn` is end
 * for end. Seeded by the block (grainSeed of its id), so a tile shows the same
 * grain every time it is drawn and two blocks differ. A cut too like the tile
 * to its left or the one above it (GRAIN_APART) is drawn again, so no two
 * neighbours match. With `palette` (PERF_GRAIN_CUTS) each tile takes one of
 * those instead, never the same one as either neighbour, and its `variant`
 * says which.
 */
export function tileGrainCuts(seed, nx, count, palette = null) {
  let s = (Math.imul((seed >>> 0) ^ 0x2545f491, 0x9e3779b1)) | 0
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const across = Math.max(1, nx | 0)
  const apart = (a, b) => {
    if (palette) return a.variant !== b.variant
    const d = Math.abs(a.shift - b.shift) % 1
    return a.turn !== b.turn || Math.min(d, 1 - d) >= GRAIN_APART
  }
  const cuts = []
  for (let i = 0; i < count; i++) {
    const near = [i % across ? cuts[i - 1] : null, i >= across ? cuts[i - across] : null].filter(Boolean)
    let cut = null
    for (let k = 0; k < 16; k++) {
      if (palette) {
        const variant = Math.min(palette.length - 1, Math.floor(rand() * palette.length))
        cut = { ...palette[variant], variant }
      } else {
        cut = { shift: rand(), turn: rand() < 0.5 }
      }
      if (near.every((m) => apart(m, cut))) break
    }
    // Sixteen tries and still too alike — only possible with a palette of
    // fewer than three — so step to the next one that is not a neighbour.
    if (palette && !near.every((m) => apart(m, cut))) {
      for (let v = 0; v < palette.length; v++) {
        if (near.every((m) => m.variant !== v)) { cut = { ...palette[v], variant: v }; break }
      }
    }
    cuts.push(cut)
  }
  return cuts
}

/**
 * THE FIELD A TILE'S GRAIN IS LAID ACROSS, as a string (a store selector can
 * compare it, and it is the effect's dependency): "seed|width|i,j|quarter".
 *
 * A block on its own is its own field. But tiles laid from the brush come down
 * ONE ITEM A TILE, grouped — so seeded by the item, each tile would be cut
 * with no idea of the tile beside it, and one neighbour in five would match.
 * So a grouped tile's field is the whole GROUP: seeded by the group, and each
 * block placed in it by where it sits, in modules, from the group's corner.
 * The rule that no two neighbours match then holds between the separate tiles
 * of one placing exactly as it does inside a block, and moving the group
 * moves its grain with it.
 *
 * `width` is the field's, in this block's modules; `i,j` where this block's
 * corner sits in it; `quarter` its turn on the ceiling, 0 to 3.
 *
 * A TILE OF A SET KEEPS ITS PLACE. Since tiles can be ungrouped and moved one
 * by one, the field is the SET they were laid as (`tileSet`), and each tile
 * carries where it sat in that block (`tileAt`, given in splitTileBlock) — so
 * Ungroup, a move or a turn leaves its grain alone, and the neighbour rule is
 * the block's as it was laid. Worked out from positions only for what has no
 * place of its own: a block alone, or a tile from a file written before sets.
 */
export function tileGrainKey(item, items, g) {
  if (item.tileSet && Array.isArray(item.tileAt)) {
    const [i, j, cols] = item.tileAt
    return `${grainSeed(item.tileSet)}|${Math.max(1, cols)}|${i},${j}|0`
  }
  const quarter = ((Math.round((item.rot ?? 0) / 90) % 4) + 4) % 4
  const fp = footprint(item, g)
  const cols = Math.max(1, item.params?.cols ?? 1)
  const rows = Math.max(1, item.params?.rows ?? 1)
  // a module on the ceiling, across and down: a quarter turn swaps them
  const mx = fp.ci / (quarter % 2 ? rows : cols)
  const mz = fp.cj / (quarter % 2 ? cols : rows)
  const members = item.tileSet ? items.filter((m) => m.tileSet === item.tileSet)
    : item.groupId ? items.filter((m) => m.groupId === item.groupId && m.type === 'tiles')
      : []
  let i0 = fp.i0, j0 = fp.j0, i1 = fp.i0 + fp.ci
  for (const m of members) {
    const f = footprint(m, g)
    i0 = Math.min(i0, f.i0); j0 = Math.min(j0, f.j0); i1 = Math.max(i1, f.i0 + f.ci)
  }
  const width = Math.max(1, Math.round((i1 - i0) / mx))
  const seed = grainSeed(item.tileSet ?? item.groupId ?? item.id)
  return `${seed}|${width}|${Math.round((fp.i0 - i0) / mx)},${Math.round((fp.j0 - j0) / mz)}|${quarter}`
}

/**
 * Where in its field (tileGrainKey) the block's tile `k` sits, as the index
 * into tileGrainCuts' table. `nx` x `nz` is the block, read row by row. A turn
 * of the block turns its rows with it: three turns a block by +90° about y,
 * which carries its +x to the ceiling's −z and its +z to +x.
 */
export function tileGrainIndex(key, nx, nz, k) {
  const [, w, at, q] = String(key).split('|')
  const width = Number(w) || 1
  const [oi, oj] = (at ?? '0,0').split(',').map(Number)
  const bi = k % nx
  const bj = Math.floor(k / nx)
  const quarter = Number(q) || 0
  const [ci, cj] = quarter === 1 ? [bj, nx - 1 - bi]
    : quarter === 2 ? [nx - 1 - bi, nz - 1 - bj]
      : quarter === 3 ? [nz - 1 - bj, bi]
        : [bi, bj]
  return (oj + cj) * width + (oi + ci)
}

/** The seed and the width out of a tileGrainKey. */
export function tileGrainOf(key) {
  const [seed, width] = String(key ?? '').split('|')
  return { seed: Number(seed) >>> 0, width: Math.max(1, Number(width) || 1) }
}

/**
 * One tile's own copy of a plain veneer, cut where `cut` says. A CLONE, so
 * the picture is uploaded once and every tile only moves where it reads from
 * — the same bargain a fabric tile's crop makes. The wrapped width repeats,
 * so `shift` can be anywhere; a turn runs both ways back, which is a half
 * turn and not a mirror. Marked, so whoever replaces it knows to dispose it.
 */
export function grainCutTexture(base, cut) {
  const g = base.userData?.grain
  const t = base.clone()
  t.userData.tileGrainCut = { shift: cut.shift, turn: cut.turn }
  if (g) t.offset[g.across === 'u' ? 'x' : 'y'] += cut.shift
  if (cut.turn) {
    t.offset.set(t.offset.x + t.repeat.x, t.offset.y + t.repeat.y)
    t.repeat.set(-t.repeat.x, -t.repeat.y)
  }
  return t
}

/**
 * A veneer's photo, decoded once and wrapped across its grain (see above),
 * kept per size and code: one plain texture is made from it, and each of a
 * perforated finish's cuts is drawn from it.
 */
const woodSheets = new Map() // "size|code" -> Promise<{ canvas, along, period, full }>

function woodSheet(sizeKey, wood) {
  const key = `${sizeKey}|${wood.code}`
  if (!woodSheets.has(key)) {
    woodSheets.set(key, (async () => {
      const bmp = await decode(ASSET_BASE + TILE_TEX + wood.file)
      const w = bmp.width
      const h = bmp.height
      const read = new OffscreenCanvas(w, h)
      const rx = read.getContext('2d', { willReadFrequently: true })
      rx.drawImage(bmp, 0, 0, w, h)
      bmp.close()
      const px = rx.getImageData(0, 0, w, h).data
      const along = grainAxis(px, w, h)
      const wrapped = wrapAcrossGrain(px, w, h, along)
      const canvas = new OffscreenCanvas(wrapped.width, wrapped.height)
      canvas.getContext('2d').putImageData(new ImageData(wrapped.data, wrapped.width, wrapped.height), 0, 0)
      return { canvas, along, period: wrapped.period, full: wrapped.full, width: w, height: h }
    })())
    woodSheets.get(key).catch(() => woodSheets.delete(key))
  }
  return woodSheets.get(key)
}

/**
 * Combine a wood base and a perforation into the one texture a tile wears.
 *
 * MULTIPLY, because the perforation is a white sheet with dark holes and no
 * alpha to it: white is 1 and leaves the wood as it is, a hole is dark and
 * darkens what is under it. Painting the holes on rather than cutting them
 * through is what was asked for, and it is also the only thing a JPEG can do.
 *
 * The canvas keeps the PANEL's aspect, not a square: a 1200 x 600 panel is a
 * 2:1 image, and forcing it into a square canvas would squash the grain to half
 * width before it ever reached a tile. How many times it then repeats across a
 * tile is worked out by tileRepeat from the module.
 *
 * It is a texture in its own right and is disposed by its owner.
 *
 * THE GRAIN VARIED (see tileGrainCuts). A PLAIN veneer is the wrapped sheet
 * itself, wider across its grain than one tile needs: the texture repeats it
 * at true scale, and each tile wears its own clone moved to its own place
 * (grainCutTexture), so a field of forty is one upload. A PERFORATED face
 * cannot move that way — its holes are in the same picture — so the wood is
 * drawn into it at one of PERF_GRAIN_CUTS (`variant`) before the holes go on.
 */
export async function tileTexture(sizeKey, woodCode, perforationCode, { tileMm, variant = 0 } = {}) {
  const wood = woodOf(sizeKey, woodCode)
  if (!wood) return null
  const perf = perforationOf(sizeKey, perforationCode)

  const base = ASSET_BASE + TILE_TEX
  const sheet = await woodSheet(sizeKey, wood)
  // Across the grain, as the texture names its axes: u is the image's x.
  const across = sheet.along === 'y' ? 'u' : 'v'
  const [rx, rz] = tileRepeat(sizeKey, tileMm)
  const finish = (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.generateMipmaps = true
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.needsUpdate = true
    return tex
  }

  if (!perf) {
    const tex = new THREE.CanvasTexture(sheet.canvas)
    // A whole panel's width across the grain is more than one turn of the
    // wrapped sheet: full / period of them, so the grain stays at true scale.
    const wider = sheet.full / sheet.period
    tex.repeat.set(across === 'u' ? rx * wider : rx, across === 'v' ? rz * wider : rz)
    tex.userData.grain = { across, along: sheet.along, full: sheet.full, period: sheet.period }
    return finish(tex)
  }

  const w = sheet.width
  const h = sheet.height
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d')
  // The wood at its cut: the wrapped sheet laid side by side across the grain
  // from `shift` on, the whole of it turned end for end where the cut says.
  const cut = PERF_GRAIN_CUTS[variant] ?? PERF_GRAIN_CUTS[0]
  if (cut.turn) { ctx.translate(w, h); ctx.rotate(Math.PI) }
  const s = Math.round(cut.shift * sheet.period)
  if (across === 'u') for (let x = -s; x < w; x += sheet.period) ctx.drawImage(sheet.canvas, x, 0)
  else for (let y = -s; y < h; y += sheet.period) ctx.drawImage(sheet.canvas, 0, y)
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  if (perf) {
    // Drawn to the WOOD's rectangle. The two are the same panel photographed
    // twice, so they agree in shape; if a perforation is ever filed at a
    // different aspect the manifest says so rather than this silently stretching
    // it without a word.
    const perfBmp = await decode(base + perf.file)
    // The SHEET is cropped to the panel it contains, so the crop marks and the
    // caption never reach a tile and the perforated field registers with the
    // edge-to-edge wood underneath it. See PERF_BLEED.
    const bx = Math.round(perfBmp.width * PERF_BLEED)
    const by = Math.round(perfBmp.height * PERF_BLEED)
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(
      perfBmp,
      bx, by, perfBmp.width - bx * 2, perfBmp.height - by * 2,
      0, 0, w, h,
    )
    ctx.globalCompositeOperation = 'source-over'
    perfBmp.close()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.repeat.set(rx, rz)
  tex.userData.grain = { across, along: sheet.along, variant }
  return finish(tex)
}

/**
 * The printed face of one pattern tile.
 *
 * ONE IMAGE, decoded and put on the tile. No second photograph multiplied over
 * it the way a wood face carries its perforation, because a pattern IS the
 * whole face — that is what makes it a different range rather than another
 * base colour.
 *
 * It goes through the same `decode` as everything else, so a 3514 px artwork
 * lands on the GPU at TILE_PX like a 7205 px veneer does. And it is drawn to
 * the tile ONCE — `tileRepeat` is not used. The wood panels are photographs of
 * a MODULE that a bigger tile repeats; a pattern is drawn for the 595 mm panel
 * it is printed on, so repeating it would put four medallions on one tile.
 */
export const PATTERN_PANEL_MM = 595

export async function tilePatternTexture(family, code, { tileMm } = {}) {
  const entry = patternOf(family, code)
  if (!entry) return null
  // FLIPPED AT DECODE — the fault Cloud Series had (lib/cloudSeries.js), here
  // on every printed tile. three's `flipY` is ignored for an ImageBitmap, so
  // the texture went up unflipped, the top of each image landed on the tile's
  // −z edge, and seen from below every design was a MIRROR image of its file.
  // Measured: each rendered tile matched its own file turned over top to
  // bottom (r = 0.34–0.42) and nothing else (≤ 0.15). Invisible on a medallion,
  // and exactly what a Floral set showed: four quarters that would not meet.
  // Flipped once, here, with flipY off so a browser that did honour it would
  // not turn it back.
  const bmp = await decode(assetUrl(PATTERN_TEX + entry.file), { flip: true })
  const tex = new THREE.CanvasTexture(bmp)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  // A PANEL, cut to the tile — asked for as "just cut 600x600". The Univic
  // Strip photos are whole 600 x 1400 mm panels, 814 x 1900 px; the tile wears
  // the full width and as much of the length again, a square from the middle.
  if (entry.cut) {
    const ry = Math.min(1, bmp.width / bmp.height)
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
    tex.repeat.set(1, ry)
    tex.offset.set(0, (1 - ry) / 2)
    tex.generateMipmaps = true
    tex.minFilter = THREE.LinearMipmapLinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.needsUpdate = true
    return tex
  }
  // AT TRUE SCALE, NEVER STRETCHED. Every file supplied is drawn for a 595
  // square. On a panel that is longer — Embossed is also pressed 600 x 1200 —
  // the artwork repeats along it at the size it is printed, so a medallion is
  // a medallion rather than an oval. Stretching one square over a 2:1 board
  // would be drawing a product nobody makes.
  const t = tileMm ?? { x: PATTERN_PANEL_MM, z: PATTERN_PANEL_MM }
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(
    Math.max(1, Math.round(t.x / PATTERN_PANEL_MM)),
    Math.max(1, Math.round(t.z / PATTERN_PANEL_MM)),
  )
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/**
 * A fabric face for one tile, cropped out of the panel at TRUE SCALE.
 *
 * Designer Textile is the same 1200 x 2800 mm photographed sheet the baffles
 * are cut from, and a tile takes a patch of it: a 595 square tile shows 595 mm
 * of real cloth, so the weave is at life size and a tile beside a fin is the
 * same fabric at the same size.
 *
 * That is a crop, not a fit — repeat below 1 with an offset, which is exactly
 * what RepeatWrapping does. Nothing is squashed, because nothing is being made
 * to fill anything.
 *
 * The crop is CENTRED and the same for every tile, which is what was asked for:
 * one patch, repeated. A large field will therefore show the repeat, and the
 * alternative — successive tiles taking successive patches — is a different
 * offset here and nothing else.
 *
 * There is no perforation. A fabric-faced tile is fabric edge to edge; the PF
 * codes belong to Wood Classic, and tileMissingFields does not ask for one.
 */
export async function tileTextileTexture(code, { tileMm } = {}) {
  const sheet = await loadTextileSheet(code)
  if (!sheet) return null
  const t = tileMm ?? { x: 595, z: 595 }
  // The sheet arrives turned a quarter: its canvas X is the panel's 2800 mm
  // side and its Y the 1200 mm side. A tile's long axis goes on the long side.
  const sheetX = TEXTILE_SHEET.h * 1000
  const sheetY = TEXTILE_SHEET.w * 1000
  const rx = Math.min(1, t.x / sheetX)
  const ry = Math.min(1, t.z / sheetY)
  // Cloned so this tile can hold its own crop; a clone shares its Source, so
  // every tile in the range wearing one fabric is still one upload.
  const tex = sheet.tex.clone()
  tex.repeat.set(rx, ry)
  tex.offset.set((1 - rx) / 2, (1 - ry) / 2)
  tex.needsUpdate = true
  return tex
}

// ---------------------------------------------------------------------------
// the product
// ---------------------------------------------------------------------------

/**
 * The grid widths the range is offered in — the flange, the face the room sees.
 *
 * A live array rather than a list, filled from whatever Grid_* files are on
 * disk. Two today; a 38 mm set would be four more files and no code.
 */
export const TILE_GRIDS = []

/** Filled by applyTileModels(). A live array, like CLOUD_MODELS. */
export const TILE_MODELS = []

/**
 * What every tile file MEASURES, keyed by its path — including the ones that
 * are not offered by (size, grid).
 *
 * A range that names one file still wants its module read off the model rather
 * than declared here. That is the same bargain everything else in this file
 * makes, and it is what stops a "600 module" that is really 616 from going
 * unnoticed.
 */
export const TILE_MEASURED = new Map()

export const measuredTile = (file) => TILE_MEASURED.get(file) ?? null

/** Grid widths available, narrowest first. */
/**
 * The grids a size is made in, as KEYS: a tee width (15, 24) or a grid type
 * ('silhouette', a 15 mm tee with a reveal). Widths first, smallest first, then
 * the named types — so the panel reads 15 mm Exposed T Grid · 24 mm Exposed T
 * Grid · 15 mm Shadow Line Grid.
 */
export const tileGridsFor = (sizeKey) =>
  [...new Set(TILE_MODELS.filter((m) => !sizeKey || m.sizeKey === sizeKey).map((m) => m.grid))]
    .sort((a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b
      : typeof a === 'number' ? -1 : typeof b === 'number' ? 1 : String(a).localeCompare(String(b))))

/**
 * What a grid is called on screen. The two plain tees were "Tegular 15 mm" and
 * "Tegular 24 mm", and the one with the reveal "Silhouette 15 mm". Renamed:
 * "tegular name change to 15/25mm exposed t grid" (decided with the user: the
 * widths stay 15 and 24) and "silhouette name change to 15mm shadow line
 * grid". Names only — the keys (15, 24, 'silhouette') and the models are as
 * they were.
 */
export const gridLabel = (g) => (g === 'silhouette' ? '15 mm Shadow Line Grid' : `${g} mm Exposed T Grid`)

/**
 * The colours a grid is drawn in. VISUALISATION ONLY: the grid is not supplied,
 * so this is never on the schedule — it is here so a ceiling can be seen in the
 * grid it will actually hang in. Black is what every grid was drawn in before
 * the choice existed, and it is the material the model fixer bakes.
 */
export const GRID_COLOURS = {
  black: { id: 'black', label: 'Black', hex: 0x0b0b0b, roughness: 0.55, metalness: 0.25 },
  white: { id: 'white', label: 'White', hex: 0xf2f2ee, roughness: 0.5, metalness: 0.1 },
}
export const DEFAULT_GRID_COLOUR = 'black'

/**
 * The grid colours a grid TYPE comes in. A Silhouette grid is white only —
 * "in ceiling tiles, there should only be white grid option when
 * silhouette" — so the field offers White alone, and reconcileTile sets it.
 * The Tegular grids come in both.
 */
export const gridColoursFor = (grid) => (grid === 'silhouette' ? ['white'] : Object.keys(GRID_COLOURS))

/** Said wherever the grid is chosen or shown: it is not part of the order. */
export const GRID_CAVEAT = 'The grid is for visualisation only and is not supplied.'

/** Size keys the MODELS publish — which is not the same as what the textures do. */
export const tileModelSizes = () =>
  [...new Set(TILE_MODELS.map((m) => m.sizeKey))]

/**
 * A model whose module is much longer in Z than in X is turned a quarter on
 * load, so every tile block lies long-side-along-X.
 *
 * The supplied 600x1200 files run their long axis down Z; the size is labelled
 * "1200 × 600" and its textures are 2:1 LANDSCAPE, 14291 x 7205, with u on the
 * long edge. Left as they came, the wood grain would land across the tile
 * instead of along it and be stretched 2:1 doing it.
 *
 * The ratio has to be loose: the "square" 600x600 file measures 617 x 619, so a
 * bare `z > x` would turn it too.
 */
export const LONG_AXIS_RATIO = 1.1
export const needsQuarterTurn = (mod) => !!mod && mod.z > mod.x * LONG_AXIS_RATIO

/** Adopt the tile models a manifest describes. */
export function applyTileModels(list) {
  TILE_MODELS.length = 0
  TILE_MEASURED.clear()
  for (const t of Array.isArray(list) ? list : []) {
    if (!t?.file || !t.tile) continue
    TILE_MEASURED.set(t.file, {
      tileMm: { x: t.tile.x * 1000, z: t.tile.z * 1000 },
      moduleMm: t.module ? { x: t.module.x * 1000, z: t.module.z * 1000 } : null,
      flangeMm: t.flangeMm ?? null,
      tilesInFile: t.parts?.faces?.n ?? 1,
    })
    if (!t.grid) continue
    const turn = needsQuarterTurn(t.module)
    const swap = (v) => (turn && v ? { x: v.z, z: v.x } : v ? { ...v } : null)
    // The KEY comes from the filename, long edge first, because it has to match
    // the texture folders on disk — which are 600x600 and 1200x600. The
    // GEOMETRY comes from the measurement. The two disagree by the flange and
    // that is the point: see the note on tileModule.
    const [a, b] = t.grid.sizeKey.split('x').map(Number)
    TILE_MODELS.push({
      id: t.id,
      file: t.file,
      sizeKey: `${Math.max(a, b)}x${Math.min(a, b)}`,
      gridMm: t.grid.gridMm,
      // What the grid is CHOSEN by: the tee width, or a type where two grids
      // share one — Silhouette is a 15 mm tee too.
      grid: t.grid.id ?? t.grid.gridMm,
      quarterTurn: turn,
      tileMm: swap({ x: t.tile.x * 1000, z: t.tile.z * 1000 }),
      moduleMm: swap(t.module && { x: t.module.x * 1000, z: t.module.z * 1000 }),
      flangeMm: t.flangeMm ?? null,
      // How many tiles the FILE holds. One means the app repeats it to make a
      // field; more means the file is already the block and is left alone.
      tilesInFile: t.parts?.faces?.n ?? 1,
      corrected: !!t.corrected,
      cols: 1,
      rows: 1,
    })
  }
  // A model re-cut onto a true module supersedes the file it came from. Both
  // are in the manifest — the supplied one is still what was delivered — but
  // only one can be offered for a given size and tee, and it is the one that
  // tiles. Delete assets/models/ceiling_tiles/corrected and the originals come
  // straight back.
  const superseded = new Set()
  for (const m of TILE_MODELS) {
    if (m.corrected) superseded.add(`${m.sizeKey}|${m.grid}`)
  }
  const kept = TILE_MODELS.filter(
    (m) => m.corrected || !superseded.has(`${m.sizeKey}|${m.grid}`)
  )
  TILE_MODELS.length = 0
  for (const m of kept) TILE_MODELS.push(m)

  TILE_GRIDS.length = 0
  for (const g of tileGridsFor(null)) TILE_GRIDS.push(g)
  return TILE_MODELS.length
}

/** The model for a spec, or null when that combination is not on disk. */
export function tileModelFor(p) {
  const spec = tileTypeOf(p?.ttype)
  if (spec.model) {
    // Measured off the file where the manifest has read it; the declaration in
    // TILE_TYPES is only the fallback for before it has loaded.
    const m = measuredTile(spec.model)
    return {
      id: spec.id, file: spec.model, quarterTurn: false,
      cols: spec.cols, rows: spec.rows,
      tilesInFile: m?.tilesInFile ?? spec.cols * spec.rows,
      tileMm: { ...(m?.tileMm ?? spec.tileMm) },
      moduleMm: m?.moduleMm ? { ...m.moduleMm } : null,
      flangeMm: m?.flangeMm ?? null,
    }
  }
  const size = p?.size ?? DEFAULT_TILE_SIZE
  const grid = p?.grid ?? DEFAULT_TILE_GRID
  return TILE_MODELS.find((m) => m.sizeKey === size && m.grid === grid) ?? null
}

/**
 * Tile types. One for now, and the shape of the object is the point: a second
 * range drops in beside Wood Classic without any of the callers changing.
 */
export const TILE_TYPES = {
  'wood-classic': {
    id: 'wood-classic',
    // "Wood Classics", one of the four main ranges — see TILE_CATEGORIES
    label: 'Wood Classics',
    hint: 'veneer lay-in tile, unperforated',
    range: 'woodClassic',
    // THE VENEER ALONE. Asked for as "Wood Classic will not have the
    // perforation patterns, just the wooden finishes; Perforation will have
    // both." It was one range that always asked for both.
    perforated: false,
    // No single model: the range is four supplied files, one per size and grid
    // width, resolved by tileModelFor. The GENERATED Tile 600x600.glb it used
    // to name is still in the folder and still measures its own spec exactly —
    // which is what checked tileModule and railFlange when they were written.
    cols: 1,
    rows: 1,
    tileMm: { x: 595, z: 595 },
  },
  // The same tile, the same veneers and the same models as Wood Classic, with
  // a perforation laid over the veneer. Its own range so that one with and one
  // without are two choices in the Type list rather than a second question
  // every Wood Classic tile had to answer.
  perforated: {
    id: 'perforated',
    // "Wood Perforations", one of the four main ranges — see TILE_CATEGORIES
    label: 'Wood Perforations',
    hint: 'Wood Classic veneer, perforated',
    range: 'woodClassic',
    perforated: true,
    cols: 1,
    rows: 1,
    tileMm: { x: 595, z: 595 },
  },
  'designer-textile': {
    id: 'designer-textile',
    label: 'Designer Textile',
    hint: 'fabric-faced lay-in tile',
    // NOT OFFERED. The range works — the crop, the schedule line, the sheet
    // retention and its guards are all still here and still tested — it is just
    // not in the Type list. One word to bring it back, which is the whole point
    // of hiding it rather than deleting it.
    //
    // Kept reachable by reconcileTile on purpose: a layout saved while it WAS
    // offered still loads and still renders, rather than coming back as a
    // range this build has never heard of.
    hidden: true,
    // The same four Grid_* lay-in files Wood Classic uses, resolved by size and
    // grid — the tile and its tee are the same product, only the face differs.
    // What this entry really declares is the RANGE, which is what decides
    // whether the panel is a veneer or a fabric.
    range: 'designerTextile',
    cols: 1,
    rows: 1,
    tileMm: { x: 595, z: 595 },
  },
  temp: {
    id: 'temp',
    label: 'Temp 600 × 600',
    hint: 'generated · a TRUE 600 module',
    // NOT OFFERED. It was a reference for what a true 600 module looks like,
    // not a product anybody orders, and its name says as much — a Type list
    // that ships with something called Temp in it is a list nobody trusts.
    //
    // Hidden rather than deleted, the same bargain Designer Textile makes
    // above: the model, its guards and the dimensions it proves are all still
    // here and still tested, one word brings it back, and a layout saved while
    // it WAS offered still loads instead of coming back as a range this build
    // has never heard of.
    hidden: true,
    range: 'woodClassic',
    // The model built by scripts/build-tile-model.mjs, where its dimensions
    // live. It is here as a reference: unlike the supplied Grid_* files it sits
    // on a real 600 mm module — 595 of tile inside a 24 mm tee — so a field of
    // it lays out on round numbers and every seam is one shared tee.
    model: 'ceiling_tiles/Tile 600x600.glb',
    // Hidden, and left asking for a perforation as it always did.
    perforated: true,
    cols: 1,
    rows: 1,
    tileMm: { x: 595, z: 595 },
    // 600 x 600 only: the model is square, and the 1200 x 600 textures are 2:1
    // landscape, so offering that size would stretch a wide panel over a square
    // tile. A type that lists no sizes is offered all of them.
    sizes: ['600x600'],
  },
  // THE SUPPLIED BLOCK MODEL, SET ASIDE. Univic Strip is a ceiling-tile range
  // on the 600 x 600 lay-in tile now (see PHOTO_FAMILIES), chosen over this
  // file: 12 tiles of 1265 x 1289 mm matches no panel the range is sold in, and
  // it wore Wood Classic's veneers rather than the strip finish.
  //
  // Hidden rather than deleted — the bargain Temp and Designer Textile make: the
  // model, its guards and what they prove are all still here and still tested.
  // Renamed, because `univicstrip` is the family's name now, and this table is
  // read before the families are.
  'univicstrip-block': {
    id: 'univicstrip-block',
    label: 'Univic Strip (block model)',
    hint: '12 tiles, strip ceiling',
    hidden: true,
    range: 'woodClassic',
    model: 'ceiling_tiles/Ceiling Grid Univic Strip.fbx',
    // Hidden, and left asking for a perforation as it always did.
    perforated: true,
    // 12 tiles, 4 across by 3 down, each 1265 x 1289 mm — a module that matches
    // no panel size the range is sold in. See the note at the top of this file.
    cols: 4,
    rows: 3,
    tileMm: { x: 1265, z: 1289 },
  },
}

/** The type a tile spec opens on, and the one every fallback uses. */
export const DEFAULT_TILE_TYPE = 'wood-classic'

/**
 * A Type per pattern family, built from what the folders hold.
 *
 * NOT ENTRIES IN TILE_TYPES. The families are read off disk — drop CT6's
 * artwork in and it is a range, with no code to write — and a static list
 * would have to be kept in step with a folder by hand, which is the one thing
 * this codebase has repeatedly decided not to do.
 *
 * Everything else about them is the lay-in tile Wood Classic already is: the
 * same Grid_* files, the same 595 mm square panel, one tile per block. What
 * differs is the FACE — one printed image rather than a veneer with a
 * perforation over it — which is what `range` says.
 */
export function patternType(family) {
  if (!PATTERNS.families[family]) return null
  const photo = PHOTO_FAMILIES[family]
  // A family supplied in size folders says which sizes it is made in by having
  // them; one supplied flat is the 595 square, unless PATTERN_SIZES says more.
  const supplied = [...new Set(PATTERNS.families[family].map((t) => t.size).filter(Boolean))]
  return {
    id: family,
    label: patternLabel(family),
    hint: photo?.hint ?? 'printed lay-in tile',
    range: 'pattern',
    family,
    printed: !photo,
    cols: 1,
    rows: 1,
    tileMm: { x: 595, z: 595 },
    // Square at 595 unless the family says otherwise — see PATTERN_SIZES.
    sizes: PATTERN_SIZES[family] ?? (supplied.length ? supplied : ['600x600']),
    ...(PATTERN_THICKNESSES[family] ? { thicknesses: PATTERN_THICKNESSES[family] } : {}),
  }
}

export const tileTypeOf = (key) =>
  TILE_TYPES[key] ?? patternType(key) ?? TILE_TYPES[DEFAULT_TILE_TYPE]

/**
 * The ranges the picker offers, which is not every range that EXISTS.
 *
 * A hidden one still loads, still reconciles and still renders — it is only
 * absent from the list of things you can choose.
 */
/**
 * RANGES WITHDRAWN: no longer offered anywhere a range is chosen — the Range
 * list, the range viewer, the paint tool — though their folders stay on disk
 * and a ceiling saved with one still draws it (reconcileTile keeps any range
 * it knows).
 *
 * Univic Strip: "Vic Strip is no longer an option for ceiling tiles", and at
 * the 23 November meeting, "big strip will be removed" — its lip has to be cut
 * off to sit a 595 mm tile in a 600 mm grid.
 */
export const TILE_RANGES_WITHDRAWN = new Set(['univicstrip'])
export const tileRangeWithdrawn = (id) => TILE_RANGES_WITHDRAWN.has(id)

export const tileTypesOffered = () => {
  const families = PATTERNS.order.filter((f) => !tileRangeWithdrawn(f)).map(patternType).filter(Boolean)
  return [
    ...Object.values(TILE_TYPES).filter((t) => !t.hidden),
    // the photographed families sit with the ranges, the printed ones after
    ...families.filter((t) => !t.printed),
    ...families.filter((t) => t.printed),
  ]
}

/**
 * THE FOUR MAIN RANGES: "four main categories in ceiling tiles are arte, wood
 * classics, wood perforations, and nest (herraboard name change) — all the
 * other textures come under arte". The Range field offers these four; ARTE is
 * not a range of its own but every printed family but Nest (Artwork, Arabic,
 * Heritage, Ornamental, Floral, Embossed), and choosing it asks which, in a
 * field of its own under Range ("Arte collection" — decided with the user).
 * The other three ARE ranges, so their category is their range's id.
 *
 * `category` is a param of its own because Arte can be chosen before its
 * collection is: reconcileTile derives it from the range whenever there is
 * one, and keeps 'arte' only while the collection is still to choose.
 */
export const NEST_FAMILY = 'CT7'
export const ARTE = 'arte'
/** Is this range one of Arte's — a printed family other than Nest? */
export const isArteFamily = (id) => {
  if (id == null || id === NEST_FAMILY || TILE_TYPES[id]) return false
  const t = patternType(id)
  // before the families load, a CT code is still known for what it is
  return t ? t.printed !== false : /^CT\d+$/.test(String(id))
}
/** The main range a range belongs to: 'arte' for Arte's, else the range itself. */
export const tileCategoryOf = (ttype) => (ttype == null ? null : isArteFamily(ttype) ? ARTE : ttype)
/** Arte's collections, in the order the folders give them. */
export const arteFamiliesOffered = () => tileTypesOffered().filter((t) => isArteFamily(t.id))
/** The main ranges offered, in the client's order: Arte, Wood Classics, Wood Perforations, Nest. */
export function tileCategoriesOffered() {
  const offered = tileTypesOffered()
  const arte = arteFamiliesOffered()
  return [
    ...(arte.length ? [{ id: ARTE, label: 'Arte', hint: `printed lay-in tile — ${arte.map((t) => t.label).join(', ')}` }] : []),
    ...['wood-classic', 'perforated', NEST_FAMILY]
      .map((id) => offered.find((t) => t.id === id))
      .filter(Boolean)
      .map((t) => ({ id: t.id, label: t.label, hint: t.hint })),
  ]
}
/** Why a main range cannot be had in this size or board, or null. Arte can while any collection can. */
export function tileCategoryMisfit(category, fit = {}) {
  if (category !== ARTE) return tileRangeMisfit(category, fit)
  const notes = arteFamiliesOffered().map((t) => tileRangeMisfit(t.id, fit))
  return notes.length && notes.every(Boolean) ? notes[0] : null
}
/** The main range as it is named on screen. */
export const tileCategoryLabel = (category) =>
  (category === ARTE ? 'Arte' : category == null ? null : tileTypeOf(category).label)


/** Is this spec's range one printed face rather than a veneer or a fabric? */
export const tileIsPattern = (p) => tileTypeOf(p?.ttype).range === 'pattern'

/**
 * The boards a type is actually made in.
 *
 * A type may narrow the range's list the same way it narrows the sizes, and
 * one that says nothing gets all of them — so adding a board or a range needs
 * no entry here. Read by the panel AND by reconcile, so a thickness the type
 * does not offer cannot survive by being set from somewhere else.
 */
export const thicknessesForType = (ttype) =>
  tileTypeOf(ttype)?.thicknesses ?? TILE_THICKNESSES

/**
 * The sizes a type is actually made in, of those the folders publish.
 *
 * A type may narrow the list — Temp is one square model — and one that says
 * nothing gets all of them, so adding a range needs no entry here.
 */
export function sizesForType(ttype) {
  const only = tileTypeOf(ttype)?.sizes
  const published = tileSizeKeys()
  // A PATTERN RANGE PUBLISHES ITS OWN SIZES, full stop.
  //
  // tileSizeKeys reads the WOOD manifest — the sizes that range has folders
  // for — and a printed family has no per-size folders at all: one square
  // artwork serves every panel it is pressed on. Intersecting would make a
  // printed range sizeless whenever the wood manifest is missing, and would
  // also silently drop Embossed's 600 x 1200, which the wood range does not
  // publish and has no say over.
  if (tileTypeOf(ttype)?.range === 'pattern') return only ?? []
  if (only && !published.length) return only
  return only ? published.filter((k) => only.includes(k)) : published
}

/**
 * The sizes and boards offered BEFORE a range is chosen.
 *
 * Size and thickness are asked ahead of the range now, so they cannot be read
 * off it: the list is every size and every board that SOME offered range is
 * made in. What a given range is not made in is said on the range instead —
 * see tileRangeMisfit — rather than the answer above it being taken away.
 */
export function tileSizesOffered() {
  const all = new Set(tileTypesOffered().flatMap((t) => sizesForType(t.id)))
  const keys = Object.keys(TILE_SIZES).filter((k) => all.has(k))
  return keys.length ? keys : tileSizeKeys()
}

export function tileThicknessesOffered() {
  const all = new Set([...TILE_THICKNESSES, ...tileTypesOffered().flatMap((t) => t.thicknesses ?? [])])
  return [...all].sort((a, b) => a - b)
}

/**
 * Why a range cannot take the size and board already chosen — "600 × 600
 * only" — or null when it can. The range picker greys a misfit out with this
 * beside it, and reconcile drops a range that no longer fits, because the
 * range is the LAST question: the answers above it win.
 */
export function tileRangeMisfit(ttype, { size = null, thickness = null } = {}) {
  if (!ttype) return null
  const sizes = sizesForType(ttype)
  if (size && sizes.length && !sizes.includes(size)) {
    return `${sizes.map((k) => TILE_SIZES[k]?.label ?? k).join(' or ')} only`
  }
  const boards = thicknessesForType(ttype)
  if (thickness != null && !boards.includes(thickness)) {
    return `${boards.join(' or ')} mm only`
  }
  return null
}

/**
 * What the supplied model IS: four tiles by three, rails and all.
 *
 * Kept as a number rather than assumed, because it is read in two places that
 * must agree — the footprint the block takes on the grid, and the check that
 * the file still contains what it did when this was written.
 */
export const TILE_BLOCK = TILE_TYPES[DEFAULT_TILE_TYPE]

/**
 * What one tile is actually wearing: the block's finish, with its own edits on
 * top.
 *
 * An override holds only what DIFFERS, so a tile given its own colour keeps the
 * block's perforation and follows it when the block's changes. That is the same
 * bargain finFinish makes for a fin, and it is what makes "reset this tile" a
 * matter of deleting a key rather than restating the block.
 */
export function tileFinishOf(params, index) {
  const ov = params?.tileOverrides?.[index] ?? {}
  // A block laid in a whole SET wears a different quarter on each tile. The
  // code is built rather than looked up — <set>_<quarter> is what a set IS —
  // so this stays a pure function the schedule and the renderer can both call.
  const quarter = params?.patternSet
    ? `${params.patternSet}_${setQuarter(index, params.cols ?? TILE_FIELD.default, params.rows ?? TILE_FIELD.default)}`
    : null
  return {
    wood: ov.wood ?? params?.wood ?? null,
    perforation: ov.perforation ?? params?.perforation ?? null,
    textile: ov.textile ?? params?.textile ?? null,
    // A tile's own pick still wins over the set, the same as over the block.
    pattern: ov.pattern ?? quarter ?? params?.pattern ?? null,
    edited: Object.keys(ov).length > 0,
  }
}

/**
 * What a tile is faced with, as it is ordered — or null before it is chosen.
 *
 * Whichever kind this range has: a printed or photographed face by its code
 * (CT2-NC-03, Alpine Frost), a fabric by its key, a veneer by its panel code
 * and perforation together.
 */
export const tileFacing = (f) =>
  f.pattern ?? f.textile ?? ([f.wood, f.perforation].filter(Boolean).join(' + ') || null)

/** How many tiles carry an edit of their own. */
export const tileEditCount = (params) => Object.keys(params?.tileOverrides ?? {}).length

/**
 * How a block lays its file out: how many copies each way, and how far apart.
 *
 * ONE place, read by the code that DRAWS the block (useTileBlock) and the code
 * that OUTLINES and picks it (tileFieldSize), so the two cannot disagree. They
 * did: the outline and the pick box were one FILE's size whatever the field
 * was, so a 3 x 2 block was outlined round its middle tile and could only be
 * clicked there.
 *
 * A file holding one tile is repeated into a cols x rows field at the module;
 * a file that is already a block is drawn as it came.
 */
export function tileFieldLayout(model, cols = 1, rows = 1) {
  const single = (model?.count ?? 1) === 1
  return {
    single,
    nx: single ? Math.max(1, cols | 0) : 1,
    nz: single ? Math.max(1, rows | 0) : 1,
    // The MODULE, in metres — rail centre to rail centre.
    mx: (model?.moduleMm?.x ?? model?.tileMm?.x ?? 600) / 1000,
    mz: (model?.moduleMm?.z ?? model?.tileMm?.z ?? 600) / 1000,
  }
}

/**
 * The drawn block's size in metres: the first copy to the last, plus one file.
 * The copies are a module apart and centred on the block, so the field is
 * (n − 1) modules plus one tile wide each way — the file's own size, rails
 * included, at each end.
 */
export function tileFieldSize(model, cols = 1, rows = 1) {
  if (!model?.size) return null
  const { nx, nz, mx, mz } = tileFieldLayout(model, cols, rows)
  return { x: (nx - 1) * mx + model.size.x, y: model.size.y, z: (nz - 1) * mz + model.size.z }
}

/** The block's size in metres, from the tile size the manifest measured. */
export function tileBlockExtent(p) {
  // Falls back to the type's own block, and to the default type's, so a spec
  // that has not been reconciled yet still measures as something real rather
  // than as one range's numbers wearing another range's name.
  const spec = tileTypeOf(p?.ttype)
  // The MODULE when the model has one, because that is the distance at which
  // two blocks tile: laid at the module they share the rail on the seam, which
  // is what a real grid does. Falls back to the tile for the Univic Strip file,
  // whose frame is one mesh and so has no measurable rail spacing.
  const t = p?.moduleMm ?? p?.tileMm ?? spec.tileMm
  return {
    length: (t.x * (p?.cols ?? spec.cols)) / 1000,
    width: (t.z * (p?.rows ?? spec.rows)) / 1000,
  }
}

/** Cell footprint of a tile block at a given grid pitch. */
export function tileCells(p, pitch) {
  const e = tileBlockExtent(p)
  return {
    ci: Math.max(1, Math.ceil(e.length / pitch - 1e-6)),
    cj: Math.max(1, Math.ceil(e.width / pitch - 1e-6)),
  }
}

/**
 * A tile block opens with nothing decided but the type — the same bargain the
 * baffle brush makes. Placing a tile means placing the one that was specified.
 */
export function emptyTileParams() {
  return {
    // The RANGE, asked last — after the grid, the size and the board — with its
    // own face (veneer, artwork, fabric) asked directly below it.
    ttype: null,
    // Asked BEFORE the finishes, because it decides which folder they are read
    // from. It never invalidates one already chosen — the two sizes publish the
    // same codes — but a colour picked from a list the size did not choose would
    // be a colour nobody was actually offered.
    size: null,
    // Which grid the tile sits in — Tegular 15 or 24 mm, or Silhouette — the
    // face the room sees. Asked because it is a different MODEL, not a
    // different finish.
    grid: null,
    // What colour that grid is drawn in: a key of GRID_COLOURS. Visualisation
    // only — the grid is not supplied and never reaches the schedule.
    gridColour: null,
    // The board, in millimetres. Specification only — see TILE_THICKNESSES.
    thickness: null,
    wood: null,
    perforation: null,
    // The fabric a Designer Textile tile wears — a panel key like FB1_Blue_2,
    // the same code a baffle fin uses. Its own field rather than a second
    // meaning for `wood`: a veneer code and a fabric key are different things
    // read from different maps, and one name for both is how a field ends up
    // validated against the wrong list.
    textile: null,
    // A whole SET — 'CT5-NC-01' — laid 2 x 2 and repeated across the block, or
    // null for one panel on every tile. See setQuarter. `pattern` still names a
    // panel when this is set (the set's A), so everything that asks "is there
    // artwork" goes on getting a real code.
    patternSet: null,
    // The order's total of its size on the ceiling — the brush's only, see
    // tileQuantity. A placed block has none. ASKED, not given: "when i select
    // a size, the quantity and tiles xy fields are coming pre filled, we dont
    // want that" — it opened at 16. See tileBrushRequired.
    quantity: null,
    // The main range — Arte, Wood Classics, Wood Perforations or Nest — see
    // TILE_CATEGORIES. Derived from the range once there is one.
    category: null,
    // How far the block hangs below the slab. Not one of the four decisions a
    // tile spec is made of — it has a sensible default and is not asked for
    // before Place lights up, the same bargain the baffle drop makes.
    drop: TILE_DROP.default,
    // Per-tile edits, keyed by tile index — the tile counterpart of a baffle
    // set's finOverrides. An entry holds only what DIFFERS from the block, so a
    // tile given its own colour still follows the block's perforation.
    tileOverrides: {},
    // Filled in by reconcileTile from whichever type is chosen; a blank brush
    // has no type yet, so it has no block either.
    cols: null,
    rows: null,
    tileMm: null,
    moduleMm: null,
    // Which way the block lies is not one of the three decisions a tile spec
    // is made of, so it opens at 0 rather than being asked for. Rotating a
    // placed block is still a thing you can do to it.
    rot: 0,
  }
}

// THE CLIENT'S ORDER: "size, quantity, type, color, and everything after that.
// ceiling zone will remain as it is" — the tile's size, then how many (the
// X x Y count), then the grid's type and colour, then the board and the range,
// and under the range whatever that range's face is made of. The ceiling zone
// stays above it all. Neither the zone nor the count is in here, because
// neither is ever unanswered (the zone is the room's and the count opens at
// 1 x 1); the panel puts the count after the size and has it wait for it.
const TILE_REQUIRED = [
  ['size', 'Tile size'],
  ['grid', 'Grid type'],
  ['gridColour', 'Grid colour'],
  // named "Tile thickness" and "VMT Print Series" on screen now: "thickness
  // field name needs to be changed to tile thickness" and "the input field
  // range name's will be changed to vmt print series"
  ['thickness', 'Tile thickness'],
  // the main range, then — for Arte alone — which of its collections
  ['category', 'VMT Print Series'],
  ['ttype', 'Arte collection'],
  ['textile', 'Fabric'],
  ['pattern', 'Pattern'],
  ['wood', 'Base colour'],
  ['perforation', 'Perforation'],
]

/**
 * What a tile must answer, in panel order, for THIS spec. See lib/gate.js —
 * the panel's unlocking and the "still to choose" line read the same list.
 */
export function tileRequired(p) {
  // Grid is asked only of a range that HAS a choice of grids. Univic Strip is
  // one file with its frame already in it, so asking would be asking a question
  // with no answers — and requiring it unconditionally made that range
  // unplaceable, which is how this was found.
  const spec = tileTypeOf(p?.ttype)
  const asksGrid = !spec.model
  // And a range asks for the facing IT is made of. Designer Textile is a fabric
  // and carries no perforation — the PF codes are Wood Classic's — so asking
  // for either would be the Univic Strip fault again in a different range.
  const fabric = spec.range === 'designerTextile'
  const printed = spec.range === 'pattern'
  // Nothing below the range is asked until there IS one: the face is the
  // range's own, and listing Wood Classic's base colour as "still to choose"
  // before anybody has picked Wood Classic would be guessing.
  const face = new Set(['textile', 'pattern', 'wood', 'perforation'])
  // The range is answered by its main range; only Arte asks a second time,
  // for its collection. (A spec not yet reconciled has no `category`: its
  // range answers for it.)
  const category = p?.category ?? tileCategoryOf(p?.ttype)
  return TILE_REQUIRED
    .filter(([k]) => (k === 'ttype' ? category === ARTE : true))
    .filter(([k]) => !face.has(k) || p?.ttype != null)
    .filter(([k]) => (k !== 'grid' && k !== 'gridColour') || asksGrid)
    .filter(([k]) => (k === 'textile' ? fabric : true))
    // A printed range asks for its ARTWORK and nothing else: the face is one
    // image, so there is no base colour under it and no perforation over it.
    .filter(([k]) => (k === 'pattern' ? printed : true))
    .filter(([k]) => (k === 'wood' || k === 'perforation' ? !(fabric || printed) : true))
    // And only the perforated veneer range asks for a perforation: Wood
    // Classic is the veneer alone.
    .filter(([k]) => (k === 'perforation' ? !!spec.perforated : true))
}

/**
 * The brush's chain: tileRequired with the QUANTITY and the X x Y after the
 * size — asked, not given ("when i select a size, the quantity and tiles xy
 * fields are coming pre filled, we dont want that"). A placed block has
 * neither question: its X x Y always has a value and it has no quantity. A
 * range whose file is a block of its own is not asked its X x Y.
 */
export function tileBrushRequired(p) {
  const chain = tileRequired(p)
  const at = chain.findIndex(([k]) => k === 'size') + 1
  return [
    ...chain.slice(0, at),
    ['quantity', 'Quantity'],
    ...(tileIsField(p) ? [['cols', TILE_COUNT_LABEL]] : []),
    ...chain.slice(at),
  ]
}

/** Does this spec's range lay a perforation over its veneer? */
export const tileIsPerforated = (p) => !!tileTypeOf(p?.ttype).perforated

/**
 * Schema 4 split Wood Classic in two. A document written before it holds
 * every perforated tile as `wood-classic`, and reading that as the new,
 * unperforated Wood Classic would silently take the perforation off every
 * ceiling anybody saved. So an older document's Wood Classic tile that carries
 * a perforation anywhere — on the block or on one tile — opens as Perforation.
 * Run on the RAW params, before reconcile, which would otherwise drop it.
 */
export const PERFORATION_SPLIT_VERSION = 4
/**
 * Schema 5 made the grid's colour a question. Every block saved before it was
 * drawn in a black grid, so that is what it opens in — not unanswered, which
 * would turn every saved ceiling into a half-specified one.
 */
export const GRID_COLOUR_VERSION = 5
export function migrateTileParams(params, version) {
  const v = Number(version) || 1
  let out = params
  if (v < PERFORATION_SPLIT_VERSION && out?.ttype === 'wood-classic') {
    const perforated = out.perforation != null
      || Object.values(out.tileOverrides ?? {}).some((ov) => ov?.perforation != null)
    if (perforated) out = { ...out, ttype: 'perforated' }
  }
  if (v < GRID_COLOUR_VERSION && out && out.gridColour == null) {
    out = { ...out, gridColour: DEFAULT_GRID_COLOUR }
  }
  return out
}

/**
 * What is still to answer. With `count`, a block whose X x Y is not a count a
 * block of its size may be, with `onCeiling` of that size up (tileCountOk), is
 * outstanding too, named
 * as its field and asked second, after the size, where the field is: Place
 * stays faded and a click places nothing. A fill lays its own blocks, so it
 * asks without it.
 */
export function tileMissingFields(p, { count = true, onCeiling = 0, quantity = null, brush = false } = {}) {
  // a spec not yet reconciled has no `category`: its range answers for it
  const q = p?.category == null && p?.ttype != null ? { ...p, category: tileCategoryOf(p.ttype) } : p
  // the brush is asked its quantity and X x Y too (tileBrushRequired)
  const missing = (brush ? tileBrushRequired(q) : tileRequired(q)).filter(([k]) => q?.[k] == null).map(([, label]) => label)
  // a brush with a quantity: no block past it (the brush only — productMissing)
  const past = quantity != null && tileIsField(p) && onCeiling + tileCountOf(p) > quantity
  if (count && !missing.includes(TILE_COUNT_LABEL) && (!tileCountOk(p, onCeiling) || past)) {
    // after the size and the quantity, where the field is
    const at = missing.filter((l) => l === 'Tile size' || l === 'Quantity').length
    missing.splice(at, 0, TILE_COUNT_LABEL)
  }
  return missing
}

/** The block's tile count: X x Y, as the field shows it. */
export const tileCountOf = (p) => (p?.cols ?? TILE_FIELD.default) * (p?.rows ?? TILE_FIELD.default)

/**
 * THE BLOCK FITTED TO WHAT IS LEFT OF THE QUANTITY — { cols, rows }, or null
 * when it fits already, the range's file is a block of its own, or nothing
 * fits (the quantity is up).
 *
 * Asked, with a picture of the sidebar all answered and no Place: "why no
 * place button here". The quantity had been stepped down to 8 under the
 * opening 4 x 4 block, 16 tiles, and a block past the quantity is not
 * placeable (tileMissingFields) — so Place hid, and the reason sat in the
 * folded X x Y step. The same after a block goes down and leaves less than
 * the block to place. So the brush's block is fitted instead (the store, as
 * the quantity or the size changes and after each block): the most tiles the
 * rule allows and what is left takes, keeping X, then Y, as near as it can —
 * a 4 x 4 under a quantity of 8 is a 4 x 2.
 *
 * And a block the SIZE no longer allows: "i choose 600x1200 size and chose 20
 * as quantity ... and then i changed the size to 600x600 but the 20 in tile x
 * 4 remained and then ofc the place option vanished, can u have it change in
 * x y thing too". 20 of 600 x 1200 (in fours) as 5 x 4; 600 x 600 goes in
 * eights, so the quantity went up to 24 and the 5 x 4 stayed, fitting the
 * quantity but not the rule. It is fitted the same way: 6 x 4.
 */
export function tileBlockFit(p, onCeiling = 0, quantity = null) {
  if (quantity == null || !tileIsField(p)) return null
  const left = tilesLeft(quantity, onCeiling)
  const cols = p?.cols ?? TILE_FIELD.default
  const rows = p?.rows ?? TILE_FIELD.default
  const rule = tileCountRule(p)
  if (cols * rows <= left && tileCountAllowed(cols * rows, rule, onCeiling)) return null
  let best = null
  // no further than what is left takes: the limit is the Quantity's now, and
  // walking all of it each way would be millions of blocks
  for (let c = TILE_FIELD.min; c <= Math.min(TILE_FIELD.max, left); c++) {
    for (let r = TILE_FIELD.min; r <= Math.min(TILE_FIELD.max, Math.floor(left / c)); r++) {
      const n = c * r
      if (n > left || !tileCountAllowed(n, rule, onCeiling)) continue
      const better = !best || n > best.n
        || (n === best.n && (Math.abs(c - cols) < Math.abs(best.cols - cols)
          || (Math.abs(c - cols) === Math.abs(best.cols - cols) && Math.abs(r - rows) < Math.abs(best.rows - rows))))
      if (better) best = { cols: c, rows: r, n }
    }
  }
  return best && { cols: best.cols, rows: best.rows }
}

/**
 * Is how many tiles a block lays the user's to say? Yes for a file holding one
 * tile, repeated into a field; no for a file that is already a block. Measured
 * off the file once it is known, and off the range's own block until then.
 */
export function tileIsField(p) {
  const model = tileModelFor(p ?? {})
  if (model) return (model.tilesInFile ?? 1) === 1
  const spec = tileTypeOf(p?.ttype)
  return (spec.cols ?? 1) * (spec.rows ?? 1) === 1
}

/**
 * Is this block's count one it may be, with `onCeiling` of its size up
 * already? Always, for a range whose file is a block already.
 */
export function tileCountOk(p, onCeiling = 0) {
  if (!tileIsField(p)) return true
  return tileCountAllowed(tileCountOf(p), tileCountRule(p), onCeiling)
}

/**
 * Why this block's count is not one it may be, with `onCeiling` of its size
 * up already — "2 tiles — a block of 600 × 1200 is in multiples of 4 (4, 8, 12 …)" —
 * or null when it is. Infinity for a change to a placed block (the step only).
 */
export function tileCountWhy(p, onCeiling = 0) {
  if (tileCountOk(p, onCeiling)) return null
  const n = tileCountOf(p)
  return `${n} ${n === 1 ? 'tile' : 'tiles'} — ${tileCountRuleText(p, onCeiling, n)}`
}

/** Is this spec's range faced in fabric rather than veneer? */
export const tileIsFabric = (p) => tileTypeOf(p?.ttype).range === 'designerTextile'

export const tileReadyToPlace = (p) => tileMissingFields(p).length === 0

/**
 * The first face of a spec's range, for each face it still lacks — so a tile
 * moved to another range in the editor shows it at once rather than blank
 * (the store's setTileRange); the editor then changes it. Only the faces a
 * list holds: a fabric's is picked by colour, and stays to pick.
 */
export function tileFirstFace(p) {
  const need = new Set(tileRequired(p).filter(([k]) => p?.[k] == null).map(([k]) => k))
  const family = tileTypeOf(p?.ttype)?.family ?? null
  const first = {
    pattern: () => (family ? patternsFor(family)[0]?.code : null),
    wood: () => (p?.size ? woodsFor(p.size)[0]?.code : null),
    perforation: () => (p?.size ? perforationsFor(p.size)[0]?.code : null),
  }
  const patch = {}
  for (const [k, pick] of Object.entries(first)) {
    const v = need.has(k) ? pick() : null
    if (v != null) patch[k] = v
  }
  return patch
}

/** Normalise a tile spec — the tile counterpart of reconcile(). */
export function reconcileTile(p = {}) {
  const known = (list, v) => (list.some((x) => x.code === v) ? v : null)
  // A PATTERN FAMILY IS A TYPE TOO, and it is not in TILE_TYPES — the
  // families are read off disk. Checking the static table alone dropped
  // every printed range back to null, which reads as 'no range chosen' and
  // makes the spec unplaceable.
  const named = (TILE_TYPES[p.ttype] || patternType(p.ttype)) ? p.ttype : null
  // A size nothing is made in is dropped, the same as an unknown code. Checked
  // against every range, not the chosen one: the size is asked BEFORE the
  // range now, so it is the range that has to fit the size and not the other
  // way round.
  const offered = [...new Set([...tileSizesOffered(), ...(named ? sizesForType(named) : [])])]
  const size = TILE_SIZES[p.size] && (!TILE_FINISHES.ready || offered.includes(p.size))
    ? p.size
    : null
  const boards = [...new Set([...tileThicknessesOffered(), ...(named ? thicknessesForType(named) : [])])]
  const thickness = boards.includes(p.thickness) ? p.thickness : null
  // THE RANGE IS THE LAST QUESTION, so the answers above it win. A range not
  // made in the size or board already chosen — Floral at 600 x 1200 — is
  // dropped, and its artwork with it, rather than the size being
  // taken back. The picker greys those ranges out, so this is reached only by
  // changing the size or board after the range: the same bargain a cloud's
  // shape makes with its size.
  const misfit = !!tileRangeMisfit(named, { size, thickness })
  const ttype = misfit ? null : named
  const spec = tileTypeOf(ttype)
  // A grid width the models do not publish is dropped, the same as a size. The
  // Univic Strip range is one file and has no choice to make, so it takes the
  // width its own frame measures rather than being asked.
  const grids = TILE_MODELS.length ? tileGridsFor(size) : []
  const grid = spec.model
    ? null
    : (grids.length ? (grids.includes(p.grid) ? p.grid : null) : p.grid ?? null)
  const model = tileModelFor({ ttype, size, grid })
  // Whether this spec draws a FIELD of repeated tiles, or a file that is
  // already a block. Measured off the file, not assumed from the range — or,
  // until the file is known, the range's own (see tileIsField): a one-tile
  // range's count is the user's from the start, so a new block opens at the
  // 4 x 4 it should and not at the range's 1 x 1.
  const field = model ? (model.tilesInFile ?? 1) === 1 : (spec.cols ?? 1) * (spec.rows ?? 1) === 1
  // An override naming a code the chosen size does not publish is dropped, the
  // same as the block's own. Rebuilt as an object of only real entries, so
  // "how many tiles are edited" counts edits and never ghosts.
  const overrides = {}
  for (const [k, ov] of Object.entries(p.tileOverrides ?? {})) {
    const i = Number(k)
    if (!Number.isInteger(i) || i < 0) continue
    const live = !TILE_FINISHES.ready || !size
    const keep = {}
    if (ov?.wood != null && (live || woodOf(size, ov.wood))) keep.wood = ov.wood
    if (ov?.perforation != null && spec.perforated && (live || perforationOf(size, ov.perforation))) {
      keep.perforation = ov.perforation
    }
    // The fabric map is fetched from the CDN, so "not ready" and "not a real
    // key" are different states and only the second is a reason to drop one.
    if (ov?.textile != null && (!textileReady() || panelFor(ov.textile))) {
      keep.textile = ov.textile
    }
    // Checked against the CHOSEN FAMILY's folder, not against every family:
    // CT2-NC-01 is not a code the Floral range has, and a tile wearing one
    // range's artwork inside another range's block is a spec nobody can order.
    const ovPattern = currentPattern(spec.family, ov?.pattern)
    if (ovPattern != null && (!PATTERNS.ready || patternOf(spec.family, ovPattern))) {
      keep.pattern = ovPattern
    }
    if (Object.keys(keep).length) overrides[i] = keep
  }

  // A RANGE WITH NO ARTWORK CARRIES NONE. Every static range — Wood Classic,
  // Designer Textile, Temp — is veneer or fabric, and a pattern brought over
  // from a printed one used to stay: the block drew in veneer while the
  // schedule, which reads the artwork first, ordered Floral panels for it. Only
  // a range KNOWN to be unprinted drops it, so a printed one whose listing has
  // not loaded yet keeps its artwork rather than losing it. A range dropped
  // for not fitting the size takes its artwork with it, for the same reason.
  const unprinted = !!TILE_TYPES[ttype] || misfit

  // A set the chosen family does not have is dropped, like a code — and one it
  // does have holds `pattern` on its own first panel, so the two can never
  // name different designs.
  const patternSet = unprinted
    ? null
    : PATTERNS.ready && spec.family
      ? (patternSetOf(spec.family, p.patternSet) ? p.patternSet : null)
      : p.patternSet ?? null

  // THE MAIN RANGE, off the range whenever there is one. With none, Arte is
  // kept while its collection is still to choose — chosen in the Range field,
  // or left by a collection the size or board just dropped — and nothing
  // else is: the other three are ranges, so choosing one chooses its range.
  // But only while one of its collections can be had in this size and board:
  // at 600 x 1200 none can ("remove arte series in ceiling tiles from
  // 600x1200 size"), and keeping Arte would ask for a collection every one of
  // which is greyed out. Then the print series is asked again.
  const arteKept = (p.category === ARTE || tileCategoryOf(named) === ARTE) && !tileCategoryMisfit(ARTE, { size, thickness })
  const category = ttype != null ? tileCategoryOf(ttype) : arteKept ? ARTE : null

  return {
    ...p,
    ttype,
    category,
    size,
    tileOverrides: overrides,
    // A code that is no longer in the folder is dropped rather than kept as a
    // name nothing can be loaded from — the finish map is read off disk, so a
    // saved layout can outlive the file it named. Checked against the CHOSEN
    // size's folder: the two publish the same codes today, and this is what
    // notices on the day one of them does not.
    // The same bargain as wood and fabric: a code the folder no longer holds
    // is dropped rather than kept as a name nothing loads from. `family` comes
    // off the TYPE, so switching range drops the artwork with it — CT5's codes
    // mean nothing in CT3.
    patternSet,
    pattern: unprinted
      ? null
      : patternSet
      ? `${patternSet}_1`
      : PATTERNS.ready && spec.family
        ? known(patternsFor(spec.family), currentPattern(spec.family, p.pattern))
        : p.pattern ?? null,
    wood: TILE_FINISHES.ready && size ? known(woodsFor(size), p.wood) : p.wood ?? null,
    // Wood Classic is the veneer alone: a perforation brought from the
    // Perforation range — or from a file — is dropped, not hidden.
    perforation: !spec.perforated
      ? null
      : TILE_FINISHES.ready && size
        ? known(perforationsFor(size), p.perforation)
        : p.perforation ?? null,
    // Checked against the panel map rather than a size's folder: a fabric is
    // one 1200 x 2800 sheet and a tile takes a crop of it, so the same key is
    // valid at every tile size. Kept as written while the map is still coming,
    // for the same reason the veneer is.
    textile: textileReady() ? (panelFor(p.textile) ? p.textile : null) : p.textile ?? null,
    // A board nothing is made in is dropped. One the RANGE is not made in drops
    // the range instead — see `misfit` above — because the board is asked first.
    thickness,
    // The block comes FROM the type: the two ranges are 3 x 6 and 4 x 3 on
    // different tiles, so carrying one range's block onto the other would put a
    // Wood Classic ceiling on a Univic Strip footprint.
    grid,
    // A colour that is not one of the grid's is dropped, and a range with its
    // frame built in has no grid to colour.
    // A Silhouette has one colour, white, so it is set rather than asked.
    gridColour: spec.model ? null
      : grid === 'silhouette' ? 'white'
        : gridColoursFor(grid).includes(p.gridColour) ? p.gridColour : null,
    // Measured off the resolved MODEL when there is one, so a block carries the
    // numbers of the file it will actually draw. Falls back to the range's own
    // while the manifest is still loading.
    //
    // A file holding ONE tile is repeated into a field and the count is the
    // user's; a file that already holds a block keeps its own, because
    // repeating it would be repeating a ceiling.
    cols: field ? clampField(p.cols) : model?.cols ?? spec.cols,
    rows: field ? clampField(p.rows) : model?.rows ?? spec.rows,
    tileMm: { ...(model?.tileMm ?? spec.tileMm) },
    moduleMm: model?.moduleMm ? { ...model.moduleMm } : null,
    // Clamped rather than rejected: a file from before this existed has no drop
    // at all and should open at the default, not at zero.
    drop: Math.min(TILE_DROP.max, Math.max(TILE_DROP.min,
      Number.isFinite(p.drop) ? p.drop : TILE_DROP.default)),
    rot: p.rot ?? 0,
    // the brush's quantity, a whole number; none on a placed block. Held to
    // the count rule against the ceiling as it is (tileBatch, and the store
    // as it is set), not here: a spec does not know the ceiling, and holding
    // it against an empty one would make a 4 meant for 4 up an 8.
    quantity: p.quantity == null ? null
      : Math.min(TILE_QUANTITY_MAX, Math.max(1, Math.round(Number(p.quantity)) || 1)),
  }
}

// ---------------------------------------------------------------------------
// the model
// ---------------------------------------------------------------------------


// Per TYPE, because each range is its own file now and both can be on the
// ceiling at once. Keyed by type rather than by filename so a caller never has
// to know which file a range lives in.
const models = new Map()    // model id -> loaded model
const promises = new Map()  // model id -> in-flight promise
const modelListeners = new Set()

export function subscribeTileModel(fn) {
  modelListeners.add(fn)
  return () => modelListeners.delete(fn)
}

/**
 * The id a spec resolves to.
 *
 * Keyed on the MODEL, not on the range: Wood Classic is four files now, one per
 * size and grid width, and keying on the range would hand a 600 x 600 block to
 * a spec that asked for 1200 x 600 and cache it there.
 */
export const tileModelId = (p) => tileModelFor(p)?.id ?? null

export const tileModel = (p) => models.get(typeof p === 'string' ? p : tileModelId(p)) ?? null

/**
 * A planar UV set for a flat tile, generated from its own bounding box.
 *
 * The Wood Classic export ships no texture coordinates at all, and without them
 * a mapped material samples one texel and the tile renders in a single flat
 * colour — the same fault the tapered baffle had. A flat rectangle has exactly
 * one sensible mapping, so there is nothing to guess: u runs along x and v along
 * z, matching what the Univic Strip file already does (measured: planar,
 * R2 = 1.0000, u on x and v on z). The file on disk is untouched.
 *
 * Returns false when the geometry already carries UVs, so a file that was
 * exported properly is left exactly as it came.
 */
export function planarTileUV(geometry, force = false) {
  if (geometry.attributes.uv && !force) return false
  geometry.computeBoundingBox()
  const b = geometry.boundingBox
  const sx = Math.max(1e-9, b.max.x - b.min.x)
  const sz = Math.max(1e-9, b.max.z - b.min.z)
  const p = geometry.attributes.position
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - b.min.x) / sx
    uv[i * 2 + 1] = (p.getZ(i) - b.min.z) / sz
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return true
}

/**
 * Load the tile block, keeping only what the room should see.
 *
 * The file is a room's worth of ceiling. Three quarters of it is dropped here
 * and the reasons differ:
 *
 *   context — one mesh, 225,920 triangles, carrying the whole surrounding
 *             ceiling. The app draws its own room; this one would sit in the
 *             same place and fight it for depth. Dropped.
 *   bodies  — the 35 mm backs behind each tile face. Kept: they are what the
 *             tile's edge reads as where the rail does not cover it.
 *   grid    — the rails. Kept, as asked.
 *
 * Normalised the way loadWhole normalises a baffle — centred in X/Z, top face
 * at y = 0, metres — so a tile block hangs off the ceiling plane on the same
 * terms as everything else and the placement maths does not need a special case.
 *
 * The faces are drawn DOUBLE-SIDED, and have to be. Measured on the delivered
 * file: of a tile panel's 180 triangles, 0 m² faces down and 1.35 m² faces up —
 * every surface in it points at the slab. A material is front-side only unless
 * told otherwise, so the whole block was culled away when seen from underneath
 * and drew only from above, which is the one angle a ceiling is never looked at
 * from. Flipping the winding instead would only move the problem to the other
 * side, and the block IS orbited from above in the plan views.
 */
// ---------------------------------------------------------------------------
// the suspension rod
// ---------------------------------------------------------------------------

/**
 * The suspension rod a tile block hangs from, supplied as its own file —
 * `new/Suspension Rod.fbx`, "which will act as suspension rod for the grid",
 * replacing Grid Support.fbx (still on disk).
 *
 * MEASURED, not assumed: 828 mm long on an 11.8 x 12.8 mm section, modelled
 * STANDING — rising from the grid at y = 3158 mm to the slab at 3986 — and off
 * to one side at (-5802, 647) mm, like every other supplied file. So it is
 * re-cut on load, never in the file, onto the one contract a tile block keeps:
 * X/Z centred, BASE AT y = 0, rising +Y, in metres. That is what lets TileSet
 * scale it by drop / rodHeight without knowing anything about it. The loader
 * measures which way a rod lies; this one already stands, so nothing turns.
 */
export const GRID_SUPPORT_FILE = 'ceiling_tiles/new/Suspension Rod.fbx'

/**
 * Which end of the rod meets the slab.
 *
 * The socket end goes DOWN, to the grid, and the flat plate goes up against the
 * soffit — a plate that wide and that thin is a fixing plate, and a socket is
 * something another part plugs into. Named rather than buried in a sign so it
 * is one word to turn over if the product says otherwise.
 */
export const GRID_SUPPORT_PLATE_UP = true

let supportPromise = null
let support = null

/** The loaded rod, or null until it lands. One object, shared by every block. */
export const gridSupport = () => support

export function loadGridSupport() {
  if (supportPromise) return supportPromise
  supportPromise = (async () => {
    const res = await fetch(modelUrl(GRID_SUPPORT_FILE))
    if (!res.ok) throw new Error(`${res.status} loading the grid support`)
    const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
    const root = new FBXLoader().parse(await res.arrayBuffer(), '')
    root.updateMatrixWorld(true)

    // One geometry, baked out of whatever transforms the file wrapped it in.
    const parts = []
    root.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) parts.push(o) })
    if (!parts.length) throw new Error('the grid support has no mesh in it')
    const geo = parts[0].geometry.clone()
    geo.applyMatrix4(parts[0].matrixWorld)

    // Stand it up by MEASURING which way it lies rather than assuming: the
    // long axis becomes +Y, and the socket end becomes the bottom.
    geo.computeBoundingBox()
    const s = geo.boundingBox.getSize(new THREE.Vector3())
    const long = s.y >= s.x && s.y >= s.z ? 'y' : (s.z >= s.x ? 'z' : 'x')
    if (long === 'z') geo.rotateX(GRID_SUPPORT_PLATE_UP ? -Math.PI / 2 : Math.PI / 2)
    else if (long === 'x') geo.rotateZ(GRID_SUPPORT_PLATE_UP ? Math.PI / 2 : -Math.PI / 2)

    // X/Z centred, base at y = 0, metres — the contract the block keeps.
    geo.computeBoundingBox()
    const b = geo.boundingBox
    const c = b.getCenter(new THREE.Vector3())
    geo.translate(-c.x, -b.min.y, -c.z)
    geo.scale(0.001, 0.001, 0.001)
    geo.computeBoundingBox()
    geo.computeVertexNormals()

    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      name: 'GridSupport',
      color: new THREE.Color(CLOUD_HARDWARE_FINISH.hex),
      roughness: CLOUD_HARDWARE_FINISH.roughness,
      metalness: CLOUD_HARDWARE_FINISH.metalness,
    }))
    mesh.name = 'GridSupport'
    mesh.raycast = () => {}

    const size = geo.boundingBox.getSize(new THREE.Vector3())
    support = { mesh, height: size.y, sectionMm: { x: size.x * 1000, z: size.z * 1000 } }
    modelListeners.forEach((l) => l())
    return support
  })()
  supportPromise.catch((e) => {
    console.warn('[tiles] grid support:', e.message)
    supportPromise = null
  })
  return supportPromise
}

export function loadTileModel(p = { ttype: DEFAULT_TILE_TYPE }) {
  const entry = tileModelFor(typeof p === 'string' ? { ttype: p } : p)
  if (!entry) return Promise.resolve(null)
  const key = entry.id
  if (promises.has(key)) return promises.get(key)
  const promise = (async () => {
    const file = entry.file
    const res = await fetch(modelUrl(file))
    if (!res.ok) throw new Error(`${res.status} loading the ${key} tile model`)
    const buf = await res.arrayBuffer()
    // Both readers, because a tile model can now be either: the supplied ranges
    // are FBX and the generated one is glTF.
    let root
    if (/\.fbx$/i.test(file)) {
      const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
      root = new FBXLoader().parse(buf, '')
    } else {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
      root = (await new Promise((ok, no) => new GLTFLoader().parse(buf, '', ok, no))).scene
    }
    // A quarter turn BEFORE anything is measured, so every number below — the
    // tile, the module, the tile ordering — comes out in the orientation the
    // block will actually be drawn in. See needsQuarterTurn for why.
    if (entry.quarterTurn) root.rotation.y = Math.PI / 2
    root.updateMatrixWorld(true)

    const sorted = classifyTileMeshes(root)
    const tileMm = tileSize(sorted.faces)
    const moduleUnits = tileModule(sorted.grid)
    const flangeUnits = railFlange(sorted.grid)

    // READING ORDER, so "tile 3" is the same tile every session. The file lists
    // them as Object084 upward in no useful arrangement, and an index taken from
    // that order would move the moment anyone re-exported. Sorted by row then
    // column, with a tolerance of half a tile so a row that is a few millimetres
    // out of line — and this one is, its centres step 1259/1308 mm — still reads
    // as one row.
    const rowTol = (tileMm?.z ?? 1289) * 0.5
    const centreOf = (m) => new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3())
    const ordered = [...sorted.faces].sort((a, b) => {
      const ca = centreOf(a)
      const cb = centreOf(b)
      return Math.abs(ca.z - cb.z) > rowTol ? ca.z - cb.z : ca.x - cb.x
    })
    const group = new THREE.Group()
    group.name = 'CeilingTiles'
    const faces = []

    // The face material is OURS — one shared instance, so setting the finish
    // once repaints every tile. The rails and bodies keep the file's own.
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.72, metalness: 0, side: THREE.DoubleSide,
    })

    const gridTop = gridPlaneTop(sorted.grid)

    const keep = [
      ...ordered.map((m) => [m, true]),
      ...sorted.bodies.map((m) => [m, false]),
      ...sorted.grid.map((m) => [m, false, true]),
    ]
    // The rods live in the same mesh as the frame and are separated out here.
    // They are drawn on their own group and SCALED to the drop, because the file
    // hangs them 2,928 mm — the height the ceiling happened to be modelled at,
    // not the height the user asked for.
    const rods = new THREE.Group()
    rods.name = 'CeilingTileRods'
    let split = 0
    let uvRemapped = 0
    // What the panels turned out to be, reported rather than assumed.
    let inverted = 0
    let planes = 0
    let faceTris = 0
    let backTris = 0
    let panelKind = false

    for (const [o, isFace, isGrid = false] of keep) {
      // splitAtHeight copies the ORIGINAL attribute values, so both halves are
      // still in the node's own space and get baked exactly like a whole one.
      const cut = isFace ? { below: null, above: null }
        : splitAtHeight(o.geometry, gridTop, o.matrixWorld)
      if (cut.above) {
        split++
        const rg = cut.above
        rg.applyMatrix4(o.matrixWorld)
        if (o.matrixWorld.determinant() < 0) flipWinding(rg)
        const rod = new THREE.Mesh(rg, o.material)
        rod.name = `${o.name}:rods`
        rod.raycast = () => {}
        rods.add(rod)
      }
      const g = cut.below ?? o.geometry.clone()
      g.applyMatrix4(o.matrixWorld)
      if (o.matrixWorld.determinant() < 0) flipWinding(g)
      const mesh = new THREE.Mesh(g, isFace ? faceMat : o.material)
      mesh.name = o.name
      mesh.raycast = () => {}
      // Marked, because what gets rendered is a CLONE of this group — an
      // Object3D has one parent, so two placed blocks cannot share it — and a
      // clone has to be able to find its own faces to give them their own
      // material. Names would not do it: the faces are Object084 upward and the
      // rails are Object063 upward, from the same numbering.
      // A file with no UVs at all gets a planar set here; without them a mapped
      // material samples one texel and every tile renders in a single flat
      // colour. The Wood Classic export ships none.
      // The face gets a planar mapping ALWAYS, replacing whatever the file
      // shipped. A tile finish is a photograph OF THAT PANEL, so laying it on
      // the panel is planar by definition — and the supplied Grid_* files carry
      // a BOX UNWRAP, under which the room-facing face samples u 0..0.251,
      // v 0.511..1. That is a quarter-by-half corner of the panel photo
      // stretched over the whole tile, which is what put the perforation
      // off-centre. Nothing is lost by overwriting: the only other group is the
      // board, and it carries no map.
      if (isFace && planarTileUV(g, true)) uvRemapped++
      if (isFace) {
        // A panel with NO down-facing area is wound inside out — Univic Strip's
        // is 1.35 m2 up and nothing down. Flipped rather than rescued with a
        // DoubleSide material, which is what used to hide it: a double-sided
        // finish is also what painted the veneer over the top of every box.
        const facing = panelFacing(g)
        if (facing.down < facing.up * 0.01) { flipWinding(g); inverted++ }
        const cut = splitPanelFaces(g)
        faceTris += cut.faceTris
        backTris += cut.backTris
        if (cut.noTop) planes++
        // Which KIND of back this panel needs. A board has a genuine top and
        // four edges, and they face outward; a plane has neither, so its board
        // is the reverse of the face itself. Recorded per mesh rather than per
        // model, so a file holding both is still drawn correctly.
        panelKind = cut.noTop
      }
      mesh.userData.tileFace = isFace
      // The grid's own pieces, so a block can draw them in the colour asked
      // for — see GRID_COLOURS. The rods split off above keep the file's.
      mesh.userData.tileGrid = isGrid
      if (isFace) mesh.userData.tilePlane = panelKind
      // The index a per-tile override is keyed by. Put on the face itself, so a
      // click in the focus editor names a tile without anything having to work
      // out which one it hit from its position.
      if (isFace) mesh.userData.tileIndex = faces.length
      group.add(mesh)
      if (isFace) faces.push(mesh)
    }
    if (!group.children.length) throw new Error('the tile model has no tiles in it')

    // Centre X/Z, top at y = 0, into metres. The BLOCK sets the transform and
    // the rods take the same one, so the two stay registered with each other —
    // measuring the rods into it would put the block's top 2.9 m up again.
    const box = new THREE.Box3().setFromObject(group)
    const c = box.getCenter(new THREE.Vector3())
    const place = (m) => {
      m.geometry.translate(-c.x, -box.max.y, -c.z)
      m.geometry.scale(0.001, 0.001, 0.001)
      m.geometry.computeBoundingBox()
    }
    group.children.forEach(place)
    rods.children.forEach(place)
    const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())

    // Which edge of the tile each rail sits on.
    //
    // A field repeats this model at the module, so the rail on every seam gets
    // drawn TWICE — once by each neighbour, in exactly the same place. That is
    // double the cost and a z-fight along every joint. Tagged here so the field
    // can draw each grid line once: a copy keeps its far rails always and its
    // near ones only on the field's own edge.
    for (const m of group.children) {
      if (m.userData.tileFace) continue
      const b = new THREE.Box3().setFromObject(m)
      const c = b.getCenter(new THREE.Vector3())
      const s2 = b.getSize(new THREE.Vector3())
      if (s2.z > s2.x * 1.5) m.userData.railSide = c.x < 0 ? 'x-' : 'x+'
      else if (s2.x > s2.z * 1.5) m.userData.railSide = c.z < 0 ? 'z-' : 'z+'
      else m.userData.railSide = 'other'
    }

    // THE REVEAL, BLACK — see revealStrips. The strip in each rail's slot
    // drawn black, and NOT tagged as grid, so the grid's colour (useTileBlock)
    // leaves it black on a white grid too. Its railSide stays, so a field
    // drops it with its rail.
    const strips = revealStrips(group.children.filter((m) => m.userData.tileGrid))
    for (const m of strips) {
      m.material = REVEAL_MAT
      m.userData.tileGrid = false
      m.userData.tileGridReveal = true
    }
    const reveals = strips.length
    const trim = reveals ? revealTrim(strips) : null

    // How tall the rods are as modelled, so the renderer can scale them to the
    // drop the user asked for. Measured from the top of the block — which is
    // y = 0 after the transform above — to the highest point they reach.
    const rodBox = new THREE.Box3().setFromObject(rods)
    const rodHeight = rods.children.length && Number.isFinite(rodBox.max.y)
      ? Math.max(1e-6, rodBox.max.y)
      : 0

    // How far the TILE FACE sits below the top of the assembly.
    //
    // A suspended ceiling is quoted slab-to-face, not slab-to-top-of-grid: the
    // number a client cares about is where the ceiling they can see ends up.
    // The grid rises above the tiles — 57 mm of it on this file, more than the
    // tiles' own 38 — so the two differ by enough to matter, and the renderer
    // subtracts this so a setting of 150 mm puts the face 150 mm down.
    //
    // It is also the SHALLOWEST the block can hang: at this value the top of the
    // grid is flush with the slab, and asking for less would push it inside.
    const faceBox = new THREE.Box3()
    for (const m of faces) faceBox.union(new THREE.Box3().setFromObject(m))
    const faceOffset = Number.isFinite(faceBox.max.y) ? -faceBox.max.y : 0

    const built = {
      type: key,
      id: key,
      quarterTurn: !!entry.quarterTurn,
      object: group, faces, faceMat, size, tileMm, count: faces.length, faceOffset,
      // Rail centre to rail centre, in MILLIMETRES, measured after the turn.
      // This is what the block occupies; tileMm is what it draws. On the
      // supplied files they differ by a flange — 600 of tile inside a 617
      // module — and using the wrong one either overlaps every block or leaves
      // a spare rail at every seam.
      moduleMm: moduleUnits ? { x: moduleUnits.x, z: moduleUnits.z } : null,
      flangeMm: flangeUnits,
      // The suspension rods, on their own group so they can be scaled to the
      // drop without the grid moving with them.
      rods, rodHeight, rodCount: rods.children.length,
      // How many rails have a reveal strip, drawn black, and how far those
      // strips run past each other at the ends (revealTrim).
      reveals, revealTrim: trim,
      // How many meshes had rods separated out of them. Reported so "the rods
      // came through" is visible rather than assumed.
      split,
      // How many tile faces had a planar UV set generated because the file
      // shipped none. Reported rather than assumed: a mapped material with no
      // UVs renders one flat colour, which looks like a bad texture rather than
      // a missing one.
      // How many tile faces had their mapping replaced with a planar one.
      uvRemapped,
      // How many panels were wound inside out, how many are flat planes rather
      // than boards, and how the triangles divide between the face the room
      // sees and the board above it.
      inverted, planes, faceTris, backTris,
    }
    models.set(key, built)
    modelListeners.forEach((l) => l())
    return built
  })()
  promises.set(key, promise)
  promise.catch((e) => { console.warn(`[tiles] ${key}:`, e.message); promises.delete(key) })
  return promise
}

/**
 * Put a finish on the faces.
 *
 * One texture, built once per (wood, perforation) pair and cached — a block is
 * twelve tiles wearing the same panel, and twelve copies of a 1024² texture for
 * one finish would be 48 MB of nothing.
 */
const finishes = new Map() // "size|wood|perf[|cut]" -> Promise<Texture>

/**
 * The same bargain for a printed face.
 *
 * ONE TEXTURE PER ARTWORK, not one per block. A pattern block is a single
 * tile, so nine of them on a ceiling asked for nine separate 1024² uploads of
 * the same picture — and under a software renderer two of four came back blank,
 * which is what this was found by. The wood path has had this cache since it
 * was twelve tiles wearing one panel; a range of one tile needs it more, not
 * less, because the blocks multiply instead of the tiles inside them.
 */
const patternTex = new Map() // "family|code|panel" -> Promise<Texture>

export function tilePattern(family, code, opts) {
  // THE PANEL IS PART OF THE KEY. The same artwork repeats once on a square
  // tile and twice on a 600 x 1200 one, so two panels wearing one code are two
  // textures — the same reason the wood cache keys on its size.
  const t = opts?.tileMm
  const key = `${family}|${code}|${Math.round(t?.x ?? 0)}x${Math.round(t?.z ?? 0)}`
  if (!patternTex.has(key)) {
    patternTex.set(key, tilePatternTexture(family, code, opts).catch((e) => {
      console.warn('[tiles] pattern', key, e.message)
      patternTex.delete(key)
      return null
    }))
  }
  return patternTex.get(key)
}

export function tileFinish(sizeKey, woodCode, perforationCode, opts) {
  // The SIZE is part of the key: the same code names a square panel in one
  // folder and a 2:1 one in the other, and they are different textures with
  // different repeats. A perforated face is one texture per cut of its wood
  // (PERF_GRAIN_CUTS), so its cut is too; a plain one is one for every tile.
  const key = `${sizeKey}|${woodCode}|${perforationCode ?? ''}`
    + (perforationCode ? `|${opts?.variant ?? 0}` : '')
  if (!finishes.has(key)) {
    finishes.set(key, tileTexture(sizeKey, woodCode, perforationCode, opts).catch((e) => {
      console.warn('[tiles] finish', key, e.message)
      finishes.delete(key)
      return null
    }))
  }
  return finishes.get(key)
}
