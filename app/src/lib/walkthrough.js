// THE WALKTHROUGH: a guided tour, started from its button in the top bar.
// Asked for: "make a walkthrough, there will be a button and then on clicking
// on that button walkthrough will start" — and then: "use a product, lets say
// baffle and use that for walkthrough, go through its fields and all the
// options and stuff, then edit modal too and all."
//
// So it BUILDS ONE: a VMT baffle run, answered, placed on the ceiling, opened
// in its editor, then saved. The user's own ceiling and form are set aside
// while it runs and put back as they were when it ends (lib/walkthroughStage).
// Started from the button, and once by itself for a new account (App).
//
// SHORTENED by the walkthrough review (24 December 2026): ten cards, the
// review's own words; what the other 23 cards said is now hover help on the
// controls themselves. See WALKTHROUGH_STEPS.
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
 *
 * TEN CARDS, from the walkthrough review ("Ceiling Configurator — walkthrough
 * content", its right-hand column, decided with the user as the tour, with
 * the rest of its wording moved onto the controls as hover help): Welcome, the
 * eight numbered steps, and You're ready. It was 33, a card for every baffle
 * question and every corner of the screen; those words are now tooltips where
 * the thing they describe is (the fields' help, the buttons' titles).
 *
 * - `n`: the step's number, 1 to 8, shown as "Step n of 8"; Welcome and the
 *   last card have none.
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
    title: 'Welcome — Let’s get started',
    body: 'Let’s build your acoustic ceiling. Use Next or Back to move, Esc to exit. Your current design is automatically stored for your next visit.',
  },
  {
    id: 'product',
    n: 1,
    targets: ['[data-product-switcher]'],
    place: 'bottom',
    stage: { answers: 0 },
    title: 'Choose product',
    body: 'Select a ceiling product. (This tour uses Baffles.)',
  },
  {
    id: 'ceiling',
    n: 2,
    targets: ['[data-tour="ceiling"]'],
    place: 'right',
    stage: { answers: 0 },
    title: 'Set your ceiling zone',
    body: 'Enter the width and length of the area to design. The room size stays the same.',
  },
  {
    id: 'type',
    n: 3,
    targets: field('Baffle type'),
    place: 'right',
    stage: { answers: 1, field: 'Baffle type' },
    title: 'Choose the baffle type',
    // The review's "VMT Wrap" and "Color Core" are the two types the list
    // offers, named here as the list names them.
    body: 'VMT Baffles: Wood Classic prints on all exposed sides. Blade: available in 44 solid PET shades.',
  },
  {
    id: 'options',
    n: 4,
    targets: ['[data-tour="form"]'],
    place: 'right',
    stage: { answers: ALL },
    title: 'Complete all the options',
    body: 'Choose shape, size, spacing, finish and suspension height.',
  },
  {
    id: 'place',
    n: 5,
    targets: ['[data-tour="tool"]'],
    place: 'right',
    stage: { answers: ALL, tool: 'place' },
    title: 'Place the baffle set',
    body: 'Click the ceiling to place your baffle set. Press Esc to finish.',
  },
  {
    id: 'edit',
    n: 6,
    targets: ['[data-edit-chip]'],
    place: 'bottom',
    stage: { answers: ALL, items: true, hover: true },
    title: 'Edit',
    body: 'Hover over a set and select Edit to change, rotate, duplicate or delete it.',
  },
  {
    id: 'bom',
    n: 7,
    targets: ['[data-edit-modal] [role="tabpanel"]'],
    place: 'right',
    stage: { answers: ALL, items: true, editor: 'schedule' },
    title: 'Review BOM',
    body: 'Open Schedule / BOM to check materials, quantities and total baffle length.',
  },
  {
    id: 'keep',
    n: 8,
    targets: ['[data-save-draft]', '[data-copy-link]', '[data-download]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'Save and download',
    // The review lists "an image, DXF or SketchUp model"; SketchUp is not
    // offered (SHOW_SKETCHUP), 3ds Max is.
    body: 'Save your draft, share a link, or download an image, a DXF or a 3ds Max model.',
  },
  {
    id: 'again',
    targets: ['[data-walkthrough]'],
    place: 'bottom',
    stage: { answers: ALL, items: true },
    title: 'You’re ready',
    body: 'Replay this tour anytime from Walkthrough. Your own design comes back as you left it.',
  },
])

/** How many steps are numbered: "Step n of" this. */
export const WALKTHROUGH_NUMBERED = WALKTHROUGH_STEPS.filter((x) => x.n).length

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
