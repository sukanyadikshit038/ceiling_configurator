// The ceiling as a DXF for AutoCAD: a 2D reflected ceiling plan, to scale, in
// millimetres.
//
// Asked for as "we want to make a dxf export button for autocad". Decided with
// the user:
//   - a 2D PLAN, not a 3D model — what a ceiling layout in AutoCAD is;
//   - every tile, fin, cloud and Fly wing outlined on its own, a label on each
//     set, and the ceiling zone's outline. No BOM table;
//   - drawn the way the FLOOR PLAN is, looking down through the ceiling, so it
//     lies straight over the architect's drawing. That is the mirror of the PNG
//     sheet, which is the view from below;
//   - a layer per product.
//
// THE OUTLINES ARE THE SCENE'S. They are taken off the meshes the 3D view
// draws, not worked out again from the parameters: a "1200" hexagon is 1046
// across the flats, a Fly's wings sit where its file puts them, and a second
// geometry would be a second opinion about where things are. Each set's root
// group carries its id (`userData.setId`), and its parts are the meshes
// already tagged for the BOM highlight and the pickers — see PART_TAG.
//
// DXF R12 (AC1009), the plainest flavour: no handles, no object dictionaries,
// and every AutoCAD since 1992 opens it, as does every other CAD program. Its
// one cost is that it cannot SAY millimetres — the units header came later —
// so the menu says it instead. A drafter in millimetres inserts it 1:1.
//
// The top of this file is pure — the hull, the mapping, the drawing, the text —
// and is checked without a browser. Only `downloadDxf` needs the page.

import * as THREE from 'three'
import { useStore } from './store.js'
import { footprint, footprintCentre } from './grid.js'
import { convexHull, simplifyRing } from './hull.js'
import { itemLabel } from './itemLabel.js'
import { shownType } from './pebblePresets.js'
import { sheetFilename } from './sheet.js'

// ---------------------------------------------------------------------------
// layers
// ---------------------------------------------------------------------------

/**
 * One layer per product, plus the zone and the labels — each its own AutoCAD
 * colour (ACI), so a drafter can switch a product off or pick it out.
 */
export const DXF_LAYERS = [
  { name: 'ZONE', colour: 8 },
  { name: 'TILES', colour: 5 },
  { name: 'BAFFLES', colour: 3 },
  { name: 'CLOUDS', colour: 6 },
  { name: 'FLY', colour: 30 },
  { name: 'PEBBLE', colour: 4 },
  { name: 'LABELS', colour: 7 },
]

/** The layer a set's outlines go on. */
export const LAYER_OF = { tiles: 'TILES', baffles: 'BAFFLES', clouds: 'CLOUDS', fly: 'FLY', pebble: 'PEBBLE' }

/**
 * Which meshes of a set are its PARTS — what gets outlined — and how they are
 * counted. Everything else under the set is hardware: rods, wires, clamps,
 * the tile grid. Each tag is set where the mesh is made:
 *   tileFace    lib/tiles.js, one mesh per tile
 *   finBlade    lib/baffle.js and lib/modelFins.js, the fin and not its wires
 *   cloudPanel  lib/clouds.js, the panel and its cap — one cloud
 *   flyWing     lib/fly.js, one mesh per wing
 *   pebblePanel lib/pebble.js, a pebble's skins, band and face — one pebble,
 *               by the `pebbleIndex` the loader gives them
 */
export const PART_TAG = { tiles: 'tileFace', baffles: 'finBlade', clouds: 'cloudPanel', fly: 'flyWing', pebble: 'pebblePanel' }
const partKey = {
  tiles: (m) => m.id,
  baffles: (m) => m.userData.finIndex,
  clouds: () => 'cloud',
  fly: (m) => m.id,
  pebble: (m) => m.userData.pebbleIndex,
}

// ---------------------------------------------------------------------------
// plan geometry
// ---------------------------------------------------------------------------

// The hull and the ring tidying live in lib/hull.js now, which the Pebble
// reads too; exported from here as they always were.
export { convexHull, simplifyRing }

/** The area centroid of a closed ring. */
export function ringCentroid(ring) {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % ring.length]
    const k = x0 * y1 - x1 * y0
    a += k
    cx += (x0 + x1) * k
    cy += (y0 + y1) * k
  }
  if (Math.abs(a) < 1e-12) {
    return [ring.reduce((s, q) => s + q[0], 0) / ring.length, ring.reduce((s, q) => s + q[1], 0) / ring.length]
  }
  return [cx / (3 * a), cy / (3 * a)]
}

