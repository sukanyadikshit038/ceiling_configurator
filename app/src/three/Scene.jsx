import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, GizmoHelper, GizmoViewcube } from '@react-three/drei'
// three.js's own controls: a pinch zooms toward the fingers (pointerOrbit.js)
import { OrbitControls } from './OrbitControls.jsx'
import * as THREE from 'three'
import { setMaxAnisotropy } from '../lib/gpu.js'
import Room from './Room.jsx'
import ProceduralRoom from './ProceduralRoom.jsx'
import CeilingGrid from './CeilingGrid.jsx'
import BaffleSet from './BaffleSet.jsx'
import TileSet from './TileSet.jsx'
import CloudSet from './CloudSet.jsx'
import FlySet from './FlySet.jsx'
import PebbleSet from './PebbleSet.jsx'
import MeasureBox from './MeasureBox.jsx'
import CeilingEdgeHandles from './CeilingEdgeHandles.jsx'
import CutawayRoom from './CutawayRoom.jsx'
import ScaleFigure from './ScaleFigure.jsx'
import { SHOW_SCALE_FIGURE } from '../lib/scaleFigure.js'
import { useStore, useAccent } from '../lib/store.js'
import { gridOf, footprint, footprintCentre } from '../lib/grid.js'
import {
  viewsFor, homeView, frameView, cameraGoal, cubeGoal, shellHidden, HOME_VIEW, CUBE_FACES, quarterTurn, tiltTurn,
  CAMERA_FOV, orthoZoomFor, distanceForZoom, lensOf, swingStep, ORTHO_STANDOFF,
} from '../lib/views.js'
import { registerPlanShot, shootPlan } from '../lib/sheet.js'
import { registerPlanScene } from '../lib/dxf.js'
import { registerViewKeeper } from '../lib/viewKeep.js'
import PaintButton from '../ui/PaintButton.jsx'
import { PAINT_OFFERED } from '../lib/catalog.js'
import ProductSwitcher from '../ui/ProductSwitcher.jsx'
import BuildPreview from '../ui/BuildPreview.jsx'
import PresetCarousel from '../ui/PresetCarousel.jsx'
import PresetShooter from './PresetShooter.jsx'
import Spotlight, { CubeClearsMarks } from './Spotlight.jsx'
import { isLeft } from './pointer.js'

/**
 * Eases the camera to the requested preset, then stops steering it.
 *
 * `autoRotate` is held off here. It was the turntable — the top bar's Spin —
 * and was owned here because it and the rig write the same camera every frame
 * and would otherwise fight. Spin went with "remove spin button", so the
 * controls never turn the camera by themselves.
 */
