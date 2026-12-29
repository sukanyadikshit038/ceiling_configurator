// TIPS, NOW AND THEN, while the app is in use. Asked for: "when we are using
// the app, their should also be tips popping up on random. There will be two
// types of tips, one will be general tips, second will be product specific
// tips which will show according to what products are they on."
//
// What is here is the words and the rules, plain, so the tests can ask them:
// - which tip comes next (pickTip): the product's own more often than not
//   (PRODUCT_SHARE), one not seen yet first — a pool starts again once every
//   tip in it has been seen;
// - when (nextDelay): the first a while after arriving, then every few
//   minutes, each wait drawn at random within its range;
// - on or off, and what has been seen, kept in the browser.
// ui/TipPopup shows them, only while nothing else is going on; the light bulb
// in the top bar turns them on and off.
//
// Every tip says something the app really does, in a line or two.

import { create } from 'zustand'
import { useStore } from './store.js'
import { useWalkthrough } from './walkthrough.js'
import { auth } from './auth.js'
import { PAINT_OFFERED } from './catalog.js'

export const GENERAL_TIPS = Object.freeze([
  { id: 'g-keys', text: 'Select a set, then R turns it a quarter, D duplicates it, and Delete removes it.' },
  { id: 'g-pan', text: 'Hold Space and drag to pan the 3D view. Scroll to zoom in on the point under the pointer.' },
  { id: 'g-copy', text: 'Ctrl+C copies the selected set; then click the ceiling to place the copy.' },
  { id: 'g-nudge', text: 'The arrow keys nudge the selected set; Esc lets it go.' },
  { id: 'g-undo', text: 'Ctrl+Z undoes any change, and Ctrl+R or Ctrl+Shift+Z redoes it.' },
  { id: 'g-marquee', text: 'Drag a box around several sets to select them. Click Group to move them as one.' },
  { id: 'g-cube', text: 'The view cube turns the view to any side, and Home brings it back to eye level.' },
  { id: 'g-ortho', text: 'Ortho takes the perspective away, so sizes stay true however far away they are.' },
  { id: 'g-measure', text: 'Select one or more models and press Measure: a dotted box round them, with its length and breadth.' },
  { id: 'g-preview', text: 'Preview slides the controls away and stops sets taking clicks: the ceiling, clear, to show a client.' },
  { id: 'g-walls', text: 'Walls puts the room round the ceiling: the floor, and the walls facing you.' },
  { id: 'g-cleanup', text: 'Arrange lines the sets up in neat rows, evenly spaced. Undo puts them back.' },
  { id: 'g-link', text: 'Copy link makes a link that reopens this ceiling, just as it is.' },
  { id: 'g-download', text: 'Download gives the plan to scale with its bill of materials: an image, a DXF for AutoCAD, or a 3D model for 3ds Max.' },
  { id: 'g-draft', text: 'Save draft keeps the ceiling in your account, to come back to.' },
  { id: 'g-edges', text: 'Drag the arrows on the ceiling’s edges to make it bigger or smaller.' },
  { id: 'g-swatch', text: 'Hover any colour or print swatch to see it bigger.' },
  { id: 'g-edit', text: 'Hover a set and press Edit to open its editor. Zoom into view there frames it.' },
  // only while the bucket is there (PAINT_OFFERED)
  ...(PAINT_OFFERED ? [{ id: 'g-paint', text: 'The bucket under Ortho paints a finish straight onto whatever you click.' }] : []),
  { id: 'g-reset', text: 'Reset settings clears the form’s answers, and Undo beside it brings them back.' },
  { id: 'g-tour', text: 'Walkthrough, in the top bar, tours the whole app, building a baffle set as it goes.' },
  { id: 'g-background', text: 'The Background swatches change what is behind the ceiling; the setting-out grid follows.' },
])