/**
 * World metres to the drawing's millimetres, the way the floor plan is drawn:
 * x to the right, and the room's -z UP the sheet — looking down through the
 * ceiling, not up at it. The ceiling zone's near-left corner is 0,0, so the
 * zone runs from 0,0 to its width and depth and nothing is negative.
 */
export const toPlanMm = (x, z, c) => [(x - c.minX) * 1000, (c.maxZ - z) * 1000]

// How far a point may sit off a straight side before it counts as a corner.
const SIMPLIFY_M = 0.0002

// Hull of one mesh's vertices in its SET'S frame, before the set's own
// translation — cached by geometry and by the mesh's turn and scale within the
// set, because a 4 x 4 tile block is sixteen copies of one geometry at one
// orientation, and its hull is the same sixteen times over.
const hullCache = new WeakMap()
function meshHullInSet(mesh, setInverse) {
  const rel = new THREE.Matrix4().multiplyMatrices(setInverse, mesh.matrixWorld)
  const e = rel.elements
  const pos = mesh.geometry?.attributes?.position
  if (!pos) return []
  const key = [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => e[i].toFixed(6)).join(',') + `|${pos.version}`
  let byTurn = hullCache.get(mesh.geometry)
  if (!byTurn) hullCache.set(mesh.geometry, (byTurn = new Map()))
  let hull = byTurn.get(key)
  if (!hull) {
    const pts = new Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      pts[i] = [e[0] * x + e[4] * y + e[8] * z, e[2] * x + e[6] * y + e[10] * z]
    }
    hull = convexHull(pts)
    byTurn.set(key, hull)
  }
  return hull.map(([x, z]) => [x + e[12], z + e[14]])
}

// Drawn, all the way up to the set — a part hidden for a focus view is not on
// the ceiling.
function shown(o, root) {
  for (let n = o; n && n !== root; n = n.parent) if (!n.visible) return false
  return root.visible
}

/**
 * Every part of one set as an outline in the plan, in world metres (x, z).
 *
 * The parts' hulls are taken in the set's own frame and turned into the world
 * by the set's transform. That is exact because a set only ever turns about
 * the vertical, so where a point lands in plan does not depend on its height.
 */
export function setOutlines(root, type) {
  const tag = PART_TAG[type]
  if (!tag) return []
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  const parts = new Map()
  root.traverse((o) => {
    if (!o.isMesh || !o.userData?.[tag] || !shown(o, root)) return
    const k = partKey[type](o)
    if (!parts.has(k)) parts.set(k, [])
    parts.get(k).push(...meshHullInSet(o, inv))
  })
  const v = new THREE.Vector3()
  const out = []
  for (const pts of parts.values()) {
    const ring = simplifyRing(convexHull(pts), SIMPLIFY_M)
    if (ring.length < 3) continue
    out.push(ring.map(([x, z]) => {
      v.set(x, 0, z).applyMatrix4(root.matrixWorld)
      return [v.x, v.z]
    }))
  }
  return out
}

/** A set's roots in the scene, by id — see the `setId` on each Set component. */
export function setRoots(scene) {
  const roots = new Map()
  scene.traverse((o) => { if (o.userData?.setId != null) roots.set(o.userData.setId, o) })
  return roots
}

// ---------------------------------------------------------------------------
// the drawing
// ---------------------------------------------------------------------------

/**
 * What the label on a set says: the same name and code as the chip that shows
 * over it on hover (lib/itemLabel), so the drawing and the screen agree.
 */
export function labelLines(item) {
  const { name, code, more } = itemLabel(item)
  return [name, code ? `${code}${more ? ` +${more}` : ''}` : null].filter(Boolean)
}

/**
 * The label's height in millimetres: a tenth of the set's short side, cut down
 * so the longest line fits across it, and never smaller than 25 mm or bigger
 * than 150 — readable on a plot at 1:50 without swamping a big set.
 */
export function labelHeight(wMm, dMm, lines) {
  const chars = Math.max(1, ...lines.map((l) => l.length))
  const h = Math.min(Math.min(wMm, dMm) * 0.1, (wMm * 0.9) / (chars * 0.8))
  return Math.round(Math.min(150, Math.max(25, h)))
}

/**
 * The whole plan as data: the zone's outline, each set's parts, a label each.
 *
 * `roots` maps a set's id to its group in the scene. A set the scene has not
 * drawn yet — its model still loading — is drawn as its footprint and counted
 * in `boxed`, so the file never silently leaves a set out.
 */