function CameraRig({ goal, room }) {
  const { camera, controls } = useThree()
  const size = useThree((st) => st.size)
  const want = useRef(null)
  const views = useMemo(() => viewsFor(room), [room])

  // A new goal every time one is asked for — `goal.n` counts them — so clicking
  // the face you are already looking from still brings the camera back to it.
  // No direction is Home: the eye-level preset, slid across to the sets'
  // average centre (see homeView).
  //
  // The sets are READ when Home is asked for, not watched: placing, moving or
  // undoing a set must not swing the camera. Only a press of Home, or a new
  // ceiling (the room's own change, which re-frames anyway), looks again —
  // except a ceiling resized by dragging its edge, which has just moved the
  // camera itself (CeilingEdgeHandles) and asks, once, for the view to stay.
  const lastGoal = useRef(goal)
  useEffect(() => {
    const newGoal = lastGoal.current !== goal
    lastGoal.current = goal
    if (!newGoal && useStore.getState().viewHeld) {
      useStore.setState({ viewHeld: false })
      return
    }
    // A QUARTER TURN from the cube's arrows: round what the camera looks at,
    // as far away as it is — see quarterTurn. On from where a turn under way
    // is going, so two quick clicks are half a turn rather than a quarter and
    // a bit.
    if (goal.turn && controls) {
      const target = controls.target.clone()
      const on = want.current?.turn
      const from = on
        ? new THREE.Vector3(...on.pos).sub(new THREE.Vector3(...on.target))
        : camera.position.clone().sub(target)
      // round the vertical (the top arrow), or over the top (the side one)
      const next = new THREE.Vector3(...(goal.tilt ? tiltTurn(from.toArray(), goal.turn) : quarterTurn(from.toArray(), goal.turn)))
      want.current = { turn: { target: target.toArray(), pos: target.clone().add(next).toArray(), distance: next.length() } }
      return
    }
    if (goal.dir) { want.current = { dir: goal.dir }; return }
    const g = gridOf(room)
    const centres = useStore.getState().items.map((it) => footprintCentre(footprint(it, g), g))
    want.current = { preset: centres.length ? homeView(room, centres) : views[HOME_VIEW] }
  }, [goal, views]) // eslint-disable-line react-hooks/exhaustive-deps

  // ZOOM INTO VIEW, from the editor: the sets asked for, framed from where
  // the camera already looks, in the part of the view the editor leaves free
  // — see frameView. Measured off the scene (each set's group carries its
  // id), so it is the sets as drawn, rods and all, whatever the product.
  const viewFrame = useStore((s) => s.viewFrame)
  const scene = useThree((st) => st.scene)
  const gl = useThree((st) => st.gl)
  useEffect(() => {
    if (!viewFrame || !controls) return
    const box = new THREE.Box3()
    scene.traverse((o) => { if (viewFrame.ids.includes(o.userData?.setId)) box.expandByObject(o) })
    if (box.isEmpty()) return
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const dir = camera.position.clone().sub(controls.target).normalize()
    // The free part of the view: the wider side of the editor, if it leaves
    // a useful one; else all of it.
    const c = gl.domElement.getBoundingClientRect()
    const m = document.querySelector('[data-edit-modal]')?.getBoundingClientRect()
    let free = { x: 0, w: 1 }
    if (m && c.width > 0) {
      const left = Math.max(0, Math.min(m.left, c.right) - c.left)
      const right = Math.max(0, c.right - Math.max(m.right, c.left))
      const side = left >= right ? [c.left, c.left + left] : [c.right - right, c.right]
      const w = (side[1] - side[0]) / c.width
      if (w >= 0.3) free = { x: (((side[0] + side[1]) / 2 - c.left) / c.width) * 2 - 1, w }
    }
    const f = frameView({
      centre: sphere.center.toArray(), radius: Math.max(sphere.radius, 0.05), dir: dir.toArray(),
      lens: lensOf(camera, size), free,
    })
    want.current = { preset: { pos: f.pos, target: f.target } }
  }, [viewFrame]) // eslint-disable-line react-hooks/exhaustive-deps

  // Grabbing the camera mid-move hands it over. Without this the rig went on
  // pulling the view toward its goal under a drag until it arrived — and a drag
  // that starts on the cube is exactly how the cube is turned by hand.
  useEffect(() => {
    if (!controls) return undefined
    const letGo = () => { want.current = null }
    controls.addEventListener('start', letGo)
    return () => controls.removeEventListener('start', letGo)
  }, [controls])

  useFrame(() => {
    if (!controls) return
    const w = want.current
    if (!w) {
      controls.autoRotate = false
      // AN ORTHOGRAPHIC CAMERA STANDS WELL BACK (ORTHO_STANDOFF), wherever
      // anything put it: along the same line of sight, so the picture is
      // unchanged and nothing in the room is ever behind its own plane.
      if (camera.isOrthographicCamera) {
        const off = camera.position.clone().sub(controls.target)
        if (off.lengthSq() > 0 && Math.abs(off.length() - ORTHO_STANDOFF) > 0.01) {
          camera.position.copy(controls.target).addScaledVector(off.normalize(), ORTHO_STANDOFF)
          controls.update()
        }
      }
      return
    }
    controls.autoRotate = false
    // Framed through the perspective camera's lens whichever is live; an
    // orthographic camera then eases its ZOOM to show what the perspective one
    // would from the goal's distance, since moving it closer changes nothing.
    const lens = lensOf(camera, size)
    const easeZoom = (distance) => {
      if (!camera.isOrthographicCamera) return true
      const z = orthoZoomFor(distance, size.height)
      camera.zoom += (z - camera.zoom) * 0.12
      camera.updateProjectionMatrix()
      return Math.abs(z - camera.zoom) / z < 0.005
    }

    if (w.preset) {
      // Recomputed per frame so the framing uses the live aspect — the panel
      // widths and the window can both change while the camera is still moving.
      const goalPos = new THREE.Vector3(...cameraGoal(w.preset, lens))
      const goalTarget = new THREE.Vector3(...w.preset.target)
      const goalDistance = goalPos.distanceTo(goalTarget)
      // an orthographic camera looks along the same line, from its standoff
      if (camera.isOrthographicCamera) {
        goalPos.sub(goalTarget).setLength(ORTHO_STANDOFF).add(goalTarget)
      }
      camera.position.lerp(goalPos, 0.12)
      controls.target.lerp(goalTarget, 0.12)
      const zoomed = easeZoom(goalDistance)
      controls.update()
      if (camera.position.distanceTo(goalPos) < 0.01 && zoomed) want.current = null
      return
    }

    // A DIRECTION from the cube, swung round the ceiling rather than slid to.
    // A straight line from Top to Bottom runs through the middle of the
    // ceiling, so the direction TURNS while the distance eases to the one that
    // frames the whole ceiling — tilt and turn together, so Top and Bottom
    // are square as they land rather than spun round after. See swingStep.
    // A quarter turn is the same swing, to where quarterTurn put it.
    const g = w.turn ?? cubeGoal(w.dir, room, lens)
    const target = new THREE.Vector3(...g.target)
    controls.target.lerp(target, 0.12)
    const offset = camera.position.clone().sub(controls.target)
    const dist = offset.length()
    const to = new THREE.Vector3(...g.pos).sub(target).normalize()
    // an orthographic camera swings at its standoff; its zoom frames the view
    const swingTo = camera.isOrthographicCamera ? ORTHO_STANDOFF : g.distance
    const next = new THREE.Vector3(...swingStep(offset.toArray(), to.toArray(), swingTo))
    camera.position.copy(controls.target).add(next)
    const from = next.normalize()
    // A turn keeps an orthographic camera's zoom — it is a turn, not a reframe.
    const zoomed = w.turn ? true : easeZoom(g.distance)
    controls.update()
    // ARRIVED means there, not nearly there — and then exactly there.
    //
    // Top and Bottom aim 1.15 degrees off the pole (see cubeGoal), and that
    // close to it a tiny angle is a big TURN: 0.002 rad of direction, which
    // this used to accept, is up to 5.6 degrees of rotation about the vertical.
    // So Bottom stopped with the ceiling grid 4.8 degrees askew, and a second
    // click, already "within 0.002", moved one frame and stopped again — 13%
    // nearer square per click, which was "I have to click it again repeatedly
    // to align it lil by lil". 1e-5 rad is 0.03 degrees there; the last of it
    // is then snapped, so the camera lands exactly on the view asked for.
    if (from.angleTo(to) < 1e-5 && Math.abs(dist - swingTo) < 0.001
      && controls.target.distanceTo(target) < 0.0005 && zoomed) {
      controls.target.copy(target)
      camera.position.copy(target).addScaledVector(to, swingTo)
      controls.update()
      want.current = null
    }
  })
  return null
}

