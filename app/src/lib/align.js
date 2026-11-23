// LINE UP — asked for as "when we have selected multiple models and click on
// auto align, they align in a line, like one of the edges would be on the same
// line".
//
// AUTO ALIGN decides two things for you:
//   - WHICH WAY the line runs. Sets spread further across than front to back
//     are a row, so it is their back edges, middles or front edges that go on
//     one line; spread further front to back they are a column, and it is the
//     left edges, centres or right edges.
//   - WHICH EDGE, and where. Whichever of the three moves them least, onto the
//     line where most of them already are (the median: the least total
//     movement). Equal sizes all cost the same, and then it is an EDGE that
//     lines up — the back, or the left — which is what was asked for. If the
//     best would put one on another set, an obstruction or off the ceiling,
//     the next best is tried.
//
// The six edges can also be picked by name (the selection's editor), and then
// they behave as a drawing program's Align does: Left puts every left edge on
// the leftmost one, Front every front edge on the frontmost, and a Centre or
// Middle on the middle of the selection.
//
// Directions are the view cube's: Front is +z, Right is +x.
//
// Only the line moves: nothing is spread out or bunched up along it. Rotation
// is kept. Pure, so verify can drive it; the store's alignSelected() applies
// it as one undo step.

import { footprint, overlaps, onGrid, maskBlocks } from './grid.js'

/** The six ways to line up, in the order auto prefers them on a tie. */
export const ALIGN_EDGES = {
  back: { axis: 'z', label: 'Back edges', of: (f) => f.j0, place: (f, v) => v },
  front: { axis: 'z', label: 'Front edges', of: (f) => f.j0 + f.cj, place: (f, v) => v - f.cj },
  middle: { axis: 'z', label: 'Middles', of: (f) => f.j0 + f.cj / 2, place: (f, v) => Math.round(v - f.cj / 2) },
  left: { axis: 'x', label: 'Left edges', of: (f) => f.i0, place: (f, v) => v },
  right: { axis: 'x', label: 'Right edges', of: (f) => f.i0 + f.ci, place: (f, v) => v - f.ci },
  centre: { axis: 'x', label: 'Centres', of: (f) => f.i0 + f.ci / 2, place: (f, v) => Math.round(v - f.ci / 2) },
}

/** For the buttons: the two lines of three, across then front to back. */
export const ALIGN_ROWS = [['left', 'centre', 'right'], ['back', 'middle', 'front']]

/** Which way a selection runs: 'z' edges for a row, 'x' edges for a column. */
export function alignAxisOf(fps) {
  const spread = (k) => {
    const mids = fps.map((f) => (k === 'x' ? f.i0 + f.ci / 2 : f.j0 + f.cj / 2))
    return Math.max(...mids) - Math.min(...mids)
  }
  return spread('x') >= spread('z') ? 'z' : 'x'
}

// The line an edge picked by name goes on: the outermost, or the middle.
const namedLine = (edge, values, fps) => {
  if (edge === 'left' || edge === 'back') return Math.min(...values)
  if (edge === 'right' || edge === 'front') return Math.max(...values)
  const lo = Math.min(...fps.map((f) => (edge === 'centre' ? f.i0 : f.j0)))
  const hi = Math.max(...fps.map((f) => (edge === 'centre' ? f.i0 + f.ci : f.j0 + f.cj)))
  return (lo + hi) / 2
}

// Where most of them are: the median, one of the values themselves.
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)]

/**
 * Line up the items with these ids. `edge` is 'auto' or one of ALIGN_EDGES.
 *
 * Returns { moves: Map(id -> [i, j]), edge, label, moved } — moved 0 when they
 * were already on the line — or { moves: null, why } when it cannot.
 */
export function alignPlacements(items, ids, g, obstructions = [], edge = 'auto') {
  const chosen = new Set(ids)
  const picked = items.filter((i) => chosen.has(i.id))
  if (picked.length < 2) return { moves: null, why: 'select two or more sets to line up' }
  const fps = picked.map((i) => footprint(i, g))
  const others = items.filter((i) => !chosen.has(i.id)).map((i) => footprint(i, g))

  // The candidates, best first.
  let tries
  if (edge === 'auto') {
    const axis = alignAxisOf(fps)
    tries = Object.keys(ALIGN_EDGES)
      .filter((k) => ALIGN_EDGES[k].axis === axis)
      .map((k, order) => {
        const values = fps.map(ALIGN_EDGES[k].of)
        const line = median(values)
        return { edge: k, line, cost: values.reduce((s, v) => s + Math.abs(v - line), 0), order }
      })
      .sort((a, b) => a.cost - b.cost || a.order - b.order)
  } else if (ALIGN_EDGES[edge]) {
    tries = [{ edge, line: namedLine(edge, fps.map(ALIGN_EDGES[edge].of), fps) }]
  } else return { moves: null, why: `no such edge as ${edge}` }

  let why = null
  for (const t of tries) {
    const e = ALIGN_EDGES[t.edge]
    const next = fps.map((f) => (e.axis === 'x'
      ? { ...f, i0: e.place(f, t.line) }
      : { ...f, j0: e.place(f, t.line) }))
    const fault = next.some((f) => !onGrid(f, g)) ? 'it would push one off the ceiling'
      : next.some((f, a) => next.some((h, b) => b > a && overlaps(f, h))) ? 'two of them would land on each other — spread them along the line first'
        : next.some((f) => maskBlocks(f, g, obstructions) || others.some((o) => overlaps(o, f))) ? 'another set or an obstruction is in the way'
          : null
    if (fault) { why ??= fault; continue }
    const moves = new Map()
    let moved = 0
    picked.forEach((it, k) => {
      moves.set(it.id, [next[k].i0, next[k].j0])
      if (next[k].i0 !== fps[k].i0 || next[k].j0 !== fps[k].j0) moved++
    })
    return { moves, edge: t.edge, label: e.label, moved }
  }
  return { moves: null, why }
}

/** What the bar says about it. */
export function alignSaid(r) {
  if (r.why) return `Not lined up: ${r.why}`
  const line = `${r.label.toLowerCase()} on one line`
  return r.moved ? `Lined up ${r.moved} set${r.moved === 1 ? '' : 's'}: ${line}` : `Already lined up — ${line}`
}
