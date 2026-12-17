// The preset carousel as a dial: a curved drum that turns, its middle card a
// little larger — see ui/PresetCarousel. The geometry, kept apart from React
// so it can be checked.
//
// Asked for: "we need the carousel to be like dial like — the selected should
// be slightly enlarged and it should rotate like ui ux carousels". Decided with
// the user:
//   - a CURVED DRUM: the side cards tilt away in perspective as if round a
//     wheel, not just smaller;
//   - turning it (arrows, wheel, drag, dots, keys) only BROWSES. A click on a
//     card turns it to the middle and applies it, as one click applied before.
//
// Then "carousel shouldnt be endless scrolling": it STOPS at its first and
// last cards. It went round — after the last card came the first, each card
// fading out round the back on one side and in on the other — and that is
// gone, with the wrapping that made it.
//
// Positions are in CARDS: the dial stands at p, card i is (i - p) cards from
// the middle — negative to the left — and p need not be whole while it turns.

const RAD = Math.PI / 180

/** Degrees round the drum between neighbouring cards. */
export const STEP_DEG = 24
/**
 * The drum's radius, px. Neighbours sit RADIUS·sin(STEP) ≈ 110 px apart at
 * the middle: a 92 px card, enlarged, and a gap.
 */
export const RADIUS = 270
/** How far the eye stands from the drum's face, px — the CSS perspective. */
export const PERSPECTIVE = 800
/** How much larger the middle card is than the rest. */
export const LIFT = 0.14
/** At most this many cards either side of the middle; the rest are out of sight. */
export const MAX_SIDE = 3
/** A card's turn, as px of drag across the middle. */
export const SPACING = RADIUS * Math.sin(STEP_DEG * RAD)
/** How far past either end a drag may pull it before it springs back, in cards. */
export const OVERPULL = 0.4

/** Card i's place against the dial at p. */
export const offsetOf = (i, p) => i - p

/** The card in the middle when the dial stands at p: the nearest, and never past an end. */
export function indexAt(p, n) {
  if (!n) return 0
  return Math.min(n - 1, Math.max(0, Math.round(p)))
}

/** Where the dial may stand: from the first card to the last. */
export const clampTarget = (t, n) => Math.min(Math.max(n - 1, 0), Math.max(0, t))

/** Where a drag may pull it: a little past either end, to spring back from. */
export const clampPos = (p, n) => Math.min(Math.max(n - 1, 0) + OVERPULL, Math.max(-OVERPULL, p))

/**
 * How the card at offset o stands: across and back (px), turned (deg), how
 * large, how clear, which in front, and whether it can be reached at all.
 *
 * Up to MAX_SIDE cards either side, the last at 0.4; beyond that they fade
 * out over half a card and cannot be reached.
 */
export function poseOf(o) {
  const a = o * STEP_DEG * RAD
  const side = Math.abs(o)
  const edge = MAX_SIDE
  const gone = edge + 0.5
  const opacity = side <= edge
    ? 1 - 0.2 * side
    : Math.max(0, ((1 - 0.2 * edge) * (gone - side)) / (gone - edge))
  return {
    x: RADIUS * Math.sin(a),
    z: RADIUS * (Math.cos(a) - 1),
    turn: o * STEP_DEG,
    scale: 1 + LIFT * Math.max(0, 1 - side),
    opacity,
    layer: 100 - Math.round(side * 10),
    hidden: opacity < 0.15 || Math.abs(a) >= Math.PI / 2,
  }
}

/** The CSS transform for a pose, about the card's own middle. */
export const transformOf = (pose) =>
  `translate(-50%, -50%) translate3d(${pose.x.toFixed(1)}px, 0, ${pose.z.toFixed(1)}px) `
  + `rotateY(${pose.turn.toFixed(2)}deg) scale(${pose.scale.toFixed(3)})`

// ---------------------------------------------------------------------------
// THE CARD UNDER THE POINTER
// ---------------------------------------------------------------------------
//
// "Layout presets needs to enlarge on hovering" (twice its size), then "like
// the dock of the mac" (every card near the pointer, by how near: 2x, then
// 1.5x at the pointer), then "only the one which is being hovered will be
// enlarged, make it a little more less enlarged". So the hovered card alone,
// at a third again its size — under the 1.5 it last was. The carousel
// enlarges it (PresetCarousel, the Dial's `magnify`).

/** How large the card under the pointer grows: a little over a third again. */
export const HOVER_SCALE = 1.35

// ---------------------------------------------------------------------------
// THE WHOLE CAROUSEL, SCALED TO THE CANVAS
// ---------------------------------------------------------------------------
//
// "can you scale the preset layout thing based on screen size. for example -
// it should not appear very small on big screen sizes, it should scale
// according to screen sizes". It was drawn at one size, 92 px cards, on any
// screen. Now the whole strip — cards, header, arrows, dots — is drawn
// `presetScale` times larger on a canvas bigger than PRESET_BASE, by
// whichever of width and height is the tighter, so it never takes more of
// the view's height than it does on a laptop. Never smaller than it was.

/** The canvas, in CSS pixels, the carousel was drawn for: at or under it, 1. */
export const PRESET_BASE = Object.freeze({ w: 1060, h: 600 })
/** The most it grows: 92 px cards become 166. */
export const PRESET_SCALE_MAX = 1.8

/** How much larger to draw the carousel on a canvas `w` × `h`, to 0.01. */
export function presetScale(w, h) {
  if (!(w > 0) || !(h > 0)) return 1
  const k = Math.min(w / PRESET_BASE.w, h / PRESET_BASE.h)
  return Math.round(Math.min(PRESET_SCALE_MAX, Math.max(1, k)) * 100) / 100
}