// How far the view cube's centre stands in from the canvas's right and top
// edges. Across, it hugs the right edge: the cube is 60 px, so turned
// corner-on it is at most 30·√3 ≈ 52 px each side of centre, and 60 keeps even
// that clear of the edge. Home and Ortho are centred on the same line under it.
// (It stood lower, under the product switcher, while that was in this corner;
// the switcher is top LEFT now, and the cube is back where it was.)
const CUBE_MARGIN = [60, 76]
// The top-right box the cube is drawn in, out to 60 px past its centre — clear
// of the 52 px it reaches turned corner-on. With the editor open this box is
// dimmed after the cube is drawn, the rest of the view before — see Spotlight.
const CUBE_CORNER = [CUBE_MARGIN[0] + 60, CUBE_MARGIN[1] + 60]

/**
 * The view cube — AutoCAD's, as asked for: a cube in the corner of the view
 * that turns with the camera. Click a face, an edge or a corner and the camera
 * swings round to look from there, framing the whole ceiling; drag it and the
 * camera orbits, because a drag on the canvas is the camera's whatever it
 * starts on.
 *
 * drei draws it in an overlay whose events come first, and every press on it
 * stops here — a press that reached the ceiling behind would place a set.
 */
function ViewCube({ onPick }) {
  const theme = useStore((s) => s.theme)
  const accent = useAccent()
  const dark = theme === 'dark'
  const stop = (e) => e.stopPropagation()
  const pick = (e) => {
    e.stopPropagation()
    // A drag that began on the cube turned the camera, and still ends in a
    // click on it. That click is the end of a drag, not a choice.
    if (e.delta > 4) return
    // A face is the big cube at the centre and says which by its normal; an
    // edge or a corner is a small piece placed out along its own direction.
    const o = e.object
    const dir = o.position.lengthSq() > 0 ? o.position.clone() : e.face.normal.clone()
    onPick(dir.toArray().map((v) => Math.round(v * 1000) / 1000))
  }
  return (
    // Priority 2: after Spotlight, which draws the scene at 1. At 1 the HUD
    // drew the scene itself, and then nothing could go between the two.
    <GizmoHelper alignment="top-right" margin={CUBE_MARGIN} renderPriority={2}>
      {/* so the cube is dimmed with the editor open, lit set behind it or not */}
      <CubeClearsMarks />
      <group onPointerDown={stop} onPointerUp={stop} onPointerMove={stop}>
        <GizmoViewcube
          faces={CUBE_FACES}
          onClick={pick}
          // A shade off the background, not the background's own colour: the
          // first cut used #f4f5f7 on the default #f4f6f8 and the cube was a
          // ghost. Bold labels, because each face is 60 px and the text is
          // drawn small on it.
          font="bold 22px Inter, Arial, sans-serif"
          color={dark ? '#2f3540' : '#e3e8ee'}
          textColor={dark ? '#eef0f3' : '#1f2630'}
          strokeColor={dark ? '#5d6674' : '#8f99a6'}
          hoverColor={accent}
        />
      </group>
    </GizmoHelper>
  )
}

