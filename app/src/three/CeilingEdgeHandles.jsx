// THE CEILING'S EDGE ARROWS — drag an edge of the ceiling to grow or shrink it.
//
// Asked for: "we should be able to increase decrease the size of the ceiling
// through arrows on the edge of the ceiling. it shouldnt decrease further if
// it there is a model in ur decreasing path".
//
// One two-headed arrow just outside the middle of each of the ceiling's four
// edges, lying in the ceiling's plane. Grab one and drag along it: the edge
// follows the pointer, in 100 mm steps — whole tiles for the near two while
// tiles are up, so the tiles they move stay in line (edgeStepOf in the store)
// — with the new width or length beside
// it, and the strip it will add (or take away) shaded. Let go, and the ceiling
// is that size — one undo step.
//
// IT STOPS AT A SET. Coming in, the edge goes no further than the nearest
// set's footprint on that side (ceilingEdgeRange in the store), and says so —
// "stopped at a product" — rather than dropping what it would cross, as the
// Width and Length boxes do. Nor past the zone's own 3-30 m.
//
// The zone stays centred, so a resize moves the camera by the half it shifts
// everything, and what was not dragged stays put on screen: the far edge, and
// every set. See resizeCeilingEdge for the near edges' sets.
//
// Drawn over everything and a constant size on screen, like the turn handles;
// hidden in Preview, and from the downloaded plan (planHide).

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useStore } from '../lib/store.js'
import { MASK_M } from '../lib/grid.js'
import { isLeft } from './pointer.js'

/**
 * The arrows' length on screen, in CSS pixels. 22 — "make them to 40 percent
 * of their current size", from 56. The grab ball round each (EDGE_GRAB) is
 * kept about as big as it was, so a smaller arrow is no harder to catch.
 */
export const EDGE_ARROW_PX = 22
/** The grab ball's radius, in arrow lengths: 1.2 x 22 px either side, about the old 0.5 x 56. */
const EDGE_GRAB = 1.2

/** The four edges: which way is out, and which dimension each one changes. */
export const CEILING_EDGES = [
  { edge: 'x+', dir: [1, 0, 0], dim: 'Width' },
  { edge: 'x-', dir: [-1, 0, 0], dim: 'Width' },
  { edge: 'z+', dir: [0, 0, 1], dim: 'Length' },
  { edge: 'z-', dir: [0, 0, -1], dim: 'Length' },
]

const ACCENT = '#d9534a'
const HOT = '#b8322a'

/**
 * A two-headed arrow one unit long, along x: a FLAT one with a little body.
 *
 * Three goes. Flat in the ceiling's plane, it was a sliver from the usual view,
 * which looks up at the ceiling at a low angle. Round — a shaft and two cones —
 * it read from anywhere, but as a barrel: "can we not have barrel arrows, kind
 * of flatten it a little?". So the arrow's outline, as an icon draws it, given
 * a thickness of a seventh of its length (ARROW_BODY): an arrow from below,
 * and still something from the side.
 */
export const ARROW_BODY = 0.14
function arrowGeometry() {
  const s = new THREE.Shape()
  const pts = [[-0.5, 0], [-0.22, 0.26], [-0.22, 0.09], [0.22, 0.09], [0.22, 0.26], [0.5, 0], [0.22, -0.26], [0.22, -0.09], [-0.22, -0.09], [-0.22, -0.26]]
  s.moveTo(...pts[0])
  for (const p of pts.slice(1)) s.lineTo(...p)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: ARROW_BODY, bevelEnabled: false })
  // Out of the shape's plane into the ceiling's, the body centred on it.
  g.translate(0, 0, -ARROW_BODY / 2)
  g.rotateX(Math.PI / 2)
  return g
}

/** A press on an arrow lands on it, whatever is nearer: it is drawn over everything. */
function pickedFirst(mesh) {
  if (!mesh || mesh.userData.edgeHandle) return
  mesh.userData.edgeHandle = true
  mesh.raycast = function raycast(raycaster, hits) {
    const n = hits.length
    THREE.Mesh.prototype.raycast.call(this, raycaster, hits)
    for (let k = n; k < hits.length; k++) hits[k].distance = 0
  }
}

