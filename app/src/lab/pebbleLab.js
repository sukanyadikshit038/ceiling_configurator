// The Pebble print lab's rules: how a print sits on one pebble, and what a
// saved design may say. Dependency-free, so the page and the API's save
// (server/pebbleDesigns.mjs) read ONE copy of them.
//
// Asked for: "i have some prints for pebble, i will apply them manually, can u
// make a temporary configurator for me to put in different prints in 8-pebble
// individual pebbles and then give them a name and save". Decided with the
// user: each design saved INTO THE ASSET FOLDER, a folder per design, so it is
// real files the configurator can offer later. The page is
// app/pebble-lab.html; see the "Pebble print lab" section of the README.
//
// ---------------------------------------------------------------------------
// HOW A PRINT SITS ON A PEBBLE
// ---------------------------------------------------------------------------
//
// Exactly as a Statement Solution print does at its starting point — see "the
// prints" in lib/pebble.js: the pebble's panels carry their PLAN as UVs, in
// metres in the Pebble's own frame, and a print is a square laid on one
// pebble, centred on it. pebblePrintFit gives that square the side of the
// Pebble's widest pebble, so the print is one size on all eight.
//
// The lab adds four things a hand needs:
//   size  — the square's side times this (bigger shows less of the print);
//   turn  — degrees, the print turned about its own middle, clockwise as
//           seen from below;
//   x, y  — the print's middle slid off the pebble's centre, in fractions of
//           its side, right and up as seen from below;
//   flip  — mirrored.
// And a second FIT: 'own', the square as wide as THIS pebble rather than the
// widest one, so the print fills it.
//
// three's texture matrix is uv' = S·R·(uv − c) + c + t (Matrix3.setUvTransform:
// repeat S, rotation R, centre c, offset t). With c the print's middle on the
// pebble and t = ½ − c, that point lands on the print's middle whatever the
// size, turn or mirror — which is what makes those three work in place.

/** The print's size on the pebble, as a multiple of its starting size. */
export const LAB_SIZE = Object.freeze({ min: 0.25, max: 4, default: 1 })

/** How far a print slides, either way, in fractions of its own side. */
export const LAB_MOVE = 0.5

/** 'shared': one size on all eight, as Statement prints are. 'own': fills its pebble. */
export const LAB_FITS = Object.freeze(['shared', 'own'])

/** The colour a pebble with no print shows — and is saved with. */
export const LAB_PLAIN = '#f4f2ee'

/** The longest side a print is kept at, in pixels: three pixels a millimetre on the widest pebble. */
export const LAB_PRINT_PX = 2048

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : fallback)
const round = (v, places) => Math.round(v * 10 ** places) / 10 ** places

/** A turn in degrees, folded into [−180, 180). */
export const foldTurn = (deg) => ((((num(deg, 0) % 360) + 540) % 360) - 180)

/** One pebble's print, as it starts: shared size, square on, unmoved. */
export const defaultPlacement = (print) => ({ print, fit: 'shared', size: LAB_SIZE.default, turn: 0, x: 0, y: 0, flip: false })

/**
 * A placement made sound: every number a number, in range and rounded, the fit
 * one of LAB_FITS. `print` is left as it is — which print it names is the
 * caller's to check, since the page names prints by id and a saved design by
 * number.
 */
export function cleanPlacement(p) {
  if (p == null || typeof p !== 'object') return null
  return {
    print: p.print,
    fit: LAB_FITS.includes(p.fit) ? p.fit : 'shared',
    size: round(clamp(num(p.size, LAB_SIZE.default), LAB_SIZE.min, LAB_SIZE.max), 3),
    turn: round(foldTurn(p.turn), 1),
    x: round(clamp(num(p.x, 0), -LAB_MOVE, LAB_MOVE), 3),
    y: round(clamp(num(p.y, 0), -LAB_MOVE, LAB_MOVE), 3),
    flip: p.flip === true,
  }
}

/** A pebble's widest span, either way, in metres — pebblePrintSide for one pebble. */
export function spanOf(outline) {
  const xs = (outline?.ring ?? []).map((q) => q[0])
  const zs = (outline?.ring ?? []).map((q) => q[1])
  if (!xs.length) return 0
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
}

/**
 * The texture transform for one pebble's print: { repeat, offset, center,
 * rotation }, for a THREE.Texture whose UVs are the pebble's plan. `side` is
 * the shared square (pebblePrintSide over all eight).
 */