/**
 * Lends the renderer to the Download sheet — see lib/sheet.js. The sheet's
 * plan is taken off THIS renderer, so it has the screen's lights, tone mapping
 * and textures, and the scene is the one place that holds it.
 */
function PlanShot() {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const camera = useThree((st) => st.camera)
  useEffect(() => registerPlanShot((room) => shootPlan(gl, scene, camera, room)), [gl, scene, camera])
  // The DXF export reads its outlines off the same scene — see lib/dxf.js.
  useEffect(() => registerPlanScene(() => scene), [scene])
  return null
}

/**
 * The camera, readable and settable from outside the scene — see
 * lib/viewKeep. The walkthrough frames its example run and puts the view back
 * as it was after. Setting it first hands the camera back from the rig (the
 * controls' 'start', as a grab does), so an ease still under way — the
 * example's framing — does not pull it away again.
 */
function ViewKeeper() {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls)
  useEffect(() => registerViewKeeper({
    get: () => ({
      position: camera.position.toArray(),
      target: controls ? controls.target.toArray() : null,
      zoom: camera.zoom,
    }),
    set: (v) => {
      controls?.dispatchEvent({ type: 'start' })
      controls?.dispatchEvent({ type: 'end' })
      camera.position.fromArray(v.position)
      if (v.target && controls) controls.target.fromArray(v.target)
      if (v.zoom != null && camera.zoom !== v.zoom) { camera.zoom = v.zoom; camera.updateProjectionMatrix() }
      controls?.update()
    },
  }), [camera, controls])
  return null
}

/**
 * Which part of the room's shell to drop, from where the camera actually is —
 * see shellHidden. Set only when it changes, so a frame where nothing crossed
 * the slab or the floor costs a comparison and no render.
 */
function useShellHidden(room) {
  const camera = useThree((st) => st.camera)
  const [hidden, setHidden] = useState(() => shellHidden(camera.position.y, room))
  useFrame(() => {
    const next = shellHidden(camera.position.y, room)
    if (next.hideCeiling !== hidden.hideCeiling || next.hideFloor !== hidden.hideFloor) setHidden(next)
  })
  return hidden
}

/**
 * Ceiling products are seen from below, so the terms that matter are ambient
 * and bounce, not a key light. Two soft sources sit under the slab so baffle
 * undersides are never black.
 */
function Lights({ room }) {
  const y = room.ceiling.y
  const w = room.ceiling.maxX - room.ceiling.minX
  const d = room.ceiling.maxZ - room.ceiling.minZ
  return (
    <>
      <hemisphereLight args={['#ffffff', '#cfc9bd', 0.95]} />
      <ambientLight intensity={0.32} />
      {/* THE CEILING IS LIT FROM BELOW BY TWO DIRECTIONAL LIGHTS, not two
          point lights. Those hung 350 mm under the slab at intensity 9 with an
          inverse-square fall-off — and the sets hang BETWEEN the slab and them,
          so anything near one was a few hundred millimetres from a bare bulb
          and burned out to a white spot: "there are some very bright spots on
          the ceiling cause of the lighting". A directional light has no
          distance and so no hot spot: every face at the same angle gets the
          same light, wherever it is, and the two angles — warm from one side,
          cool from the other — still tell one face from the next.

          Shining UP: each sits below the floor and aims at the origin.
          `glare`: the downloaded plan still turns these two off and lights its
          faces with the hemisphere and ambient alone — see shootPlan. */}
      <directionalLight position={[-w * 0.35, -6, -d * 0.25]} intensity={0.7} color="#fff4e6" userData={{ glare: true }} />
      <directionalLight position={[w * 0.35, -6, d * 0.25]} intensity={0.45} color="#eaf1ff" userData={{ glare: true }} />
      <directionalLight position={[w * 0.3, y + 4, d * 0.4]} intensity={0.5} />
    </>
  )
}

function Loader() {
  return (
    <Html center>
      <div className="font-display text-xs tracking-wide text-txt-2">Loading scene…</div>
    </Html>
  )
}

/**
 * While Space is held, left-drag pans instead of orbiting.
 *
 * OrbitControls reads `mouseButtons` at pointerdown, so flipping it here is
 * enough — a drag already in flight keeps whatever it started as, which is the
 * behaviour you want. The canvas cursor changes too, otherwise the mode is
 * invisible until you try it.
 */