export const PRODUCT_TIPS = Object.freeze({
  baffles: Object.freeze([
    { id: 'b-types', text: 'VMT baffles come in Wood Classic veneers; the Blade in 44 solid PET colours.' },
    { id: 'b-pattern', text: 'Tapered and Flow baffles can alternate, every other fin mirrored: that is the Pattern question.' },
    { id: 'b-height', text: 'The baffle height is picked for you from the length. Change it any time.' },
    { id: 'b-fill', text: 'Fill rest of the ceiling lays baffle sets a fin’s spacing apart, so every gap stays the same.' },
    { id: 'b-drop', text: 'A deep fin cannot hang closer to the slab than its own clamps; Suspension height says how close.' },
    { id: 'b-direction', text: 'Direction turns the baffle sets across the ceiling: Vertical or Horizontal.' },
    { id: 'b-bom', text: 'A baffle set’s editor has its own Schedule / BOM tab: its fins and their total length.' },
    { id: 'b-ruler', text: 'The product view rules the suspension beside the baffle set as you set it.' },
  ]),
  tiles: Object.freeze([
    { id: 't-series', text: 'The VMT Print Series is Arte, Wood Classics, Wood Perforations and Nest; Arte has collections of its own.' },
    { id: 't-fill', text: 'Answer every field and the whole ceiling is tiled with it, around anything already up. Fill the ceiling again lays a changed form.' },
    { id: 't-turn', text: 'Print rotation is in the editor: click a tile, then the pencil. Any quarter on 600 × 600, end for end on 600 × 1200.' },
    { id: 't-grid', text: 'Tiles sit in a 15 mm or 24 mm Exposed T Grid, or a 15 mm Shadow Line Grid, in a colour you choose.' },
    { id: 't-editor', text: 'A placed block’s editor changes its print; nothing else about it moves.' },
    { id: 't-detail', text: 'View in detail on the Print Series shows every tile face, big.' },
    { id: 't-set', text: 'The tiles of one fill are one set: deleting one takes them all, and Undo brings them back.' },
  ]),
  clouds: Object.freeze([
    { id: 'c-shapes', text: 'Clouds come circle, hexagon, square or triangle, each in three sizes.' },
    { id: 'c-series', text: 'Geometric Clouds are printed: four designs in four colourways. View in detail shows them all.' },
    { id: 'c-textiles', text: 'Designer Textiles go colour first: a colour family, then the colour, then the weave.' },
    { id: 'c-drop', text: 'A cloud hangs anywhere from 50 to 1500 mm below the slab.' },
    { id: 'c-fill', text: 'Fill whole ceiling lays clouds edge to edge, wall to wall. Undo brings back what was there.' },
    { id: 'c-turn', text: 'A turned cloud takes more room. Rotate is refused if it would cross a neighbour, and says why.' },
    { id: 'c-colour', text: 'A cloud with no colour chosen starts in CL-01 Blue.' },
  ]),
  fly: Object.freeze([
    { id: 'f-statement', text: 'Statement Solution designs dress a Fly in textures. View in detail shows each from below.' },
    { id: 'f-shades', text: 'Fly comes in ten Designer Textile shades, in the same FB3 fabric as our baffles and clouds.' },
    { id: 'f-wings', text: PAINT_OFFERED ? 'Once placed, any wing can have its own fabric: in the Fly’s editor, or with the paint bucket.' : 'Once placed, any wing can have its own fabric, in the Fly’s editor.' },
    { id: 'f-felt', text: 'A Fly’s wings overlap, so it holds more felt than the rectangle it sits in.' },
    { id: 'f-keep', text: 'A placed Statement Solution design keeps its textures. Move it, turn it, or swap it for another design.' },
  ]),
  pebble: Object.freeze([
    { id: 'p-make', text: 'A Pebble is eight pebbles on two rails, hung from four fixings.' },
    { id: 'p-statement', text: 'Statement Solution designs dress all eight pebbles. View in detail shows each from below.' },
    { id: 'p-own', text: 'Once placed, any pebble can have a colour of its own.' },
    { id: 'p-shades', text: 'A Pebble comes in the same ten Designer Textile shades as a Fly.' },
  ]),
})