export default function CeilingEdgeHandles({ g }) {
  const preview = useStore((s) => s.preview)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const controls = useThree((s) => s.controls)
  // The grab area: a ball round the arrow, so it can be caught from any angle.
  const geo = useMemo(() => ({ arrow: arrowGeometry(), hit: new THREE.SphereGeometry(EDGE_GRAB, 16, 12) }), [])
  const mats = useMemo(() => ({
    idle: new THREE.MeshBasicMaterial({ color: ACCENT, depthTest: false, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    hot: new THREE.MeshBasicMaterial({ color: HOT, depthTest: false, side: THREE.DoubleSide }),
    hit: new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
    grow: new THREE.MeshBasicMaterial({ color: '#3a9a5b', depthTest: false, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
    shrink: new THREE.MeshBasicMaterial({ color: ACCENT, depthTest: false, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
  }), [])
  useEffect(() => () => { geo.arrow.dispose(); geo.hit.dispose(); Object.values(mats).forEach((m) => m.dispose()) }, [geo, mats])

  const [hot, setHot] = useState(null)
  const [dragging, setDragging] = useState(null)
  const drag = useRef(null)
  const groups = useRef({})

  const W = g.cols * g.pitch
  const L = g.rows * g.pitch
  // Where each edge's middle is, and the arrow just outside it.
  const mid = (e) => [e.dir[0] * (W / 2), g.y - 0.004, e.dir[2] * (L / 2)]

  // Every frame: a constant size on screen, standing off the edge.
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const e of CEILING_EDGES) {
      const grp = groups.current[e.edge]
      if (!grp) continue
      const d = drag.current?.edge === e.edge ? drag.current.delta : 0
      const [x, y, z] = mid(e)
      tmp.set(x + e.dir[0] * d, y, z + e.dir[2] * d)
      const perPx = camera.isOrthographicCamera
        ? (camera.top - camera.bottom) / camera.zoom / Math.max(1, size.height)
        : (2 * camera.position.distanceTo(tmp) * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, size.height)
      const s = EDGE_ARROW_PX * perPx
      grp.scale.setScalar(s)
      // Out by about its grab ball, so the ball does not reach onto the ceiling.
      grp.position.set(tmp.x + e.dir[0] * s * 1.3, y, tmp.z + e.dir[2] * s * 1.3)
    }
  })

  // ---- the drag ----------------------------------------------------------
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -g.y), [g.y])
  const pointAt = (x, y) => {
    const r = gl.domElement.getBoundingClientRect()
    const rc = new THREE.Raycaster()
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera)
    const p = new THREE.Vector3()
    return rc.ray.intersectPlane(plane, p) ? p : null
  }

  const onMove = (ev) => {
    const d = drag.current
    if (!d) return
    const p = pointAt(ev.clientX, ev.clientY)
    if (!p) return
    const along = (p.x - d.start.x) * d.dir[0] + (p.z - d.start.z) * d.dir[2]
    // the edge's own step (ceilingEdgeRange): whole tiles for a near edge while tiles are up
    const step = d.range.step ?? MASK_M
    const want = Math.round(along / step) * step
    const delta = +Math.min(d.range.hi, Math.max(d.range.lo, want)).toFixed(3)
    // Stopped by a set, not by the zone's own limit: say so.
    const blocked = want < d.range.lo && d.range.byItem
    if (delta !== d.delta || blocked !== d.blocked) {
      d.delta = delta
      d.blocked = blocked
      setDragging({ edge: d.edge, delta, blocked })
    }
  }

  const finish = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    if (controls) controls.enabled = true
    gl.domElement.style.cursor = ''
    setDragging(null)
    if (!d.delta) return
    const r = useStore.getState().resizeCeilingEdge(d.edge, d.delta)
    if (!r.ok) return
    // The zone re-centred: everything moved half the change, the other way
    // from the edge. The camera follows, so what was not dragged stays put.
    const v = new THREE.Vector3(d.dir[0], 0, d.dir[2]).multiplyScalar(-r.delta / 2)
    camera.position.add(v)
    if (controls?.target) { controls.target.add(v); controls.update?.() }
  }

  useEffect(() => {
    if (!dragging) return undefined
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('blur', finish)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('blur', finish)
    }
  }, [dragging != null]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (drag.current) { drag.current = null; if (controls) controls.enabled = true } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (e) => (ev) => {
    if (!isLeft(ev)) return
    ev.stopPropagation()
    const start = ev.ray.intersectPlane(plane, new THREE.Vector3()) ?? ev.point.clone()
    const range = useStore.getState().ceilingEdgeRange(e.edge)
    drag.current = { edge: e.edge, dir: e.dir, start, range, delta: 0, blocked: false }
    if (controls) controls.enabled = false
    gl.domElement.style.cursor = 'grabbing'
    setHot(null)
    setDragging({ edge: e.edge, delta: 0, blocked: false })
  }

  if (preview) return null

  return (
    <group name="ceiling edge handles" userData={{ planHide: true }}>
      {CEILING_EDGES.map((e) => {
        const mine = dragging?.edge === e.edge
        if (dragging && !mine) return null
        const lit = mine || hot === e.edge
        const [x, y, z] = mid(e)
        const delta = mine ? dragging.delta : 0
        const alongX = e.dir[0] !== 0
        // The strip the change adds (or takes away), between the edge as it is and where it is going.
        const strip = mine && delta !== 0
          ? {
              pos: [x + e.dir[0] * (delta / 2), y - 0.001, z + e.dir[2] * (delta / 2)],
              args: alongX ? [Math.abs(delta), L] : [W, Math.abs(delta)],
            }
          : null
        const now = Math.round(((alongX ? W : L) + delta) * 1000)
        return (
          <group key={e.edge}>
            {strip && (
              <mesh position={strip.pos} rotation={[Math.PI / 2, 0, 0]} renderOrder={998} material={delta > 0 ? mats.grow : mats.shrink}>
                <planeGeometry args={strip.args} />
              </mesh>
            )}
            <group
              ref={(grp) => { groups.current[e.edge] = grp }}
              rotation={[0, alongX ? 0 : Math.PI / 2, 0]}
              userData={{ ceilingEdge: e.edge }}
            >
              <mesh geometry={geo.arrow} material={lit ? mats.hot : mats.idle} renderOrder={1000} />
              <mesh
                geometry={geo.hit}
                material={mats.hit}
                ref={pickedFirst}
                onPointerDown={onDown(e)}
                onPointerOver={(ev) => { ev.stopPropagation(); if (drag.current) return; setHot(e.edge); gl.domElement.style.cursor = 'grab' }}
                onPointerOut={() => { if (drag.current) return; setHot((h) => (h === e.edge ? null : h)); gl.domElement.style.cursor = '' }}
              />
              {(mine || hot === e.edge) && (
                <Html position={[0, 0, 0]} zIndexRange={[19, 0]} style={{ pointerEvents: 'none' }}>
                  <div
                    data-ceiling-edge-label={e.edge}
                    data-ceiling-edge-blocked={mine && dragging.blocked ? '' : undefined}
                    className={'ml-4 -mt-3 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shadow-md '
                      + (mine && dragging.blocked ? 'border-danger bg-danger text-on-accent' : 'border-line bg-surface text-txt')}
                  >
                    {e.dim} {now} mm
                    {mine && dragging.blocked && <span className="ml-1.5 font-medium">· stopped at a product</span>}
                    {!mine && <span className="ml-1.5 font-normal text-txt-3">drag to resize</span>}
                  </div>
                </Html>
              )}
            </group>
          </group>
        )
      })}
    </group>
  )
}
