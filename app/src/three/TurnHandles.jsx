// THE TURN HANDLES — Fusion's Move/Copy manipulator, for one pebble or wing.
//
// Asked for: "for the tilting functionality, can u use fusion as a reference
// and implement it ... multidirection tilt". Decided with the user: on the 3D
// ceiling, for one pebble or wing, two tilts and a spin.
//
// What Fusion draws, and so what this draws:
//
//   - A short ARC for each axis, in that axis's colour (X red, Y green, Z
//     blue), with a round HANDLE at its middle. The three arcs make the corner
//     of a sphere round the pivot, on the side facing the camera, so every
//     handle can be reached from wherever the view is.
//   - Grab a handle — or anywhere on its arc — and drag round: the piece
//     turns about that axis. While dragging, the whole circle shows faintly,
//     the angle swept is filled in, and a box beside the handle says the
//     angle, as Fusion's floating "20.0 deg" box does. The other two handles
//     step aside until it is let go.
//   - Drawn over everything (no depth test) and a constant size on screen,
//     whatever the zoom: it is a tool, not part of the ceiling.
//
// Each handle holds ONE of the piece's angles — Tilt X, Tilt Z, Spin — and
// turns about that angle's true axis (pieceAxes in lib/pieceTurns), so the
// boxes under the selection bar and the handles never disagree. Whole
// degrees; Shift snaps to 15°. Tilts stop at ±30°, as the boxes do — and
// sooner where the face would slope more than 30° from the ceiling, the
// piece's own lean and the other tilt counted (lib/pieceTurns heldAngle,
// lib/pieceBase); the angle box says how far it slopes. One drag
// is one undo step (lib/gesture).
//
// IT MAY NOT END UP IN ANYTHING. "When it hits a position where its touching
// another model or hardware, it shows red but the user can still rotate it,
// only if he drops it in a red state, it goes back to the state from where
// user picked it up." While a handle is dragged, where the piece is now is
// tested at every move (lib/turnClash, gathered by three/turnClash). Only
// where it is now: it was swept — a piece taken through a rail stayed red on
// the far side of it, and went back when let go there — until "while holding
// it, i turn it more and now its not hitting, but when i leave it, it will
// still return ... we dont want that". Touching, the piece glows red
// (turnClash in the store) and the angle box says so; let go red, and the
// piece goes back to where the drag began — and the drag leaves no undo step.
// Let go clear, it stays, wherever the drag went on the way. A typed angle is
// not tested.
//
// Mounted INTO the set's own model (a portal into parts.object), at the
// piece's pivot, so it is in the frame the turn is in and follows the set
// wherever it is moved or rotated to.

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useStore } from '../lib/store.js'
import { beginGesture, endGesture } from '../lib/gesture.js'
import { isLeft } from './pointer.js'
import { TURN_KEYS, PIECE_SNAP, pieceTurnAt, withPieceTurn, ringBasis, turnBy, slopeOf, UP } from '../lib/pieceTurns.js'
import { pieceBase } from '../lib/pieceBase.js'
import { clashTest } from './turnClash.js'
import { makeClashAt } from '../lib/turnClash.js'

/** The arcs' radius on screen, in CSS pixels — Fusion's manipulator is about this. */
export const HANDLE_RING_PX = 84
// The rest in units of that radius.
const TUBE = 0.022      // the arc as drawn: about 2 px
const HIT_TUBE = 0.13   // what a press can land on: about 11 px either side
const KNOB = 0.085      // the round handle: about 7 px
const KNOB_HIT = 0.17
// Below this, a ring is seen too nearly edge-on to read an angle off where the
// pointer meets its plane; the drag goes by the pointer's travel along the
// ring instead.
const EDGE_ON = 0.25

const DEG = 180 / Math.PI
/** A piece touching something, mid-drag: the swept angle and the piece go this red. */
export const CLASH_COLOUR = '#e5484d'
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2])

