// WHAT THE APP SHOWS AT EACH STEP OF THE WALKTHROUGH, and the user's own work
// kept safe meanwhile. See lib/walkthrough for the steps.
//
// SET ASIDE, PUT BACK. The tour builds an example on the ceiling — a VMT
// baffle run — so the user's own ceiling, form, selection, tool, undo history
// and the rest are taken out of the store as it starts (setAside) and put back
// exactly as they were when it ends, however it ends (putBack). The session
// kept in the browser is held meanwhile (holdSession), so a reload mid-tour
// brings back the user's ceiling, not the example.
//
// A STEP'S STAGE is reached from wherever the tour was — Next or Back alike —
// so each is said whole: how many of the example's answers are given, whether
// the run is on the ceiling, selected, hovered, open in its editor. stageTo()
// puts the store there; stageDom() then does what only the page can (open a
// question's section, View in detail, the editor's Schedule tab), once React
// has drawn the store's state.

import { useStore, emptyParamsFor } from './store.js'
import { holdSession } from './session.js'
import { keepView, restoreView } from './viewKeep.js'
import { BAFFLE_ANSWERS } from './walkthrough.js'

/**
 * Everything the tour may change, kept as it was. Not `viewFrame`: it is a
 * request to frame some sets, and putting an old one back would be asking
 * again — the camera is kept and put back itself (lib/viewKeep).
 */
export const SET_ASIDE_KEYS = Object.freeze([
  'items', 'obstructions', 'groups', 'brush', 'brushResets',
  // the ceiling zone itself: the tour has one of its own (showTourCeiling)
  'ceilingOverride', '_room', '_roomKey', 'previewHold',
  'selectedIds', 'selectedId', 'selectedFin', 'pressHeld', 'turnPick',
  'tool', 'marquee', 'editId', 'editAnchor', 'editZoom',
  'focusId', 'focusAsk', 'focusSolo', 'hoverId', 'hoverHeld',
  'undoStack', 'redoStack', 'redoFrom', 'clipboard', 'paint', 'paintMode',
  'bomHighlight', 'pebblePick', 'turnClash', 'showMeasures', 'preview',
])

let aside = null
let view = null // the camera, as the user had it
let applied = -1 // how many of the example's answers the brush holds
let demoId = null

/** Take the user's work out of the way. Once; a second call keeps the first. */
export function setAside() {
  if (aside) return
  holdSession(true)
  const s = useStore.getState()
  aside = Object.fromEntries(SET_ASIDE_KEYS.filter((k) => k in s).map((k) => [k, s[k]]))
  view = keepView()
  applied = -1
  demoId = null
  // a clear ceiling to build the example on, no history to undo into
  useStore.setState({
    items: [], groups: [],
    selectedIds: [], selectedId: null, selectedFin: null,
    undoStack: [], redoStack: [], redoFrom: null,
    editId: null, focusId: null, hoverId: null, hoverHeld: false, preview: false,
  })
  // and a ceiling of its own — "create a false ceiling and use it for
  // walkthrough": the one a fresh session opens on, nothing marked on it,
  // whatever the user's is. Gone again in putBack.
  useStore.getState().showTourCeiling()
}

/** Put the user's work back, exactly as it was. */
export function putBack() {
  if (!aside) return
  closeViewer()
  const s = useStore.getState()
  if (s.editId != null) s.closeEditor()
  useStore.setState({
    ...aside,
    // a new form key, so the sidebar's questions open where the user's brush
    // is waiting rather than where the example's was
    brushResets: Math.max(aside.brushResets ?? 0, s.brushResets ?? 0) + 1,
    // an editor open before the tour opens again where it was, without
    // zooming the view to its set a second time
    editZoom: false,
    // the user's own ceiling back, and the camera NOT re-framed to it: it is
    // put back where the user had it, just below
    viewHeld: true,
  })
  aside = null
  applied = -1
  demoId = null
  // the camera too, where the user had it — after the example's framing
  restoreView(view)
  view = null
  holdSession(false)
}

export const isSetAside = () => !!aside

/** The example's brush: a fresh baffle brush with the first `n` answers given. */
function answerUpTo(n) {
  if (applied === n && useStore.getState().brush.type === 'baffles') return
  useStore.setState((s) => ({ brush: { type: 'baffles', params: emptyParamsFor('baffles') }, brushResets: (s.brushResets ?? 0) + 1 }))
  for (const a of BAFFLE_ANSWERS.slice(0, n)) useStore.getState().setBrush(a)
  applied = n
}

/** The example run, placed in the middle of the ceiling (once) and in view. */
function placeDemo() {
  const s = useStore.getState()
  if (demoId && s.items.some((i) => i.id === demoId)) return demoId
  const g = s.grid()
  demoId = s.placeAt(Math.round(g.cols / 2), Math.round(g.rows / 2))
  if (demoId) useStore.getState().frameSets?.([demoId])
  return demoId
}

/** A page to act on (not in the tests, where there is none, or a stand-in). */
const page = () => typeof document !== 'undefined' && typeof document.querySelector === 'function'

/** View in detail, shut — the finish viewer has no store state, only its Done button. */
function closeViewer() {
  if (!page()) return
  document.querySelector('[data-finish-viewer] [data-finish-done]')?.click()
}

/** Put the store where a step's `stage` says. */
export function stageTo(stage = {}) {
  if (!aside) return
  const want = { answers: BAFFLE_ANSWERS.length, ...stage }
  if (!want.viewer) closeViewer()
  let s = useStore.getState()
  if (!want.editor && s.editId != null) s.closeEditor()
  if (!want.hover && (s.hoverId != null || s.hoverHeld)) useStore.setState({ hoverId: null, hoverHeld: false })

  answerUpTo(want.answers)
  // the product view held out on its own step, and let go on every other
  if (useStore.getState().previewHold !== !!want.productView) useStore.setState({ previewHold: !!want.productView })

  if (want.items) placeDemo()
  else if (useStore.getState().items.length) {
    // off the ceiling again, going back: straight out, as it went in — the
    // history is the tour's own and is put back whole at the end
    useStore.setState({ items: [], groups: [], selectedIds: [], selectedId: null, undoStack: [], redoStack: [] })
    demoId = null
  }

  s = useStore.getState()
  if (want.tool && s.tool !== want.tool) s.setTool(want.tool)
  if (!want.tool && !want.items && s.tool === 'place') s.setTool('select')
  if (want.items && demoId) {
    if (want.select || want.editor) {
      if (!(s.selectedIds.length === 1 && s.selectedIds[0] === demoId)) s.select(demoId)
    } else if (s.selectedIds.length) s.select(null)
  }
  if (want.hover && demoId) useStore.getState().hover(demoId, { hold: true })
  if (want.editor && demoId && useStore.getState().editId !== demoId) useStore.getState().openEditor(demoId)
}

/** Then what only the page can: a question's section opened, View in detail, the Schedule tab. */
export function stageDom(stage = {}) {
  if (!page()) return
  if (stage.field) {
    const el = document.querySelector(`[data-steps] [data-step="${stage.field}"]`)
    if (el && el.dataset.stepOpen !== 'true') el.querySelector('[data-step-header]')?.click()
  }
  if (stage.viewer && !document.querySelector('[data-finish-viewer]')) {
    document.querySelector('[data-steps] [data-finish-detail="baffles"]')?.click()
  }
  if (stage.editor) {
    const tab = document.getElementById(stage.editor === 'schedule' ? 'edit-tab-schedule' : 'edit-tab-edit')
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click()
  }
}
