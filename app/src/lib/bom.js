// The bill of materials, summed — said ONCE for every surface that shows it.
//
// The editor's Schedule tab and the BOM tiles over the canvas both show
// Units, Ceiling, how much of the zone is covered and — where there are
// baffles — the Baffle run. Worked out in two places, the two would drift the
// first time either changed how one of them is counted; so both read this.
//
// Quantities come off the saved document, never off the scene.

import { buildSchedule, bomChips, coveredArea } from './store.js'
import { gridOf } from './grid.js'

export function bomSummary(items, room) {
  const g = gridOf(room)
  const bom = buildSchedule(items)
  // The zone as the grid lays it out — what the Schedule tab has always
  // quoted the coverage against.
  const zoneM2 = g.cols * g.pitch * (g.rows * g.pitch)
  const covered = coveredArea(items)
  return {
    bom,
    rows: bom.rows,
    // What the chips over the canvas show: the rows, with a Pebble's counted
    // by the pebble, by colour. See bomChips.
    chips: bomChips(items),
    units: bom.totalQty,
    // Only a ceiling with baffles has a run: it is the fins' length end to
    // end, and nothing else has one.
    hasBaffles: items.some((i) => i.type === 'baffles'),
    runM: bom.totalRunM,
    covered,
    zoneM2,
    coveredPct: zoneM2 ? (covered / zoneM2) * 100 : 0,
  }
}

// Where the lines sit along the bottom of the canvas, with the preset
// carousel there too. They start 12 px in from the left; they are at most
// LINES_W wide; and they keep LINES_GAP clear of the carousel.
export const LINES_W = 420
export const LINES_GAP = 8
// Narrower than this beside the carousel and they would be a column of one
// chip each — so they lift above it instead.
export const LINES_MIN_W = 200

/**
 * The lines' place: `{ bottom, width }` in CSS pixels, from the carousel's
 * height and how far in from the canvas's left edge it starts (`strip`, null
 * when it is not drawn).
 *
 * BESIDE IT where there is room, not over it. The lines lifted above the
 * carousel back when it ran the full width of the canvas; since it became
 * only as wide as its dial, centred, that lift left them floating halfway up
 * the view with the corner they belong in empty — "the info tiles positions
 * are getting interfered by the layout thing". So they stay in the corner,
 * only as wide as the gap the carousel leaves them, and lift above it only
 * when that gap is too narrow to be worth it.
 *
 * `width` null: as wide as LINES_W allows.
 */
export function linesPlace(strip) {
  if (!strip || !strip.h) return { bottom: 12, width: null }
  const beside = strip.left - 12 - LINES_GAP
  if (beside >= LINES_MIN_W) return { bottom: 12, width: Math.min(LINES_W, beside) }
  return { bottom: 12 + strip.h + LINES_GAP, width: null }
}

/**
 * How far up from the canvas's bottom a notice centred over the carousel sits:
 * just above it, as tall as it is drawn — it grows with the canvas, see
 * presetScale in lib/dial — or at `fallback` px while it is not drawn. For
 * the tiles' minimum and the single-Fly notes, which sat at fixed heights
 * set for the carousel at one size.
 */
export const aboveStrip = (strip, fallback) => (strip?.h ? 12 + strip.h + LINES_GAP : fallback)

/** How wide the hardware note's chip is allowed to be, folded. */
export const NOTE_W = 200

/**
 * The hardware note's place in the bottom-right corner (HardwareNote): in the
 * corner, beside the carousel, where the carousel leaves NOTE_W of room on
 * its right — it is centred, so as much as on its left — else lifted above it.
 */
export const notePlace = (strip) => ((!strip || !strip.h || strip.left - 12 - LINES_GAP >= NOTE_W)
  ? 12
  : 12 + strip.h + LINES_GAP)