function SpacePan() {
  const spacePan = useStore((s) => s.spacePan)
  const controls = useThree((s) => s.controls)
  const domElement = useThree((s) => s.gl.domElement)

  useEffect(() => {
    if (!controls) return undefined
    const previous = controls.mouseButtons.LEFT
    controls.mouseButtons.LEFT = spacePan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE
    domElement.style.cursor = spacePan ? 'grab' : ''
    return () => {
      controls.mouseButtons.LEFT = previous
      domElement.style.cursor = ''
    }
  }, [controls, domElement, spacePan])

  return null
}

/**
 * PERSPECTIVE OR ORTHOGRAPHIC — the Ortho button under Home. Asked for: "can we
 * have a button to toggle orthographic view on and off, what is the current
 * one?" (perspective, at a 55° fov).
 *
 * One of each camera, swapped in as r3f's default. The swap keeps the VIEW: the
 * same position, the same direction, and the ceiling the same size on screen —
 * an orthographic camera's zoom is set from the perspective one's distance to
 * what it looks at, and back again (orthoZoomFor / distanceForZoom).
 *
 * The orbit controls are rebuilt for the new camera and start on their default
 * target, so the one being looked at is put back on them as they arrive.
 */
function Projection() {
  const ortho = useStore((s) => s.ortho)
  const get = useThree((st) => st.get)
  const set = useThree((st) => st.set)
  const controls = useThree((st) => st.controls)
  const keep = useRef({ persp: null, ortho: null, target: null })

  useEffect(() => {
    const st = get()
    const cam = st.camera
    const k = keep.current
    const target = st.controls ? st.controls.target.clone() : new THREE.Vector3()
    const { width, height } = st.size
    if (ortho && !cam.isOrthographicCamera) {
      k.persp = cam
      const o = k.ortho ?? (k.ortho = new THREE.OrthographicCamera())
      // in pixels, as r3f keeps a default orthographic camera on resize: the
      // zoom is then pixels per metre
      Object.assign(o, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2, near: cam.near, far: cam.far })
      // along the same line of sight, but from its standoff (ORTHO_STANDOFF):
      // nothing in the room is ever behind its plane and cut away
      const look = cam.position.clone().sub(target)
      o.position.copy(target).addScaledVector(look.lengthSq() > 0 ? look.normalize() : new THREE.Vector3(0, -1, 0), ORTHO_STANDOFF)
      o.quaternion.copy(cam.quaternion)
      o.up.copy(cam.up)
      o.zoom = orthoZoomFor(cam.position.distanceTo(target), height, cam.fov)
      o.updateProjectionMatrix()
      k.target = target
      set({ camera: o })
    } else if (!ortho && cam.isOrthographicCamera && k.persp) {
      const p = k.persp
      const dir = cam.position.clone().sub(target).normalize()
      p.position.copy(target).addScaledVector(dir, distanceForZoom(cam.zoom, height, p.fov))
      p.quaternion.copy(cam.quaternion)
      p.up.copy(cam.up)
      p.aspect = width / Math.max(1, height)
      p.updateProjectionMatrix()
      k.target = target
      set({ camera: p })
    }
  }, [ortho, get, set])

  useEffect(() => {
    const k = keep.current
    if (!controls || !k.target) return
    controls.target.copy(k.target)
    controls.update()
    k.target = null
  }, [controls])

  return null
}

/** Paints the store's background colour onto the renderer. */
function Background() {
  const background = useStore((s) => s.background)
  const scene = useThree((st) => st.scene)
  useEffect(() => { scene.background = new THREE.Color(background) }, [scene, background])
  return null
}

/** The person for scale, on or off — see ScaleFigure. A figure standing, as on a sign. */
function PersonButton() {
  const on = useStore((s) => s.showPerson)
  const toggle = useStore((s) => s.toggle)
  return (
    <button
      type="button"
      data-view-person
      onClick={() => toggle('showPerson')}
      aria-pressed={on}
      aria-label={on ? 'Hide the person for scale' : 'Show the person for scale'}
      title={on
        ? 'Person for scale (1700 mm) is shown. Click to hide her.'
        : 'Show the person for scale (1700 mm), on the floor under the ceiling.'}
      className={`pointer-events-auto flex h-8 w-8 items-center justify-center rounded-md border shadow-sm transition-colors ${
        on
          ? 'border-accent bg-accent text-on-accent'
          : 'border-line bg-surface/90 text-txt-2 hover:border-accent hover:text-accent'
      }`}
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="8" cy="2.9" r="1.6" />
        <path d="M5.2 6.6c0-.8.6-1.3 1.3-1.3h3c.7 0 1.3.5 1.3 1.3V10H9.6v4.6H6.4V10H5.2Z" />
      </svg>
    </button>
  )
}