export function printUv(outline, side, placement) {
  const p = cleanPlacement(placement) ?? defaultPlacement(null)
  const square = (p.fit === 'own' ? spanOf(outline) || side : side) * p.size
  const k = 1 / (square || 1)
  // SLID IN THE PLAN, not along the print: the print's middle sits x and y of
  // its own side away from the pebble's centre, along the Pebble's x and z —
  // right and up as seen from below. Slid along the print's own axes instead,
  // a turned print slid sideways and a mirrored one slid the wrong way.
  const [cx, cz] = outline?.centre ?? [0, 0]
  const mid = [cx + p.x * square, cz + p.y * square]
  return {
    repeat: [p.flip ? -k : k, k],
    offset: [0.5 - mid[0], 0.5 - mid[1]],
    center: mid,
    // CLOCKWISE AS SEEN FROM BELOW for a positive turn, as a design tool
    // turns: three's texture rotation turns the picture the other way on
    // these UVs. Measured on the page — +90 put the print's top on the left.
    rotation: (-p.turn * Math.PI) / 180,
  }
}

/**
 * Where a point of the pebble's plan lands on the print, in [0, 1] across it —
 * the same sum three does with the transform above. For the suite, and for
 * anything that has to know without a GPU.
 */
export function printPoint(uv, t) {
  const c = Math.cos(t.rotation)
  const s = Math.sin(t.rotation)
  const du = uv[0] - t.center[0]
  const dv = uv[1] - t.center[1]
  return [
    t.repeat[0] * (c * du + s * dv) + t.center[0] + t.offset[0],
    t.repeat[1] * (-s * du + c * dv) + t.center[1] + t.offset[1],
  ]
}

/**
 * The same print on the PLAN of the eight, as an SVG matrix(a b c d e f) for
 * a 1 × 1 <image> — so the plan beside the 3D view shows every pebble's print
 * where the view puts it, all eight at once.
 *
 * The plan is the Pebble seen from below as the editor draws it
 * (pebblePlanPoint): x as it is, z up, so a plan point (x, z) is (x, −z) in
 * the SVG. A print is decoded flipped (as Statement prints are), so its v runs
 * up the picture: the image's (px, py) is the print's (px, 1 − py). The
 * matrix is that, then the inverse of printUv's, then the plan's.
 */
export function planPrintMatrix(outline, side, placement) {
  const t = printUv(outline, side, placement)
  const c = Math.cos(t.rotation)
  const s = Math.sin(t.rotation)
  // printPoint is [s, t] = M·(p − ctr) + ctr + off, i.e. M·p + b.
  const M = [[t.repeat[0] * c, t.repeat[0] * s], [-t.repeat[1] * s, t.repeat[1] * c]]
  const b = [
    t.center[0] + t.offset[0] - (M[0][0] * t.center[0] + M[0][1] * t.center[1]),
    t.center[1] + t.offset[1] - (M[1][0] * t.center[0] + M[1][1] * t.center[1]),
  ]
  const det = M[0][0] * M[1][1] - M[0][1] * M[1][0]
  const Mi = [[M[1][1] / det, -M[0][1] / det], [-M[1][0] / det, M[0][0] / det]]
  // x = Mi00 (px − b0) + Mi01 (1 − py − b1);  z likewise;  SVG (x, −z).
  return [
    Mi[0][0], -Mi[1][0],
    -Mi[0][1], Mi[1][1],
    -Mi[0][0] * b[0] + Mi[0][1] * (1 - b[1]),
    -(-Mi[1][0] * b[0] + Mi[1][1] * (1 - b[1])),
  ]
}

// ---------------------------------------------------------------------------
// WHAT A DESIGN IS CALLED
// ---------------------------------------------------------------------------

export const MAX_DESIGN_NAME = 80
export const MAX_SLUG = 60

/** One line, trimmed, and not longer than a card can show. */
export const cleanDesignName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_DESIGN_NAME)

/**
 * The design's folder name: lower case, letters and digits joined by single
 * hyphens. ACCENTS FOLDED rather than dropped ("Été" is "ete", not "t"), and
 * anything else — dots, slashes, spaces — is a separator, so no name can
 * reach outside the designs folder. Empty when the name has nothing usable.
 */
export function designSlug(name) {
  return cleanDesignName(name)
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/g, '')
}

/** A folder name designSlug could have written. */
export const isDesignSlug = (s) => typeof s === 'string' && s.length > 0 && s.length <= MAX_SLUG && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)

/** A colour as #rrggbb, or the plain default. */
export const cleanPlain = (hex) => (/^#[0-9a-f]{6}$/i.test(String(hex ?? '')) ? String(hex).toLowerCase() : LAB_PLAIN)