export function planDrawing(items, room, g, roots) {
  const c = room.ceiling
  const polylines = []
  const circles = []
  const texts = []
  let boxed = 0

  const W = (c.maxX - c.minX) * 1000
  const D = (c.maxZ - c.minZ) * 1000
  polylines.push({ layer: 'ZONE', pts: [[0, 0], [W, 0], [W, D], [0, D]] })

  for (const item of items) {
    // On the FLY layer for a Fly design, though drawn by the Pebble's code.
    const layer = LAYER_OF[shownType(item)]
    if (!layer) continue
    const root = roots?.get(item.id)
    const rings = root ? setOutlines(root, item.type) : []

    if (rings.length) {
      for (const ring of rings) {
        const mm = ring.map(([x, z]) => toPlanMm(x, z, c))
        // A round cloud is a CIRCLE in CAD — one entity a drafter can snap to
        // the centre of, not a sixty-sided polygon.
        if (item.type === 'clouds' && item.params?.shape === 'circle') {
          const [cx, cy] = ringCentroid(mm)
          const r = Math.max(...mm.map(([x, y]) => Math.hypot(x - cx, y - cy)))
          circles.push({ layer, c: [cx, cy], r })
        } else {
          polylines.push({ layer, pts: mm })
        }
      }
    } else {
      // Not drawn yet: its footprint, so it is at least where it is.
      const fp = footprint(item, g)
      const x0 = g.originX + fp.i0 * g.pitch
      const z0 = g.originZ + fp.j0 * g.pitch
      const x1 = x0 + fp.ci * g.pitch
      const z1 = z0 + fp.cj * g.pitch
      polylines.push({ layer, pts: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => toPlanMm(x, z, c)) })
      boxed++
    }

    // The label, centred on the set.
    const fp = footprint(item, g)
    const [cx, , cz] = footprintCentre(fp, g)
    const lines = labelLines(item).map(asciiText)
    if (!lines.length) continue
    const h = labelHeight(fp.ci * g.pitch * 1000, fp.cj * g.pitch * 1000, lines)
    const [x, y] = toPlanMm(cx, cz, c)
    const step = h * 1.5
    lines.forEach((text, i) => {
      texts.push({ layer: 'LABELS', at: [x, y + ((lines.length - 1) / 2 - i) * step], h, text })
    })
  }

  return { polylines, circles, texts, extent: { w: W, d: D }, boxed }
}

/**
 * Text the way AutoCAD's plain fonts can draw it. The app's own × and · are
 * not in txt.shx, so they are written as x and a dash; anything else outside
 * ASCII goes as AutoCAD's \U+XXXX escape rather than in a code page the file
 * would have to declare.
 */
