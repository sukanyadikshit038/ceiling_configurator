// THE WALKTHROUGH: a guided tour, started from its button in the top bar.
// Asked for: "make a walkthrough, there will be a button and then on clicking
// on that button walkthrough will start" — and then: "use a product, lets say
// baffle and use that for walkthrough, go through its fields and all the
// options and stuff, then edit modal too and all."
//
// So it BUILDS ONE: a VMT baffle run, its questions answered one by one with
// what each is for and what it offers, placed on the ceiling, selected, and
// opened in its editor — then the rest of the screen. The user's own ceiling
// and form are set aside while it runs and put back as they were when it ends
// (lib/walkthroughStage). Started only from the button — never on its own.
//
// What is here is plain data and plain sums: the steps, and where the card
// goes. Each step's `stage` says what the app is showing at that step — how
// many of the example's answers are given, whether the run is on the ceiling,
// selected, hovered, open in its editor — so a step can be reached from
// either way (Next or Back) and look the same.

import { create } from 'zustand'
import { SHOW_FILL, PAINT_OFFERED } from './catalog.js'

/**
 * The example's answers, in the order the form asks them (BaffleFields). The
 * height is not here: the form picks it from the length (200 mm for 2400),
 * and the tour says so. The number of baffles (8) and suspension (300 mm) keep
 * their starting values. The tour says baffle, never fin ("we wont use fins,
 * we will just use baffles").
 */
export const BAFFLE_ANSWERS = Object.freeze([
  { btype: 'vmt' },
  { shape: 'standard' },
  { thickness: 20 },
  { length: 2400 },
  { rot: 0 },
  { spacing: 100 },
  // as the form answers it: a series comes with its first colour (FinishPicker)
  { family: 'wood-classic', colour: 'WD-NC-12' },
  { colour: 'WD-NC-21' },
])
const ALL = BAFFLE_ANSWERS.length

/**
 * The steps, in order.
 * - `targets`: the parts of the screen a step is about, as selectors — every
 *   one there is lit, as one box; none, the card in the middle.
 * - `place`: where the card goes first, if it fits ('right', 'left',
 *   'bottom', 'top', or 'inside' the lit box).
 * - `extend`: more lit than the targets cover, [top, right, bottom, left].
 * - `stage`: what the app shows — `answers` (how many of BAFFLE_ANSWERS are
 *   given), `field` (the form's question opened), `viewer` (its View in
 *   detail open), `tool`, `items` (the example run on the ceiling), `select`,
 *   `hover` (its Edit chip showing), `editor` ('edit' or 'schedule').
 */