/**
 * A press on a handle lands on the handle, whatever is nearer the camera: it
 * is drawn over everything, so it is picked over everything. Its hits are
 * reported as though at the eye, which puts them first.
 */
function pickedFirst(mesh) {
  if (!mesh || mesh.userData.turnHandle) return
  mesh.userData.turnHandle = true
  mesh.raycast = function raycast(raycaster, hits) {
    const n = hits.length
    THREE.Mesh.prototype.raycast.call(this, raycaster, hits)
    for (let i = n; i < hits.length; i++) hits[i].distance *= 1e-6
  }
}

/** Whether a pointer event is over a turn handle — for the sets, which then let it through. */
export const overTurnHandle = (e) => !!e?.intersections?.some((h) => h.object?.userData?.turnHandle)

/**
 * The quarter of a ring that faces the camera `d` (in the ring's own frame's
 * terms: u, v): where it starts, in degrees from u. Between +u and +v when
 * the camera is on both their sides, and so round.
 */
export function facingStart(d, u, v) {
  const su = d.dot(u) >= 0
  const sv = d.dot(v) >= 0
  return su ? (sv ? 0 : 270) : (sv ? 90 : 180)
}

const overlay = (colour, opacity = 1) => new THREE.MeshBasicMaterial({
  color: colour, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
})

