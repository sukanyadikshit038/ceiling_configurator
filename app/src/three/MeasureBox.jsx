// MEASURE: a dotted box round what is selected, with its length and breadth.
//
// "we will select single or multiple models and then click on measure and it
// will construct a kind of box around it with dotted line and that box will
// have length and breadth". It replaced the clear gaps from one selected set to
// its neighbours (Dimensions, which went).
//
// On while Measure is, and only with something selected: the box follows the
// selection — one set, several, a group — and goes with it. Not in Preview
// (the client's view), nor while a piece is being turned with the handles.
//
// A BOX, not a rectangle on the ceiling: drawn flat on the ceiling plane, a
// cloud hanging half a metre below it looked crossed out rather than boxed. So
// its top is the ceiling and its bottom the lowest thing selected — measured
// off the scene as drawn (lowestPoint), since what hangs lowest is each
// product's own business — and the sets sit inside it. The length and breadth
// are the products' true plan size (lib/measure.js, selectionBox, which knows
// no three.js), said on the bottom edges. Depth testing off, so the far edges
// show through, as the old dimensions did over the sets.

import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useStore } from '../lib/store.js'
import { selectionBox } from '../lib/measure.js'

const LINE = '#ffd24a'
// the dashes a deeper amber, to read on the white background as well as the grey
const DASH = '#d99a0b'

/** "Length 3600 mm" — the side, said in the app's millimetres. */
export const measureLabel = (side, mm) => `${side} ${mm} mm`

function Label({ position, children, ...rest }) {
  return (
    <Html position={position} center zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
      <div
        // dimmed with the rest while the editor is open — see index.css
        data-scene-label
        {...rest}
        className="select-none whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
        style={{ background: 'rgba(14,17,22,0.86)', color: LINE, border: `1px solid ${LINE}55` }}
      >
        {children}
      </div>
    </Html>
  )
}

/**
 * The lowest point of the sets `ids`, as drawn: what is visible of each, by its
 * meshes' boxes — not a set's invisible pick box (fully transparent), which
 * reaches a little past it. Null when none of them is in the scene yet.
 */
const unseen = (m) => [].concat(m.material).every((x) => !x || x.visible === false || (x.transparent && x.opacity <= 0.01))
function lowestPoint(scene, ids) {
  const want = new Set(ids)
  const box = new THREE.Box3()
  const part = new THREE.Box3()
  scene.updateMatrixWorld()
  scene.traverse((o) => {
    if (o.userData?.setId == null || !want.has(o.userData.setId)) return
    o.traverseVisible((m) => {
      if (!m.isMesh || !m.geometry || unseen(m)) return
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      part.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)
      box.union(part)
    })
  })
  return box.isEmpty() ? null : box.min.y
}

export default function MeasureBox({ g }) {
  const scene = useThree((s) => s.scene)
  const items = useStore((s) => s.items)
  const selectedIds = useStore((s) => s.selectedIds)
  const on = useStore((s) => s.showMeasures)
  const preview = useStore((s) => s.preview)
  // Turning one piece with the handles (TurnHandles) is about that piece: the
  // box steps aside, as the edit chip does, and comes back on Done.
  const turning = useStore((s) => s.turnPick != null)

  const box = useMemo(() => (on && selectedIds.length ? selectionBox(items, selectedIds, g) : null), [on, items, selectedIds, g])

  // How low the box reaches: read off the scene at once when the selection or
  // the sets change, and then a few times a second while it is up — a model
  // still loading — redrawn only when it moves by a millimetre or more.
  const [low, setLow] = useState(null)
  const tick = useMemo(() => ({ n: 0 }), [])
  const measureLow = () => {
    const y = box ? lowestPoint(scene, selectedIds) : null
    const next = y == null ? null : Math.min(y, g.y - 0.012)
    setLow((was) => ((next == null) !== (was == null) || (next != null && Math.abs(next - was) >= 0.001) ? next : was))
  }
  useLayoutEffect(measureLow, [box, scene, selectedIds, g.y]) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(() => {
    if (!box || tick.n++ % 12) return
    measureLow()
  })

  // The dotted lines: the box's twelve edges, each dashed along its own length.
  const top = g.y - 0.012
  const bottom = low ?? top
  const line = useMemo(() => {
    if (!box) return null
    const c = [
      [box.minX, box.minZ], [box.maxX, box.minZ], [box.maxX, box.maxZ], [box.minX, box.maxZ],
    ]
    const pts = []
    for (let k = 0; k < 4; k++) {
      const [x1, z1] = c[k]
      const [x2, z2] = c[(k + 1) % 4]
      pts.push(x1, bottom, z1, x2, bottom, z2) // the bottom
      if (bottom < top - 0.001) {
        pts.push(x1, top, z1, x2, top, z2) // the top, at the ceiling
        pts.push(x1, top, z1, x1, bottom, z1) // an upright
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    const mat = new THREE.LineDashedMaterial({ color: DASH, dashSize: 0.08, gapSize: 0.06, depthTest: false, transparent: true })
    const lines = new THREE.LineSegments(geo, mat)
    lines.computeLineDistances()
    lines.renderOrder = 10
    lines.raycast = () => {}
    lines.userData.measureBox = true
    return lines
  }, [box, top, bottom])
  useEffect(() => () => { line?.geometry.dispose(); line?.material.dispose() }, [line])

  if (!box || !line || preview || turning) return null
  // the figures on the bottom edges, where the eye is from the room
  const y = bottom
  const midX = (box.minX + box.maxX) / 2
  const midZ = (box.minZ + box.maxZ) / 2
  // each figure on the side it measures: along x on the front edge, along z
  // on the right one
  const along = (side) => (side.axis === 'x' ? [midX, y, box.maxZ] : [box.maxX, y, midZ])
  return (
    <group>
      <primitive object={line} />
      <Label position={along(box.length)} data-measure-length={box.length.mm}>{measureLabel('Length', box.length.mm)}</Label>
      <Label position={along(box.breadth)} data-measure-breadth={box.breadth.mm}>{measureLabel('Breadth', box.breadth.mm)}</Label>
    </group>
  )
}