const field = (label) => [`[data-steps] [data-step="${label}"]`]
export const WALKTHROUGH_STEPS = Object.freeze([
  {
    id: 'welcome',
    stage: { answers: 0 },
    title: 'A quick tour',
    body: 'Create an acoustically designed baffle ceiling with UniVicoustic, step by step. Use Next, Back or arrow keys through the tour. Esc exits.',
  },
  {
    id: 'product',
    targets: ['[data-product-switcher]'],
    place: 'bottom',
    stage: { answers: 0 },
    title: 'Choose a product',
    body: 'Pick Baffles, Clouds, Fly, Pebble or Ceiling Tiles. Each has its own questions. Switching later keeps what’s already on your ceiling. We’ve picked Baffles for the tour.',
  },
  {
    id: 'ceiling',
    targets: ['[data-tour="ceiling"]'],
    place: 'right',
    stage: { answers: 0 },
    title: 'Set your ceiling size',
    body: 'Enter the width and length of your ceiling. You can also drag the arrows on its edges in the 3D view.',
  },
  {
    id: 'form',
    targets: ['[data-tour="form"]'],
    place: 'right',
    stage: { answers: 0 },
    title: 'Answer a few choices',
    body: 'Each answer opens the next question with specifications. Reset settings clears everything so you can start over.',
  },
  {
    id: 'type',
    targets: field('Baffle type'),
    place: 'right',
    stage: { answers: 1, field: 'Baffle type' },
    title: 'Baffle type',
    body: 'VMT is available in edge band and wood finishes. PET Blade comes in 44 solid colours. Changing type restarts the questions.',
  },
  {
    id: 'shape',
    targets: field('Shape'),
    place: 'right',
    stage: { answers: 2, field: 'Shape' },
    title: 'Shape',
    body: 'Linear baffles are straight. Tapered and Flow are deeper at one end, and can alternate for a mirrored pattern. For the tour, we’re choosing Linear.',
  },
  {
    id: 'thickness',
    targets: field('Thickness'),
    place: 'right',
    stage: { answers: 3, field: 'Thickness' },
    title: 'Thickness',
    body: 'VMT comes 20 mm HD or 40 mm PET Wool; the Blade, 12 or 25 mm. We’ll take 20 mm HD.',
  },
  {
    id: 'length',
    targets: field('Baffle length'),
    place: 'right',
    stage: { answers: 4, field: 'Baffle length' },
    title: 'Baffle length',
    body: 'Each baffle’s length: 1200, 2400 or 2780 mm. We’ll take 2400.',
  },
  {
    id: 'height',
    targets: field('Baffle height'),
    place: 'right',
    stage: { answers: 4, field: 'Baffle height' },
    title: 'Baffle height',
    body: 'How deep each baffle is. The options depend on the length you chose. We’ll pick 200 mm.',
  },
  {
    id: 'direction',
    targets: field('Direction'),
    place: 'right',
    stage: { answers: 5, field: 'Direction' },
    title: 'Direction',
    body: 'Choose which way the baffles lie across the ceiling.',
  },
  {
    id: 'fins',
    targets: field('No. of baffles'),
    place: 'right',
    stage: { answers: 5, field: 'No. of baffles' },
    title: 'No. of baffles',
    body: 'The number of baffles in one baffle set is 2 to 24 for VMT. We’ll start with 8. A small ceiling may limit this, and tells you if so.',
  },
  {
    id: 'spacing',
    targets: field('Baffle spacing'),
    place: 'right',
    stage: { answers: 6, field: 'Baffle spacing' },
    title: 'Spacing',
    body: 'The gap between baffles are considered from edge to edge. Choose 50, 100, 150 or 200 mm, or type your own. We’ll pick 100 mm.',
  },
  {
    id: 'series',
    targets: field('Series'),
    place: 'right',
    stage: { answers: 7, field: 'Series' },
    title: 'Series',
    body: 'The finish range: Wood Classic for VMT, Coloured HD PET for Blade. Choosing a series also selects its first colour.',
  },
  {
    id: 'colour',
    targets: field('Colour'),
    place: 'right',
    stage: { answers: ALL, field: 'Colour' },
    title: 'Colour',
    body: 'Wood Classic has eight veneers. Hover over a swatch to enlarge it. We’ll pick WD-NC-21.',
  },
  {
    id: 'viewer',
    targets: ['[data-finish-viewer] [role="dialog"]'],
    place: 'inside',
    stage: { answers: ALL, field: 'Colour', viewer: true },
    title: 'View in detail',
    body: 'Click any finish to select it.',
  },
  {
    id: 'suspension',
    targets: field('Suspension height'),
    place: 'right',
    stage: { answers: ALL, field: 'Suspension height' },
    title: 'Hanging height',
    body: 'Distance from the ceiling slab down to the top of the baffles: 50 to 1200 mm, starting at 300. The field shows the minimum allowed.',
  },
  {
    id: 'product-view',
    targets: ['[data-build-preview]'],
    place: 'right',
    // held out while this step is up (previewHold): out of use it tucks
    // itself away, and the step was passed over coming back to it
    stage: { answers: ALL, productView: true },
    title: 'Product view',
    // "Preview your run before placing it" as written; a baffle set, as the
    // baffle section says everywhere ("call it a 'baffle set'")
    body: 'Preview your baffle set before placing it. Drag to turn it.',
  },
  // Only while the Fill buttons are shown (SHOW_FILL): hidden, the step was
  // always passed over, and the count jumped a number there.
  ...(SHOW_FILL ? [{
    id: 'fill',
    targets: ['[data-steps] [data-fill]'],
    place: 'right',
    stage: { answers: ALL },
    title: 'Fill the ceiling',
    body: 'Now that everything is chosen: Fill rest of the ceiling lays baffle sets across the free ceiling; Fill whole ceiling replaces what is there. Undo brings it back.',
  }] : []),
  {
    id: 'place',
    targets: ['[data-tour="tool"]'],
    place: 'right',
    stage: { answers: ALL, tool: 'place' },
    title: 'Place a baffle set',
    body: 'Click anywhere on the ceiling to add a baffle set. Drag to select the area. We’ll place one in the middle.',
  },
  {
    id: 'placed',
    targets: ['[data-selection-bar]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, select: true },
    title: 'Your baffle set is placed',
    body: 'It’s selected. Use the bar to Duplicate, Rotate or Delete it. Drag to move it, or nudge it with the arrow keys.',
  },
  {
    id: 'hover',
    targets: ['[data-edit-chip]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, hover: true },
    title: 'Edit any baffle set',
    body: 'Hover over a baffle set and click Edit to change its details.',
  },
  {
    id: 'editor',
    targets: ['[data-edit-modal]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'The baffle set editor',
    body: 'Change anything about this baffle set and watch the ceiling update live. Every change can be undone. Drag the header to move the panel.',
  },
  {
    id: 'editor-actions',
    targets: ['[data-tour="edit-actions"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Rotate, Duplicate, Delete',
    body: 'Turn it a quarter, copy it alongside, or remove it. A turn that would hit a neighbouring baffle set is blocked, and you’re told why.',
  },
  {
    id: 'edit-finish',
    targets: ['[data-tour="edit-finish"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Finish',
    body: 'Change the series and colour for every baffle in this baffle set.',
  },
  {
    id: 'edit-dimensions',
    targets: ['[data-tour="edit-dimensions"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Size and layout',
    body: 'Change this baffle set’s type, shape, size, number of baffles, spacing and hanging height. Changes that won’t fit the ceiling are blocked.',
  },
  {
    id: 'schedule',
    targets: ['[data-edit-modal] [role="tabpanel"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'schedule' },
    title: 'Schedule / BOM',
    body: 'The bill of materials (BOM) for this baffle set: items, quantities, baffle count and total baffle length.',
  },
  {
    id: 'done',
    targets: ['[data-edit-done]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Done',
    body: 'Click Done, press Esc, or click an empty part of the ceiling to close the editor.',
  },
  {
    id: 'view-controls',
    targets: ['[data-view-controls]'],
    extend: [112, 28, 0, 28],
    place: 'left',
    stage: { answers: ALL, items: true },
    title: 'Move around',
    // the bucket only while it is there (PAINT_OFFERED)
    body: PAINT_OFFERED
      ? 'Drag to turn, scroll to zoom, Space + drag to pan. The cube jumps to any side, Home resets the view, Ortho flattens perspective, and the bucket copies a finish onto other baffle sets. The person icon shows or hides the person for scale.'
      : 'Drag to turn, scroll to zoom, Space + drag to pan. The cube jumps to any side, Home resets the view, and Ortho flattens perspective. The person icon shows or hides the person for scale.',
  },
  {
    id: 'bom',
    targets: ['[data-bom-totals]', '[data-bom-show]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'Running totals',
    body: 'Units, ceiling area, area covered and total baffle length, updated as you build. The full materials list is in each baffle set’s editor and your download.',
  },
  {
    id: 'presets',
    targets: ['[data-preset-strip]'],
    place: 'top',
    stage: { answers: ALL, items: true },
    title: 'Layouts',
    body: 'Save as preset stores your design to reuse in one click. Ready-made layouts for a product also appear here.',
  },
  {
    id: 'view-buttons',
    targets: ['[data-tour="view-buttons"]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, select: true },
    title: 'Measure, Preview, Walls',
    body: 'Measure draws a dotted box round what is selected, with its length and breadth. Preview is a view-only mode. Walls adds the room around the ceiling.',
  },
  {
    id: 'edit',
    targets: ['[data-undo]', '[data-redo]', '[data-cleanup]', '[data-clear-all]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'Undo, tidy, start over',
    body: 'Undo or redo any change. Arrange lines baffle sets up in even rows. Clear all empties the ceiling, after your confirmation.',
  },
  {
    id: 'keep',
    targets: ['[data-save-draft]', '[data-copy-link]', '[data-download]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'Save, share, download',
    body: 'Save draft stores it in your account. Copy link gives a link that reopens it. Download gives a to-scale plan with materials list, in your choice of file.',
  },
  {
    id: 'again',
    targets: ['[data-walkthrough]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'That’s the tour',
    body: 'Your own design returns exactly as you left it. Restart the tour any time from this button.',
  },
])

/** The card's gap from what it points at, and from the window's edge. */
export const CARD_GAP = 14
export const CARD_MARGIN = 12

/**
 * Where the card goes, its top-left in pixels: beside `rect` (the lit box,
 * {left, top, right, bottom}), on the `place` side if it fits there, else the
 * first side that does, else inside the box — and always inside the window
 * (`view`, {width, height}). No box: the middle of the window.
 */
export function placeCard(rect, card, view, place = 'bottom') {
  const { width: w, height: h } = card
  const { width: W, height: H } = view
  const clampX = (x) => Math.min(Math.max(x, CARD_MARGIN), Math.max(CARD_MARGIN, W - w - CARD_MARGIN))
  const clampY = (y) => Math.min(Math.max(y, CARD_MARGIN), Math.max(CARD_MARGIN, H - h - CARD_MARGIN))
  if (!rect) return { x: clampX((W - w) / 2), y: clampY((H - h) / 2), side: 'middle' }
  const midX = (rect.left + rect.right) / 2
  const midY = (rect.top + rect.bottom) / 2
  const at = {
    right: { x: rect.right + CARD_GAP, y: clampY(midY - h / 2), fits: rect.right + CARD_GAP + w <= W - CARD_MARGIN },
    left: { x: rect.left - CARD_GAP - w, y: clampY(midY - h / 2), fits: rect.left - CARD_GAP - w >= CARD_MARGIN },
    bottom: { x: clampX(midX - w / 2), y: rect.bottom + CARD_GAP, fits: rect.bottom + CARD_GAP + h <= H - CARD_MARGIN },
    top: { x: clampX(midX - w / 2), y: rect.top - CARD_GAP - h, fits: rect.top - CARD_GAP - h >= CARD_MARGIN },
  }
  const order = [place, 'bottom', 'right', 'left', 'top'].filter((s, i, a) => at[s] && a.indexOf(s) === i)
  const side = place === 'inside' ? null : order.find((s) => at[s].fits)
  if (side) return { x: at[side].x, y: at[side].y, side }
  // inside the box, low and centred — a box as big as the 3D view
  return { x: clampX(midX - w / 2), y: clampY(rect.bottom - h - 24), side: 'inside' }
}

/**
 * DUE FOR A NEW ACCOUNT: "open walkthrough for new users automatically". An
 * account made here marks the tour due, under its id, in this browser; it
 * starts by itself once the configurator is in front of them (App: signed
 * in, past the product screen) and is then no longer due. Anyone else starts
 * it from its button.
 */
const TOUR_DUE = 'univ.tour.due'
const local = () => (typeof localStorage !== 'undefined' ? localStorage : null)
export function markTourDue(userId) {
  try { local()?.setItem(TOUR_DUE, String(userId ?? 'new')) } catch { /* private mode */ }
}
export function tourDueFor(userId) {
  try { const v = local()?.getItem(TOUR_DUE); return v != null && v === String(userId ?? 'new') } catch { return false }
}
export function clearTourDue() {
  try { local()?.removeItem(TOUR_DUE) } catch { /* private mode */ }
}

/** Open or shut, and which step. Not part of the document: nothing to undo or save. */
export const useWalkthrough = create((set) => ({
  open: false,
  step: 0,
  // the way the last move went, so a step whose part of the screen is not
  // there is passed over in the same direction
  dir: 1,
  start: () => set({ open: true, step: 0, dir: 1 }),
  close: () => set({ open: false }),
  goTo: (step, dir) => set({ step, dir }),
}))