export default function TurnHandles({ item, index, pivot, host, noun = 'Pebble' }) {
  const update = useStore((s) => s.update)
  const controls = useThree((s) => s.controls)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const turn = pieceTurnAt(item.params, index)

  const root = useRef(null)
  const rings = useRef({})       // key -> the ring's group
  const arcs = useRef({})        // key -> its quarter arc and handle, turned to face the camera
  const [hot, setHot] = useState(null)
  // The drag under way — which handle, the turn it started from, how it reads
  // the pointer — and, for drawing, where it was grabbed and how far it has gone.
  const drag = useRef(null)
  const [dragging, setDragging] = useState(null)

  // Made once, shared by the three rings.
  const geo = useMemo(() => ({
    arc: new THREE.TorusGeometry(1, TUBE, 6, 48, Math.PI / 2),
    arcHit: new THREE.TorusGeometry(1, HIT_TUBE, 6, 24, Math.PI / 2),
    circle: new THREE.TorusGeometry(1, TUBE * 0.7, 6, 128),
    knob: new THREE.SphereGeometry(KNOB, 20, 14),
    knobHit: new THREE.SphereGeometry(KNOB_HIT, 10, 8),
    dot: new THREE.SphereGeometry(KNOB * 0.42, 12, 8),
  }), [])
  const mats = useMemo(() => {
    const out = { hidden: overlay('#000000', 0), white: overlay('#ffffff'), clash: overlay(CLASH_COLOUR, 0.3) }
    for (const k of TURN_KEYS) {
      out[k.key] = {
        line: overlay(k.colour),
        hot: overlay(new THREE.Color(k.colour).lerp(new THREE.Color('#ffffff'), 0.3)),
        faint: overlay(k.colour, 0.35),
        sweep: overlay(k.colour, 0.22),
      }
    }
    return out
  }, [])
  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose())
    Object.values(mats).forEach((m) => (m.isMaterial ? m.dispose() : Object.values(m).forEach((x) => x.dispose())))
  }, [geo, mats])

  // Each ring's plane, from the turn as it is — or, mid-drag, as it was when
  // the drag began, so the protractor holds still while the piece turns.
  const from = dragging?.start ?? turn
  const basis = useMemo(() => ringBasis(from), [from.spin, from.tilt]) // eslint-disable-line react-hooks/exhaustive-deps
  const quats = useMemo(() => Object.fromEntries(TURN_KEYS.map(({ key }) => {
    const U = v3(basis[key].u)
    const V = v3(basis[key].v)
    // local x along u, y along v, z the axis
    return [key, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, V, U.clone().cross(V)))]
  })), [basis])

  // Every frame: a constant size on screen, and each arc on the camera's side.
  const tmp = useMemo(() => ({ c: new THREE.Vector3(), s: new THREE.Vector3(), d: new THREE.Vector3(), m: new THREE.Matrix4() }), [])
  useFrame(() => {
    const g = root.current
    if (!g) return
    g.position.copy(pivot.position)
    g.updateWorldMatrix(true, false)
    g.getWorldPosition(tmp.c)
    host.getWorldScale(tmp.s)
    const perPx = camera.isOrthographicCamera
      ? (camera.top - camera.bottom) / camera.zoom / Math.max(1, size.height)
      : (2 * camera.position.distanceTo(tmp.c) * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, size.height)
    g.scale.setScalar((HANDLE_RING_PX * perPx) / Math.max(1e-9, tmp.s.x))
    // Towards the camera from the pivot, in the set's own frame.
    tmp.m.copy(host.matrixWorld).invert()
    if (camera.isOrthographicCamera) camera.getWorldDirection(tmp.d).negate().transformDirection(tmp.m)
    else tmp.d.copy(camera.position).applyMatrix4(tmp.m).sub(pivot.position).normalize()
    for (const { key } of TURN_KEYS) {
      const a = arcs.current[key]
      if (!a) continue
      a.rotation.z = (facingStart(tmp.d, v3(basis[key].u), v3(basis[key].v)) * Math.PI) / 180
    }
  })

  // ---- the drag ----------------------------------------------------------

  /** The pointer's ray, from a window event — the drag goes on off the canvas. */
  const rayAt = (x, y) => {
    const r = gl.domElement.getBoundingClientRect()
    const rc = new THREE.Raycaster()
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera)
    return rc.ray
  }

  /** Where the pointer is round the ring, in radians from u — or, edge-on, by its travel along it. */
  const readAngle = (d, x, y) => {
    if (d.mode === 'plane') {
      const p = new THREE.Vector3()
      if (!rayAt(x, y).intersectPlane(d.plane, p)) return d.last
      p.sub(d.centre)
      return Math.atan2(p.dot(d.v), p.dot(d.u))
    }
    return d.a0 + ((x - d.x0) * d.t2.x + (y - d.y0) * d.t2.y) / HANDLE_RING_PX
  }

  const current = () => useStore.getState().items.find((i) => i.id === item.id)

  const onMove = (ev) => {
    const d = drag.current
    if (!d) return
    const a = readAngle(d, ev.clientX, ev.clientY)
    // Unwrapped: past ±180° round the ring it keeps counting, so a spin can
    // go round more than once in one drag.
    let step = a - d.last
    if (step > Math.PI) step -= 2 * Math.PI
    if (step < -Math.PI) step += 2 * Math.PI
    d.sum += step
    d.last = a
    const snap = !!ev.shiftKey
    const next = turnBy(d.start, d.key, d.sum * DEG, { snap, base: d.base })
    const it = current()
    if (!it) return
    if (next[d.key] !== pieceTurnAt(it.params, index)[d.key]) {
      update(item.id, { params: { pieceTurns: withPieceTurn(it.params.pieceTurns, index, next) } })
    }
    // What the piece has turned by, held and snapped — not where the pointer is.
    const raw = d.start[d.key] + d.sum * DEG
    const turned = d.key === 'spin'
      ? (snap ? Math.round(raw / PIECE_SNAP) * PIECE_SNAP : Math.round(raw)) - d.start.spin
      : next[d.key] - d.start[d.key]
    // Does it touch anything WHERE IT IS NOW? Red while it does, and the
    // drop judged by that alone — not by what it passed through on the way.
    const red = !!d.clashAt?.(d.start[d.key] + turned)
    if (red !== d.red) {
      d.red = red
      useStore.setState({ turnClash: red ? { id: item.id, index } : null })
    }
    setDragging((was) => (was && (was.delta !== turned || was.red !== red) ? { ...was, delta: turned, red } : was))
  }

  const finish = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    // LET GO RED: back where the drag began, and the step it took, gone — as
    // though it had never been dragged.
    if (d.red) {
      const it = current()
      if (it) update(item.id, { params: { pieceTurns: withPieceTurn(it.params.pieceTurns, index, d.start) } }, { undoable: false })
      const s = useStore.getState()
      if (s.undoStack.length > d.depth) useStore.setState({ undoStack: s.undoStack.slice(0, d.depth) })
    }
    if (useStore.getState().turnClash) useStore.setState({ turnClash: null })
    endGesture()
    if (controls) controls.enabled = true
    gl.domElement.style.cursor = ''
    setDragging(null)
  }
  // Heard on the window while a drag is on, so it goes on past the canvas's
  // edge and ends wherever the button is let go.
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
  // Taken down mid-drag (Escape, an undo that removes the set): the camera back, the gesture closed.
  useEffect(() => () => finish(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (key) => (e) => {
    if (!isLeft(e)) return
    e.stopPropagation()
    const ring = rings.current[key]
    if (!ring) return
    ring.updateWorldMatrix(true, false)
    // The ring's plane in the world: its centre, u, v and axis.
    const centre = new THREE.Vector3().setFromMatrixPosition(ring.matrixWorld)
    const rot = new THREE.Matrix3().setFromMatrix4(ring.matrixWorld)
    const u = new THREE.Vector3(1, 0, 0).applyMatrix3(rot).normalize()
    const v = new THREE.Vector3(0, 1, 0).applyMatrix3(rot).normalize()
    const n = u.clone().cross(v).normalize()
    const x = e.nativeEvent?.clientX ?? 0
    const y = e.nativeEvent?.clientY ?? 0
    const d = { key, start: { ...turn }, centre, u, v, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, centre), x0: x, y0: y, sum: 0 }
    d.mode = Math.abs(e.ray.direction.dot(n)) > EDGE_ON ? 'plane' : 'travel'
    // Where the press was round the ring.
    const hit = e.point.clone().sub(centre)
    hit.addScaledVector(n, -hit.dot(n))
    d.a0 = Math.atan2(hit.dot(v), hit.dot(u))
    if (d.mode === 'travel') {
      // Which way along the ring is "more", on screen, at the point pressed.
      const along = n.clone().cross(hit).normalize()
      const a = centre.clone().add(hit).project(camera)
      const b = centre.clone().add(hit).addScaledVector(along, hit.length() * 0.05).project(camera)
      d.t2 = new THREE.Vector2((b.x - a.x) * size.width, -(b.y - a.y) * size.height).normalize()
    }
    d.last = d.mode === 'plane' ? readAngle(d, x, y) : d.a0
    // What it could touch, gathered once for the drag; and how deep the undo
    // history was, so a drop in red can leave it as it found it.
    const clash = clashTest({ scene, host, pivot, item, start: d.start })
    d.clashAt = clash && makeClashAt(clash, d.start, d.key)
    d.red = false
    d.depth = useStore.getState().undoStack.length
    // the piece's face as it hangs, for holding its slope from the ceiling
    d.base = pieceBase(item, index) ?? UP
    drag.current = d
    beginGesture()
    if (controls) controls.enabled = false
    gl.domElement.style.cursor = 'grabbing'
    setHot(null)
    setDragging({ key, start: d.start, a0: d.a0, delta: 0 })
  }

  const hover = (key) => ({
    onPointerOver: (e) => { e.stopPropagation(); if (drag.current) return; setHot(key); gl.domElement.style.cursor = 'grab' },
    onPointerOut: () => { if (drag.current) return; setHot((h) => (h === key ? null : h)); gl.domElement.style.cursor = '' },
  })

  return createPortal(
    <group ref={root} name="turn handles" userData={{ turnHandles: { id: item.id, index } }}>
      {TURN_KEYS.map((k) => {
        const mine = dragging?.key === k.key
        if (dragging && !mine) return null
        const m = mats[k.key]
        const lit = mine || hot === k.key
        return (
          <group key={k.key} ref={(g) => { rings.current[k.key] = g }} quaternion={quats[k.key]}>
            {mine ? (
              <>
                {/* The whole circle, faintly; the angle swept, filled; the handle where the piece has got to. */}
                <mesh geometry={geo.circle} material={m.faint} renderOrder={1000} />
                {Math.abs(dragging.delta) > 0.01 && (
                  <Sweep from={dragging.a0} by={(dragging.delta * Math.PI) / 180} material={dragging.red ? mats.clash : m.sweep} />
                )}
                <group rotation={[0, 0, dragging.a0 + (dragging.delta * Math.PI) / 180]}>
                  <mesh position={[1, 0, 0]} geometry={geo.knob} material={m.hot} renderOrder={1002} scale={1.3} />
                  <mesh position={[1, 0, 0]} geometry={geo.dot} material={mats.white} renderOrder={1003} scale={1.3} />
                  <Html position={[1, 0, 0]} zIndexRange={[19, 0]} style={{ pointerEvents: 'none' }}>
                    <div
                      data-turn-angle={k.key}
                      data-turn-clash={dragging.red ? '' : undefined}
                      className={'ml-3 -mt-7 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shadow-md '
                        + (dragging.red ? 'border-danger bg-danger text-on-accent' : 'border-line bg-surface text-txt')}
                    >
                      <span style={{ color: dragging.red ? undefined : k.colour }}>{k.label}</span>{' '}
                      {turn[k.key]}°
                      {k.key !== 'spin' && (
                        <span data-turn-slope className="ml-1.5 font-medium opacity-75">
                          · {Math.round(slopeOf(turn, pieceBase(item, index) ?? UP))}° from the ceiling
                        </span>
                      )}
                      {dragging.red && <span className="ml-1.5 font-medium">· touching — let go and it goes back</span>}
                    </div>
                  </Html>
                </group>
              </>
            ) : (
              <group ref={(g) => { arcs.current[k.key] = g }}>
                <mesh geometry={geo.arc} material={lit ? m.hot : m.line} renderOrder={1000} />
                <mesh
                  ref={pickedFirst} geometry={geo.arcHit} material={mats.hidden}
                  onPointerDown={onDown(k.key)} {...hover(k.key)}
                />
                <group rotation={[0, 0, Math.PI / 4]}>
                  <mesh position={[1, 0, 0]} geometry={geo.knob} material={lit ? m.hot : m.line} renderOrder={1002} scale={lit ? 1.3 : 1} />
                  <mesh position={[1, 0, 0]} geometry={geo.dot} material={mats.white} renderOrder={1003} scale={lit ? 1.3 : 1} />
                  <mesh
                    ref={pickedFirst} position={[1, 0, 0]} geometry={geo.knobHit} material={mats.hidden}
                    userData={{ turnKnob: k.key }}
                    onPointerDown={onDown(k.key)} {...hover(k.key)}
                  />
                </group>
              </group>
            )}
          </group>
        )
      })}
      {!dragging && hot && (
        <Html center zIndexRange={[19, 0]} style={{ pointerEvents: 'none' }}>
          <div data-turn-hint style={{ marginTop: -2 * HANDLE_RING_PX - 24 }} className="whitespace-nowrap rounded-full bg-surface/95 px-2 py-0.5 text-[10px] text-txt-2 shadow-sm">
            Drag to {hot === 'spin' ? 'spin' : 'tilt'} {noun.toLowerCase()} {index + 1} · Shift snaps to {PIECE_SNAP}°
          </div>
        </Html>
      )}
    </group>,
    host,
  )
}

/** The angle swept so far, filled: a slice of a disc from `from` through `by` radians. */
function Sweep({ from, by, material }) {
  const g = useMemo(() => new THREE.CircleGeometry(
    1, Math.max(4, Math.ceil(Math.abs(by) / 0.05)), by < 0 ? from + by : from, Math.abs(by),
  ), [from, by])
  useEffect(() => () => g.dispose(), [g])
  return <mesh geometry={g} material={material} renderOrder={999} />
}