/** What a product's tips are headed with. */
export const PRODUCT_TIP_LABEL = Object.freeze({
  baffles: 'Baffles tip', tiles: 'Ceiling tiles tip', clouds: 'Clouds tip', fly: 'Fly tip', pebble: 'Pebble tip',
})

/** How often a tip is the product's own, where it has any. */
export const PRODUCT_SHARE = 0.6

/**
 * The next tip: `{ tip, kind, label, pool }`. `seen`, the ids already shown;
 * a tip not among them first, and if every tip of the pool has been seen, any
 * of it (`pool` says which, for the seen list to start again).
 */
export function pickTip(product, seen = [], rand = Math.random) {
  const own = PRODUCT_TIPS[product] ?? []
  const kind = own.length && rand() < PRODUCT_SHARE ? 'product' : 'general'
  const pool = kind === 'product' ? own : GENERAL_TIPS
  const was = new Set(seen)
  const fresh = pool.filter((t) => !was.has(t.id))
  const from = fresh.length ? fresh : pool
  const tip = from[Math.min(from.length - 1, Math.floor(rand() * from.length))]
  return { tip, kind, label: kind === 'product' ? PRODUCT_TIP_LABEL[product] : 'Tip', pool: pool.map((t) => t.id), restarted: !fresh.length }
}

/** The waits, in milliseconds: the first after arriving; then between tips. */
export const FIRST_TIP_MS = [40000, 75000]
export const TIP_EVERY_MS = [150000, 270000]
/** A tip due while something else is going on waits this long and looks again. */
export const TIP_RETRY_MS = 10000
/** How long a tip stays up, if nobody is pointing at it: 22 s ("keep the
 * tips for longer, like 7 seconds longer" — it was 15). */
export const TIP_SHOWN_MS = 22000

/**
 * Is something else going on, so a tip would be in the way: the product
 * screen, the sign-in box, an editor, Isolate, Preview, a drag, the
 * walkthrough — or, on a page, the tab out of sight or any modal dialog up (a
 * viewer, the table picker).
 */
export function tipsBusy(s = useStore.getState()) {
  if (s.landing || s.signIn || s.editId != null || s.focusId != null || s.focusAsk || s.preview || s.dragFrom) return true
  // nor in front of the door: nobody signed in yet
  if (auth().status !== 'in') return true
  if (useWalkthrough.getState().open) return true
  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    if (document.hidden) return true
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true
  }
  return false
}

/** A wait drawn at random from [min, max]. */
export const nextDelay = ([min, max], rand = Math.random) => Math.round(min + rand() * (max - min))

// ---- kept in the browser: on or off, and what has been seen
const OFF_KEY = 'univ.tips.off'
const SEEN_KEY = 'univ.tips.seen'
const store = () => (typeof localStorage !== 'undefined' ? localStorage : null)

export function readTipsOn() {
  try { return store()?.getItem(OFF_KEY) !== '1' } catch { return true }
}
export function writeTipsOn(on) {
  try { if (on) store()?.removeItem(OFF_KEY); else store()?.setItem(OFF_KEY, '1') } catch { /* private mode */ }
}
export function readSeen() {
  try {
    const v = JSON.parse(store()?.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch { return [] }
}
/** Mark a picked tip seen; a pool seen through starts again with this one. */
export function markSeen(picked) {
  const seen = picked.restarted ? readSeen().filter((id) => !picked.pool.includes(id)) : readSeen()
  if (!seen.includes(picked.tip.id)) seen.push(picked.tip.id)
  try { store()?.setItem(SEEN_KEY, JSON.stringify(seen)) } catch { /* private mode */ }
  return seen
}

/**
 * On or off, and the tip showing (`{ tip, kind, label }` or null). `ask` is a
 * request to show one now — the light bulb turning tips on — which TipPopup
 * answers.
 */
export const useTips = create((set) => ({
  on: readTipsOn(),
  shown: null,
  ask: 0,
  setOn: (on) => { writeTipsOn(on); set((s) => ({ on, shown: on ? s.shown : null, ask: on ? s.ask + 1 : s.ask })) },
  show: (shown) => set({ shown }),
  hide: () => set({ shown: null }),
}))
