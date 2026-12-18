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

/**
 * The example's answers, in the order the form asks them (BaffleFields). The
 * height is not here: the form picks it from the length (200 mm for 2400),
 * and the tour says so. Fins (8) and suspension (300 mm) keep their starting
 * values.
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
    title: 'A tour, building a baffle run',
    body: 'We’ll build a VMT baffle run together: answer its questions, place it and edit it, and see what the rest of the screen is for. Your own ceiling and choices are set aside meanwhile, and come back as they were when the tour ends. Next and Back, or the arrow keys; Esc ends it.',
  },
  {
    id: 'product',
    targets: ['[data-product-switcher]'],
    place: 'bottom',
    stage: { answers: 0 },
    title: 'Choose a product',
    body: 'Ceiling tiles, baffles, clouds, Fly and Pebble, each with questions of its own. Add product switches; what is on the ceiling stays. We’ve switched to Baffles.',
  },
  {
    id: 'ceiling',
    targets: ['[data-tour="ceiling"]'],
    place: 'right',
    stage: { answers: 0 },
    title: 'Size the ceiling',
    body: 'The width and length of the ceiling you are designing, shared by every product. You can also drag the arrows on its edges in the 3D view.',
  },
  {
    id: 'form',
    targets: ['[data-tour="form"]'],
    place: 'right',
    stage: { answers: 0 },
    title: 'The baffle’s questions',
    body: 'Asked one at a time, in order: each answer opens the next, and the rest appear as you go. Reset settings clears the answers and starts again.',
  },
  {
    id: 'type',
    targets: field('Baffle type'),
    place: 'right',
    stage: { answers: 1, field: 'Baffle type' },
    title: 'Baffle type',
    body: 'VMT Baffles have an edge band and Wood Classic finishes. The Coloured PET Blade comes in 44 solid PET colours. Changing type starts the rest of the form again. We’ll take VMT.',
  },
  {
    id: 'shape',
    targets: field('Shape'),
    place: 'right',
    stage: { answers: 2, field: 'Shape' },
    title: 'Shape',
    body: 'Standard fins are straight. Tapered and Flow are deeper at one end (a Flow runs 75 to 300 mm), and can alternate, each fin mirrored, with a Pattern question. We’ll take Standard.',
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
    body: 'Each fin’s length: 1200, 2400 or 2780 mm. We’ll take 2400.',
  },
  {
    id: 'height',
    targets: field('Baffle height'),
    place: 'right',
    stage: { answers: 4, field: 'Baffle height' },
    title: 'Baffle height',
    body: 'How deep each fin is, picked for you from the length: 200 mm for a 2400 fin. A 20 mm VMT also comes 100 or 150; the tapered shapes come in ranges, like 100–200.',
  },
  {
    id: 'direction',
    targets: field('Direction'),
    place: 'right',
    stage: { answers: 5, field: 'Direction' },
    title: 'Direction',
    body: 'Which way the fins run across the ceiling: Vertical or Horizontal. Under it, the two Fill buttons lay runs across the ceiling once everything is chosen.',
  },
  {
    id: 'fins',
    targets: field('No. of baffles'),
    place: 'right',
    stage: { answers: 5, field: 'No. of baffles' },
    title: 'No. of baffles',
    body: 'How many baffles one run has: 2 to 24 for VMT, 8 to start. A small ceiling can cap it, and says so.',
  },
  {
    id: 'spacing',
    targets: field('Baffle spacing'),
    place: 'right',
    stage: { answers: 6, field: 'Baffle spacing' },
    title: 'Baffle spacing',
    body: 'The gap between fins, edge to edge: 50, 100, 150 or 200 mm, or any size from 50 to 200 in 5 mm steps below them. We’ll take 100.',
  },
  {
    id: 'series',
    targets: field('Series'),
    place: 'right',
    stage: { answers: 7, field: 'Series' },
    title: 'Series',
    body: 'The finish range: Wood Classic for VMT, Coloured HD PET for the Blade. Choosing one picks its first colour too.',
  },
  {
    id: 'colour',
    targets: field('Colour'),
    place: 'right',
    stage: { answers: ALL, field: 'Colour' },
    title: 'Colour',
    body: 'Wood Classic’s eight veneers. Hover a swatch to see it bigger. We’ll take WD-NC-21.',
  },
  {
    id: 'viewer',
    targets: ['[data-finish-viewer] [role="dialog"]'],
    place: 'inside',
    stage: { answers: ALL, field: 'Colour', viewer: true },
    title: 'View in detail',
    body: 'Every finish of the series, big. Click one to choose it; Done or the × closes it.',
  },
  {
    id: 'suspension',
    targets: field('Suspension height'),
    place: 'right',
    stage: { answers: ALL, field: 'Suspension height' },
    title: 'Suspension height',
    body: 'How far the run hangs below the slab, to the top of its fins: 50 to 1200 mm, 300 to start. A deep fin cannot hang closer than its own clamps, and the field says so.',
  },
  {
    id: 'product-view',
    targets: ['[data-build-preview]'],
    place: 'right',
    stage: { answers: ALL },
    title: 'The product view',
    body: 'The run you have built, before you place it: drag it to turn it, with its suspension ruled beside it. Its arrow folds it away.',
  },
  {
    id: 'fill',
    targets: ['[data-steps] [data-fill]'],
    place: 'right',
    stage: { answers: ALL },
    title: 'Fill the ceiling',
    body: 'Now that everything is chosen: Fill rest of the ceiling lays runs across the free ceiling; Fill whole ceiling replaces what is there. Undo brings it back.',
  },
  {
    id: 'place',
    targets: ['[data-tour="tool"]'],
    place: 'right',
    stage: { answers: ALL, tool: 'place' },
    title: 'Place',
    body: 'Place is lit now. While it is, each click on the ceiling places a run there. Drag to select boxes several placed runs at once. We’ll place one in the middle.',
  },
  {
    id: 'placed',
    targets: ['[data-selection-bar]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, select: true },
    title: 'Placed, and selected',
    body: 'The run is on the ceiling, selected. Its bar: Duplicate, Rotate (or R), and the bin to delete it (or Delete). Drag a run to move it; the arrow keys nudge it.',
  },
  {
    id: 'hover',
    targets: ['[data-edit-chip]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, hover: true },
    title: 'Edit, from the run itself',
    body: 'Hover any run and it offers Edit: the way into its editor.',
  },
  {
    id: 'editor',
    targets: ['[data-edit-modal]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'The run’s editor',
    body: 'Everything about this one run, changed live on the ceiling, and every change can be undone. Drag its header to move it out of the way.',
  },
  {
    id: 'editor-actions',
    targets: ['[data-tour="edit-actions"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Rotate, Duplicate, Delete',
    body: 'A quarter turn; a copy beside it, the editor going with the copy; or off the ceiling. A turn that would hit a neighbour is refused, and says why.',
  },
  {
    id: 'edit-finish',
    targets: ['[data-tour="edit-finish"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Its finish',
    body: 'Series and colour for every fin of this run, with View in detail as in the form.',
  },
  {
    id: 'edit-dimensions',
    targets: ['[data-tour="edit-dimensions"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Its size and run',
    body: 'Type, shape, thickness, length, height, pattern, direction, fins, spacing and suspension: the form’s questions, for this run alone. A change that would not fit the ceiling is refused.',
  },
  {
    id: 'schedule',
    targets: ['[data-edit-modal] [role="tabpanel"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'schedule' },
    title: 'Schedule / BOM',
    body: 'What this run would be ordered as: its lines and quantities, its units and its length of baffle run.',
  },
  {
    id: 'done',
    targets: ['[data-edit-done]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, editor: 'edit' },
    title: 'Done',
    body: 'Closes the editor. So does Esc, or a click on the bare ceiling.',
  },
  {
    id: 'view-controls',
    targets: ['[data-view-controls]'],
    extend: [112, 28, 0, 28],
    place: 'left',
    stage: { answers: ALL, items: true },
    title: 'Change the view',
    body: 'Drag the view to turn it, scroll to zoom, Space and drag to pan. The cube turns it to any side, Home brings it back to eye level, Ortho takes the perspective away, and the bucket paints finishes straight onto the runs.',
  },
  {
    id: 'bom',
    targets: ['[data-bom-totals]', '[data-bom-show]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'What it adds up to',
    body: 'Units, the ceiling’s area and how much of it is covered, and the total baffle run, counted as you go. The full bill of materials is in each run’s editor and in the plan you download.',
  },
  {
    id: 'presets',
    targets: ['[data-preset-strip]'],
    place: 'top',
    stage: { answers: ALL, items: true },
    title: 'Layouts',
    body: 'Save as preset keeps what is on the ceiling as a layout of your own, to lay out again in a click. Products with ready-made layouts show them here.',
  },
  {
    id: 'view-buttons',
    targets: ['[data-tour="view-buttons"]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, select: true },
    title: 'Measure, Preview, Walls',
    body: 'Measure draws a dotted box round what is selected, with its length and breadth. Preview clears the controls away to show the ceiling to a client. Walls puts the room around it.',
  },
  {
    id: 'edit',
    targets: ['[data-undo]', '[data-redo]', '[data-cleanup]', '[data-clear-all]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'Undo, tidy, start again',
    body: 'Undo and redo any change. Arrange lines the runs up in neat rows; Clear all empties the ceiling, after asking.',
  },
  {
    id: 'keep',
    targets: ['[data-save-draft]', '[data-copy-link]', '[data-download]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'Keep it, send it, take it away',
    body: 'Save draft keeps the ceiling in your account. Copy link makes a link that reopens it. Download gives the plan to scale with its bill of materials, as an image, a DXF for AutoCAD, or a 3D model for 3ds Max.',
  },
  {
    id: 'again',
    targets: ['[data-walkthrough]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'That’s the tour',
    body: 'Your own ceiling and choices come back as they were when you finish. Start the tour again any time from this button.',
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