function Contents({ goal, onPick }) {
  const room = useStore((s) => s.room())
  const ortho = useStore((s) => s.ortho)
  const items = useStore((s) => s.items)
  const showRoom = useStore((s) => s.showRoom)
  const showWalls = useStore((s) => s.showWalls)
  const showPerson = useStore((s) => s.showPerson)
  const size = useThree((st) => st.size)
  const g = useMemo(() => gridOf(room), [room])
  const { hideCeiling, hideFloor } = useShellHidden(room)
  // Where the orbit starts looking, taken ONCE. Given as a live prop it
  // followed the ceiling's height: a new Height put the orbit's centre back
  // on the middle of the room, and the view swung ("i changed the height and
  // camera moved to some other angle"). The rig sets it from then on (Home,
  // the cube, Zoom into view); the Ortho swap carries it across itself.
  const [orbitStart] = useState(() => [0, room.ceiling.y * 0.8, 0])

  return (
    <>
      <Background />
      <Projection />
      <SpacePan />
      <CameraRig goal={goal} room={room} />
      {/* Draws the screen — the scene, and with the editor open the dimming
          round the sets it edits. Before the cube's HUD, which draws over it;
          the cube's corner is dimmed after it instead. */}
      <Spotlight corner={CUBE_CORNER} />
      <ViewCube onPick={onPick} />
      <PlanShot />
      <ViewKeeper />
      {/* The preset carousel's pictures, shot from below off-screen — see
          PresetShooter. */}
      <PresetShooter />
      <Lights room={room} />
      <Suspense fallback={<Loader />}>
        {room.kind === 'glb'
          ? <Room room={room} visible={showRoom} hideCeiling={hideCeiling} hideFloor={hideFloor} />
          : <ProceduralRoom room={room} visible={showRoom} hideCeiling={hideCeiling} hideFloor={hideFloor} />}
        {showWalls && <CutawayRoom room={room} />}
        {/* a person on the floor, for scale — see ScaleFigure */}
        {SHOW_SCALE_FIGURE && showPerson && <ScaleFigure room={room} />}
        <CeilingGrid g={g} />
        {items.map((it) => {
          if (it.type === 'tiles') return <TileSet key={it.id} item={it} g={g} />
          if (it.type === 'clouds') return <CloudSet key={it.id} item={it} g={g} />
          if (it.type === 'fly') return <FlySet key={it.id} item={it} g={g} />
          if (it.type === 'pebble') return <PebbleSet key={it.id} item={it} g={g} />
          return <BaffleSet key={it.id} item={it} g={g} />
        })}
        {/* After the sets, so the box and its figures sit over them. */}
        <MeasureBox g={g} />
        {/* An arrow on each edge, to drag the ceiling bigger or smaller. */}
        <CeilingEdgeHandles g={g} />
      </Suspense>
      <OrbitControls
        makeDefault
        enablePan
        enableDamping
        dampingFactor={0.08}
        // THE WHEEL ZOOMS TO THE POINTER: "when zooming in, zoom into where
        // the arrow is, not the centre of the screen". The camera moves toward
        // the point under the pointer (an orthographic one zooms about it), and
        // the orbit's centre comes along, so the next turn is about where you
        // zoomed. And a two-finger PINCH toward the point between the fingers:
        // "zoom where the arrow is, not to the centre of the ceiling" — these
        // are three.js's own controls now, not three-stdlib's, which zoomed a
        // pinch to the orbit's centre (pointerOrbit.js). The focus editors'
        // views do the same.
        zoomToCursor
        minDistance={0.4}
        // an orthographic camera stands further back than this, always — see
        // ORTHO_STANDOFF — and the controls would pull it in to 40
        maxDistance={ortho ? ORTHO_STANDOFF : 40}
        // the same reach for an orthographic camera, which zooms instead
        minZoom={orthoZoomFor(40, size.height)}
        maxZoom={orthoZoomFor(0.4, size.height)}
        target={orbitStart}
        /* one revolution in ~40 s: slow enough to read the ceiling, fast
           enough that a client does not think it has stalled. The flag itself
           is driven by CameraRig, not passed as a prop. */
        autoRotateSpeed={1.5}
      />
    </>
  )
}