export function asciiText(s) {
  return String(s)
    .replace(/\s*×\s*/g, ' x ')
    .replace(/\s*·\s*/g, ' - ')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/[^ -~]/g, (ch) => `\\U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
}

// ---------------------------------------------------------------------------
// the file
// ---------------------------------------------------------------------------

/** A number as DXF wants it: plain decimal, no exponent, no -0. */
export function dxfNumber(n) {
  const v = Math.round(n * 1000) / 1000
  if (Object.is(v, -0) || v === 0) return '0.0'
  const s = v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0')
  return s
}

/**
 * The drawing as a DXF R12 file. Pairs of lines — a group code, then its value
 * — in the four parts every reader expects: HEADER, TABLES, ENTITIES, EOF.
 */
export function dxfText(drawing) {
  const out = []
  const pair = (code, value) => { out.push(String(code).padStart(3, ' '), String(value)) }
  const num = (code, v) => pair(code, dxfNumber(v))

  const { w, d } = drawing.extent
  // What the drawing covers, for the extents and the view it opens at: the
  // zone, and anything hung beyond it.
  let minX = 0; let minY = 0; let maxX = w; let maxY = d
  const grow = ([x, y], r = 0) => {
    minX = Math.min(minX, x - r); minY = Math.min(minY, y - r)
    maxX = Math.max(maxX, x + r); maxY = Math.max(maxY, y + r)
  }
  for (const p of drawing.polylines) p.pts.forEach((q) => grow(q))
  for (const c of drawing.circles) grow(c.c, c.r)

  // ---- header
  pair(0, 'SECTION'); pair(2, 'HEADER')
  pair(9, '$ACADVER'); pair(1, 'AC1009')
  pair(9, '$INSBASE'); num(10, 0); num(20, 0); num(30, 0)
  pair(9, '$EXTMIN'); num(10, minX); num(20, minY); num(30, 0)
  pair(9, '$EXTMAX'); num(10, maxX); num(20, maxY); num(30, 0)
  pair(9, '$LIMMIN'); num(10, minX); num(20, minY)
  pair(9, '$LIMMAX'); num(10, maxX); num(20, maxY)
  pair(0, 'ENDSEC')

  // ---- tables
  pair(0, 'SECTION'); pair(2, 'TABLES')
  // The view it opens at: the whole drawing with a margin, in a window of a
  // screen's proportions — so a long, shallow ceiling fits across as well as
  // up, and nobody has to ZOOM E to find it.
  const SCREEN = 1.6
  const viewH = Math.max(maxY - minY, (maxX - minX) / SCREEN) * 1.1 || 1000
  pair(0, 'TABLE'); pair(2, 'VPORT'); pair(70, 1)
  pair(0, 'VPORT'); pair(2, '*ACTIVE'); pair(70, 0)
  num(10, 0); num(20, 0); num(11, 1); num(21, 1)
  num(12, (minX + maxX) / 2); num(22, (minY + maxY) / 2)
  num(13, 0); num(23, 0); num(14, 10); num(24, 10); num(15, 10); num(25, 10)
  num(16, 0); num(26, 0); num(36, 1); num(17, 0); num(27, 0); num(37, 0)
  num(40, viewH); num(41, SCREEN); num(42, 50); num(43, 0); num(44, 0); num(50, 0); num(51, 0)
  pair(71, 0); pair(72, 1000); pair(73, 1); pair(74, 3); pair(75, 0); pair(76, 0); pair(77, 0); pair(78, 0)
  pair(0, 'ENDTAB')

  pair(0, 'TABLE'); pair(2, 'LTYPE'); pair(70, 1)
  pair(0, 'LTYPE'); pair(2, 'CONTINUOUS'); pair(70, 0); pair(3, 'Solid line'); pair(72, 65); pair(73, 0); num(40, 0)
  pair(0, 'ENDTAB')

  const layers = [{ name: '0', colour: 7 }, ...DXF_LAYERS]
  pair(0, 'TABLE'); pair(2, 'LAYER'); pair(70, layers.length)
  for (const l of layers) {
    pair(0, 'LAYER'); pair(2, l.name); pair(70, 0); pair(62, l.colour); pair(6, 'CONTINUOUS')
  }
  pair(0, 'ENDTAB')

  pair(0, 'TABLE'); pair(2, 'STYLE'); pair(70, 1)
  pair(0, 'STYLE'); pair(2, 'STANDARD'); pair(70, 0); num(40, 0); num(41, 1); num(50, 0); pair(71, 0)
  num(42, 2.5); pair(3, 'txt'); pair(4, '')
  pair(0, 'ENDTAB')
  pair(0, 'ENDSEC')

  // ---- entities
  pair(0, 'SECTION'); pair(2, 'ENTITIES')
  for (const p of drawing.polylines) {
    // a closed 2D polyline: the header, a vertex per corner, the end
    pair(0, 'POLYLINE'); pair(8, p.layer); pair(66, 1); num(10, 0); num(20, 0); num(30, 0); pair(70, 1)
    for (const [x, y] of p.pts) {
      pair(0, 'VERTEX'); pair(8, p.layer); num(10, x); num(20, y); num(30, 0)
    }
    pair(0, 'SEQEND'); pair(8, p.layer)
  }
  for (const c of drawing.circles) {
    pair(0, 'CIRCLE'); pair(8, c.layer); num(10, c.c[0]); num(20, c.c[1]); num(30, 0); num(40, c.r)
  }
  for (const t of drawing.texts) {
    // centred on its point both ways: 72 = centre, 73 = middle, at 11/21
    pair(0, 'TEXT'); pair(8, t.layer)
    num(10, t.at[0]); num(20, t.at[1]); num(30, 0); num(40, t.h); pair(1, t.text)
    pair(7, 'STANDARD'); pair(72, 1); num(11, t.at[0]); num(21, t.at[1]); num(31, 0); pair(73, 2)
  }
  pair(0, 'ENDSEC')
  pair(0, 'EOF')
  return out.join('\r\n') + '\r\n'
}

// ---------------------------------------------------------------------------
// the download
// ---------------------------------------------------------------------------

// Set by the scene, which owns it. Null while there is no canvas.
let planScene = null
export const registerPlanScene = (fn) => {
  planScene = fn
  return () => { if (planScene === fn) planScene = null }
}

/** The scene, for the other exports that read it — lib/sketchup.js. */
export const currentPlanScene = () => planScene?.() ?? null

/**
 * The whole job: read the outlines off the scene, write the file, hand it to
 * the browser. Resolves to the filename and how many sets went in as boxes.
 */
export async function downloadDxf() {
  if (!planScene) throw new Error('the 3D view is not ready yet')
  const s = useStore.getState()
  const room = s.room()
  const drawing = planDrawing(s.items, room, s.grid(), setRoots(planScene()))
  const blob = new Blob([dxfText(drawing)], { type: 'application/dxf' })
  const name = sheetFilename(room, new Date(), 'dxf')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return { name, boxed: drawing.boxed }
}
