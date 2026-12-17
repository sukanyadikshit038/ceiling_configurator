// THE ORBIT CONTROLS EVERY CEILING VIEW TURNS AND ZOOMS WITH.
//
// Asked, twice: "when zooming in, zoom into where the arrow is, not the centre
// of the screen", then "zoom where the arrow is, not to the centre of the
// ceiling". `zoomToCursor` alone moved the camera down the pointer's ray, but
// by a share of its distance to the ORBIT'S CENTRE — the middle of the
// ceiling — not to what the pointer is on. So, measured on a 7.5 × 7 m
// ceiling: aimed at a far corner the zoom stalled metres short of it, the
// steps shrinking toward the centre's distance; aimed near, it went on
// through the ceiling and out the other side.
//
// What is fixed here, on three.js's own OrbitControls:
//
// 1. THE DEPTH UNDER THE POINTER. Before each zoom step the orbit's centre is
//    slid along the line the camera looks down — so nothing on screen moves —
//    to the distance of what the pointer is on (`depthUnder`, the first thing
//    shown that the pointer's ray meets). Each wheel notch then takes the same
//    share of the way TO THAT POINT, slowing as it nears it and stopping
//    `minDistance` short: it never stalls short of a far corner and never
//    passes through. The next turn is about that depth too. Over nothing (the
//    sky), the library's own step.
// 2. A TWO-FINGER PINCH zooms toward the point between the fingers. three.js's
//    controls do; three-stdlib's copy (2.36), which drei's <OrbitControls>
//    builds, never read where the fingers were, so a pinch on a phone, a
//    tablet or a touch screen zoomed to the orbit's centre.
// 3. A MIDDLE-BUTTON drag that zooms read the pointer's x for both coordinates
//    as it started (three.js r183), so it zoomed toward a point off to one
//    side.
//
// Pure JS, so the checks drive it in Node (scripts/verify.mjs). The React
// side, which gives it to a canvas and its scene, is OrbitControls.jsx.

import { Raycaster, Vector2, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const _ray = new Raycaster()
const _ndc = new Vector2()
const _fwd = new Vector3()

/** Shown, and every parent shown: the raycaster meets hidden things too. */
function shown(o) {
  for (let p = o; p; p = p.parent) if (p.visible === false) return false
  return true
}

/**
 * How far along the pointer's ray (`x`, `y` in normalised device
 * coordinates) the first thing shown in `scene` is, or null over nothing.
 * Lines and points are met only where they really are — the raycaster's
 * default reach for them is a whole unit either side.
 */
export function depthUnder(scene, camera, x, y) {
  if (!scene || !camera) return null
  _ray.params.Line.threshold = 0.005
  _ray.params.Points.threshold = 0.005
  _ray.setFromCamera(_ndc.set(x, y), camera)
  for (const hit of _ray.intersectObject(scene, true)) {
    if (hit.distance > 0 && shown(hit.object) && !hit.object.userData?.noZoomDepth) return hit.distance
  }
  return null
}

export class PointerOrbitControls extends OrbitControls {
  constructor(object, domElement) {
    super(object, domElement)
    /** The scene the pointer's depth is measured in (OrbitControls.jsx); none, the library's step. */
    this.depthScene = null
  }

  // Called by the wheel, a pinch and a middle-button zoom, with where they
  // are, before the step is taken: see 1. above.
  _updateZoomParameters(x, y) {
    super._updateZoomParameters(x, y)
    if (!this.zoomToCursor || !this.depthScene) return
    const depth = depthUnder(this.depthScene, this.object, this._mouse.x, this._mouse.y)
    if (!(depth > 0)) return
    this.object.updateMatrixWorld()
    _fwd.set(0, 0, -1).transformDirection(this.object.matrixWorld)
    const d = Math.min(this.maxDistance, Math.max(this.minDistance, depth))
    this.target.copy(this.object.position).addScaledVector(_fwd, d)
  }

  // see 3. above
  _handleMouseDownDolly(event) {
    this._updateZoomParameters(event.clientX, event.clientY)
    this._dollyStart.set(event.clientX, event.clientY)
  }
}