// Left rendering while the focus editor covers it, deliberately. Suspending
// this canvas with frameloop="never" is tempting and wrong: r3f drives every
// canvas from ONE global rAF loop that cancels itself the moment no root wants
// a frame. Pausing this root in the same commit that mounts the focus canvas
// hits exactly that window — the loop stops before the new root is active, and
// nothing restarts it, so the focus editor opens onto a black viewport.
export default function Scene() {
  // What the camera was last asked for: a direction from the cube, or Home.
  // Counted, so asking for the same thing twice still moves the camera back.
  const [goal, setGoal] = useState({ n: 0, dir: null })
  const pick = (dir) => setGoal((was) => ({ n: was.n + 1, dir }))
  const home = () => setGoal((was) => ({ n: was.n + 1, dir: null }))
  // +1 clockwise as seen, -1 anticlockwise — see quarterTurn.
  const turn = (sense) => setGoal((was) => ({ n: was.n + 1, dir: null, turn: sense }))
  // a quarter over or under, round the horizontal — see tiltTurn
  const tilt = (sense) => setGoal((was) => ({ n: was.n + 1, dir: null, turn: sense, tilt: true }))
  const ortho = useStore((s) => s.ortho)
  const toggle = useStore((s) => s.toggle)
  const panLock = useStore((s) => s.panLock)
  const setPanLock = useStore((s) => s.setPanLock)
  return (
    <>
    <Canvas
      shadows={false}
      dpr={[1, 2]} // BRIEF §7 pixel-ratio cap
      camera={{ fov: CAMERA_FOV, near: 0.05, far: 200 }}
      // A stencil buffer for the editor's spotlight: the sets it edits are
      // marked in it, and the dimming goes everywhere else — see Spotlight.
      gl={{ antialias: true, powerPreference: 'high-performance', stencil: true }}
      // What floats over the view is dimmed with the editor open; this, the
      // view itself, is dimmed by Spotlight instead — see index.css.
      data-scene
      // A CLICK ON THE SPACE ROUND THE CEILING lets the selection go — "if
      // model selected, deselect it even if click outside on the space around
      // ceiling grid". The ceiling's own plane did it on bare ceiling
      // (CeilingGrid); past its edge nothing took the click and the selection
      // stayed. This is a click that hit nothing at all: r3f calls it only
      // when the pointer moved 2 px or less, so a drag there still just turns
      // the camera. As on bare ceiling, an editor open closes too. The left
      // button only; not while Space is held to pan.
      onPointerMissed={(e) => {
        if (!isLeft(e)) return
        const s = useStore.getState()
        if (s.spacePan) return
        if (s.editId != null) s.closeEditor()
        if (s.turnPick) s.setTurnPick(null)
        if (s.selectedIds.length || s.selectedId != null) s.select(null)
      }}
      onCreated={(state) => {
        state.gl.outputColorSpace = THREE.SRGBColorSpace
        state.gl.toneMapping = THREE.ACESFilmicToneMapping
        state.gl.toneMappingExposure = 1.05
        // filtering quality is a property of the hardware, not a guess
        setMaxAnisotropy(state.gl.capabilities.getMaxAnisotropy())
        if (import.meta.env.DEV) window.__r3f = state
      }}
    >
      <Contents goal={goal} onPick={pick} />
    </Canvas>
    {/* THE PRODUCT, top left under the bill of materials' totals — see
        ProductSwitcher. It replaced the sidebar's Product section. */}
    <ProductSwitcher />
    {/* THE SET BEING BUILT, live, under the product card — see BuildPreview. */}
    <BuildPreview />
    {/* THE LAYOUT PRESETS, a carousel along the bottom — see PresetCarousel.
        Before the view controls, so the paint options, which hang down the
        right from the bucket, are drawn over it rather than under it. */}
    <PresetCarousel />
    {/* TURN ARROWS round the cube, where AutoCAD has them — asked for on a
        screenshot of its view cube: "arrows to turn the view completely
        around the cube". Anticlockwise over its top right, clockwise down its
        right side; each turns the view a quarter round the vertical, and four
        go all the way round. Placed off CUBE_MARGIN's centre (60 px in, 76
        down), outside the cube's 30 px half-width face-on. */}
    <div data-view-turns className="pointer-events-none absolute right-0 top-0 z-[15] h-[110px] w-[80px]">
      {/* "the upper arrow should rotate horizontally and the bottom arrow
          should rotate vertically": this one round the vertical, the one
          down the side round the horizontal (tiltTurn) */}
      <button
        type="button"
        data-view-turn="ccw"
        onClick={() => turn(-1)}
        aria-label="Turn the view a quarter anticlockwise"
        title="Turn the view a quarter round, horizontally"
        className="group pointer-events-auto absolute right-[30px] top-[10px] h-5 w-7"
      >
        <svg viewBox="0 0 28 20" className="h-full w-full" aria-hidden="true">
          <path d="M26 15Q21 4 9 5L9 1 2 7.5 9 14 9 10Q18 9 21 17Z"
            className="fill-surface stroke-line-strong transition-colors group-hover:fill-accent group-hover:stroke-accent" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        data-view-turn="tilt"
        onClick={() => tilt(-1)}
        aria-label="Tilt the view a quarter, vertically"
        title="Tilt the view a quarter over, vertically — eye level, below, the far side, above"
        className="group pointer-events-auto absolute right-[4px] top-[64px] h-7 w-5"
      >
        <svg viewBox="0 0 20 28" className="h-full w-full" aria-hidden="true">
          <path d="M5 2Q16 7 15 19L19 19 12.5 26 6 19 10 19Q11 10 3 7Z"
            className="fill-surface stroke-line-strong transition-colors group-hover:fill-accent group-hover:stroke-accent" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
    {/* Under the cube, one column centred on the cube's own line: 48 px wide
        and 36 px in is a centre 60 px from the edge, CUBE_MARGIN's. 60 px
        below the cube's centre. Only the buttons take the pointer — the gap
        between them is still the canvas. */}
    <div
      data-view-controls
      className="pointer-events-none absolute right-[36px] top-[136px] z-[15] flex w-12 flex-col items-center gap-2"
    >
    {/* HOME, under the cube — the eye-level view, the one no direction on the
        cube reaches. DOM rather than part of the overlay so it is a real
        button: focusable, labelled, and not a texture somebody has to hit. */}
    <button
      type="button"
      data-view-home
      onClick={home}
      aria-label="Home view — eye level"
      title="Home resets the view to eye level. Drag to rotate, scroll to zoom, Space + drag to pan."
      className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface/90 text-txt-2 shadow-sm transition-colors hover:border-accent hover:text-accent"
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 7.5 8 3l5.5 4.5" />
        <path d="M4 6.5V13h3V9.5h2V13h3V6.5" />
      </svg>
    </button>
    {/* ORTHO, under Home: perspective or orthographic — see Projection. With
        the view controls rather than in the top bar, because it is how the
        camera sees, like the cube above it. Lit while orthographic. */}
    <button
      type="button"
      data-view-ortho
      onClick={() => toggle('ortho')}
      aria-pressed={ortho}
      title={ortho
        ? 'Ortho: a view without perspective, sizes true at any distance. Click for perspective.'
        : 'Ortho gives a view without perspective, sizes true at any distance. Drag to rotate, scroll to zoom, Space + drag to pan.'}
      className={`pointer-events-auto flex h-8 items-center justify-center rounded-md border px-2 text-[11px] font-semibold shadow-sm transition-colors ${
        ortho
          ? 'border-accent bg-accent text-on-accent'
          : 'border-line bg-surface/90 text-txt-2 hover:border-accent hover:text-accent'
      }`}
    >
      Ortho
    </button>
    {/* PAINT, under Ortho: a bucket, with its options beside it — asked for
        as "keep the paint button as a bucket icon on the right side under
        ortho button". See PaintButton. Hidden now ("remove paint
        functionality"): see PAINT_OFFERED. */}
    {PAINT_OFFERED && <PaintButton />}
    {/* PAN, under Paint: "pan tool add to the side as well — so either u
        can pan by holding right click, holding space, or toggling with the
        button". Locked on until pressed again or Esc (setPanLock); lit while
        on. */}
    <button
      type="button"
      data-view-pan
      onClick={() => setPanLock(!panLock)}
      aria-pressed={panLock}
      aria-label={panLock ? 'Pan is on — click to turn it off' : 'Pan the view'}
      title={panLock
        ? 'Pan is on: dragging moves the view. Click again or press Esc to stop.'
        : 'Pan: dragging moves the view, until clicked again or Esc. (Holding Space or the right mouse button pans too.)'}
      className={`pointer-events-auto flex h-8 w-8 items-center justify-center rounded-md border shadow-sm transition-colors ${
        panLock
          ? 'border-accent bg-accent text-on-accent'
          : 'border-line bg-surface/90 text-txt-2 hover:border-accent hover:text-accent'
      }`}
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5.5 8.5V3.8a1 1 0 0 1 2 0V7.5" />
        <path d="M7.5 7V2.8a1 1 0 0 1 2 0V7" />
        <path d="M9.5 7.2V3.8a1 1 0 0 1 2 0v4.4" />
        <path d="M11.5 6.2a1 1 0 0 1 2 0V9.5a5 5 0 0 1-5 5h-.6a4.4 4.4 0 0 1-3.6-1.9L2.2 9.6a1 1 0 0 1 1.6-1.2l1.7 1.9" />
      </svg>
    </button>
    {/* THE PERSON, under Pan: "add a button for human to be on and off". The
        person on the floor for scale (ScaleFigure), shown or not; lit while
        shown, which is how the app opens. */}
    {SHOW_SCALE_FIGURE && <PersonButton />}
    </div>
    </>
  )
}
