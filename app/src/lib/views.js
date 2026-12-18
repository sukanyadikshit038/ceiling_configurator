// Camera presets for the ceiling scene.
//
// Pure geometry: no React, no three.js. That is what lets the framing be
// checked headlessly, which matters because "the camera ends up somewhere
// wrong" is a fault you cannot see in a diff and can only see in a picture.

// THE VIEW CUBE replaced the four view buttons — asked for as "a cube for
// seeing different angles instead of buttons", the AutoCAD / Maya one, with a
// Home button beside it. The presets below are still the framing maths: Home
// is the eye-level preset, and the cube's Top and Bottom are the plan and
// below presets' distance in any direction.

/**
 * Where Home goes, and where the app opens. Eye level: standing in the room
 * looking along the ceiling — the one view no direction on the cube reaches,
 * which is why it is the one that got a button. Chosen with the user.
 */
export const HOME_VIEW = 'eye'

/** The perspective camera's vertical field of view, in degrees. */
export const CAMERA_FOV = 55

/**
 * ORTHOGRAPHIC, as well as perspective. An orthographic camera has no distance
 * that makes things smaller — what it shows is set by its ZOOM, in pixels per
 * metre. These turn one into the other through the perspective camera's fov,
 * so switching keeps the ceiling exactly as big on screen: the zoom that shows
 * what the perspective camera shows at `distance`, and the distance at which it
 * shows what an orthographic one does at `zoom`.
 */
/**
 * HOW FAR BACK AN ORTHOGRAPHIC CAMERA STANDS, in metres from what it looks at.
 *
 * Shown in a video, in Ortho: the ceiling ended in a straight edge part way
 * across and every cable stopped short of it, each at a different height. The
 * orthographic camera had taken the perspective one's place, a few metres off,
 * and an orthographic camera zooms by its ZOOM, not by moving — so zoomed out
 * it showed far more than the few metres in front of it, and everything nearer
 * than its own plane was cut away by that plane: a flat slice through the
 * ceiling and through each cable at its own depth.
 *
 * Its distance changes nothing it shows, so it stands this far back, always —
 * further than any ceiling reaches — and nothing is ever behind it.
 */
export const ORTHO_STANDOFF = 60

export const orthoZoomFor = (distance, viewportHeight, fov = CAMERA_FOV) =>
  viewportHeight / (2 * Math.max(distance, 1e-3) * Math.tan((fov * Math.PI) / 360))
export const distanceForZoom = (zoom, viewportHeight, fov = CAMERA_FOV) =>
  viewportHeight / (2 * Math.max(zoom, 1e-6) * Math.tan((fov * Math.PI) / 360))

/**
 * The fov and aspect the framing maths reads, whichever camera is live. An
 * orthographic one has no fov; it frames as the perspective camera would, and
 * its zoom is then set to match — see CameraRig.
 */
export const lensOf = (camera, size) => (camera.isOrthographicCamera
  ? { fov: CAMERA_FOV, aspect: size.width / Math.max(1, size.height) }
  : camera)

/** The cube's faces in drei's order, +x −x +y −y +z −z. Chosen with the user. */
export const CUBE_FACES = ['Right', 'Left', 'Top', 'Bottom', 'Front', 'Back']

/**
 * Where the camera goes for a direction picked on the cube: a face, an edge or
 * a corner, as a vector from the middle of the ceiling.
 *
 * Aimed at the middle of the ceiling, and backed off by the distance that
 * frames all of it — planHeight, the plan view's own. So Top IS the plan and
 * Bottom IS the view from below, and every other direction sits as far out,
 * which frames the ceiling with room to spare because it is seen at a slant.
 *
 * Straight up and straight down are nudged off the pole toward +z, as the plan
 * preset always has been: dead-on vertical is where the view direction and
 * the camera's up are parallel, and the orbit has no azimuth left.
 */
export function cubeGoal(dir, room, camera) {
  const c = room.ceiling
  const w = c.maxX - c.minX
  const d = c.maxZ - c.minZ
  let [x, y, z] = dir
  if (Math.abs(x) < 1e-6 && Math.abs(z) < 1e-6) z = 0.02
  const len = Math.hypot(x, y, z) || 1
  const distance = planHeight({ w, d }, camera)
  const target = [0, c.y, 0]
  return {
    target,
    pos: [target[0] + (x / len) * distance, target[1] + (y / len) * distance, target[2] + (z / len) * distance],
    distance,
  }
}

/**
 * A QUARTER TURN of the view round the vertical — the cube's two curved
 * arrows, asked for on a screenshot of AutoCAD's: "arrows to turn the view
 * completely around the cube". Four in one direction go all the way round.
 *
 * Round the VERTICAL, not the line of sight as AutoCAD rolls: the camera here
 * keeps its up, and a ceiling turned on its side is not a view anyone wants.
 * From below or above — this app's usual views — the two are the same thing:
 * the plan turns a quarter on screen.
 *
 * `offset` is the camera from what it looks at; `sense` +1 turns the view
 * CLOCKWISE AS SEEN, -1 anticlockwise. Seen from above, the scene turning
 * clockwise is the camera going the other way; seen from below it is mirrored,
 * so the camera's way flips with which side of the ceiling it is on.
 *
 * Squared first to the nearest eighth of a turn, then a quarter on: a face
 * view turns to the next face, a corner to the next corner, and a view dragged
 * to an odd angle is set square. The tilt and the distance stay as they are.
 * A camera dead on the pole is nudged off it as cubeGoal nudges Top and
 * Bottom, or there would be no azimuth to turn.
 */
export function quarterTurn(offset, sense) {
  const [x, y, z] = offset
  const r = Math.hypot(x, y, z) || 1e-9
  let flat = Math.hypot(x, z)
  let up = y
  if (flat < r * 0.02) {
    flat = r * 0.02
    up = Math.sign(y || 1) * Math.sqrt(r * r - flat * flat)
  }
  const eighth = Math.PI / 4
  const from = Math.round(Math.atan2(x, z) / eighth) * eighth
  const to = from + (up >= 0 ? 1 : -1) * sense * (Math.PI / 2)
  return [flat * Math.sin(to), up, flat * Math.cos(to)]
}

/**
 * A QUARTER TILT, for the cube's arrow down its right side: "the upper arrow
 * should rotate horizontally and the bottom arrow should rotate vertically".
 * Round the horizontal line across the view, through the target, a quarter
 * DOWN AS SEEN each press (`sense` -1; +1 would go up): from eye level to
 * straight below, then on under and up to eye level from the far side, then
 * below again, and back — four presses round to where it began.
 *
 * As seen, because the camera keeps its up (Y): a turn carried on round one
 * fixed axis would hang the view upside down past the pole, and the controls
 * turn it back over — so a fixed axis goes over the top on one press and
 * under on the next, never the same way twice. Measured from the view each
 * time, every press tilts the picture the same way.
 *
 * The tilt is squared to the nearest eighth first, as quarterTurn squares the
 * turn; the heading and the distance stay. Past the pole the camera comes up
 * the far side, the heading half a turn on. Dead on the pole it is nudged off
 * it, as Top and Bottom are, so the camera keeps a heading.
 */
export function tiltTurn(offset, sense) {
  const [x, y, z] = offset
  const r = Math.hypot(x, y, z) || 1e-9
  const flat = Math.hypot(x, z)
  let az = flat > r * 1e-6 ? Math.atan2(x, z) : 0
  const eighth = Math.PI / 4
  let el = Math.round(Math.atan2(y, flat) / eighth) * eighth + sense * (Math.PI / 2)
  if (el > Math.PI / 2 + 1e-9) { el = Math.PI - el; az += Math.PI }
  else if (el < -Math.PI / 2 - 1e-9) { el = -Math.PI - el; az += Math.PI }
  let fl = r * Math.cos(el)
  let up = r * Math.sin(el)
  if (fl < r * 0.02) {
    fl = r * 0.02
    up = Math.sign(up || 1) * Math.sqrt(r * r - fl * fl)
  }
  return [fl * Math.sin(az), up, fl * Math.cos(az)]
}

/** How much of what is left of a swing one frame takes: of the angles, and of the distance. */
export const SWING_TURN = 0.15
export const SWING_REACH = 0.12

/**
 * One frame of the swing toward a direction picked on the cube. Takes the
 * camera's offset from what it looks at, the unit direction it is going to,
 * and the distance it ends at; returns the next offset. All [x, y, z].
 *
 * Two angles, each eased on its own — the TILT from vertical and the TURN
 * about it, the short way round — and the distance with them. Not one
 * great-circle slerp, which is what this was. Top and Bottom sit just off the
 * pole, and a slerp there gets the camera overhead FIRST and turns it AFTER:
 * traced from an ordinary orbit, 97% of the turn was still to come with 90% of
 * the tilt done, so the view arrived and then spun round to square. Eased
 * together, the turn is done as the camera lands.
 *
 * The same spherical coordinates three.js uses (Spherical): phi from +y,
 * theta = atan2(x, z).
 */
export function swingStep(offset, to, distance, turnRate = SWING_TURN, reach = SWING_REACH) {
  const [x, y, z] = offset
  const r = Math.hypot(x, y, z) || 1e-9
  const phi = Math.acos(Math.max(-1, Math.min(1, y / r)))
  const theta = Math.atan2(x, z)
  const toLen = Math.hypot(...to) || 1
  const aimPhi = Math.acos(Math.max(-1, Math.min(1, to[1] / toLen)))
  const aimTheta = Math.atan2(to[0], to[2])
  // the short way round
  const turn = Math.atan2(Math.sin(aimTheta - theta), Math.cos(aimTheta - theta))
  const p = phi + (aimPhi - phi) * turnRate
  const t = theta + turn * turnRate
  const nr = r + (distance - r) * reach
  return [nr * Math.sin(p) * Math.sin(t), nr * Math.cos(p), nr * Math.sin(p) * Math.cos(t)]
}

/**
 * Which part of the room's shell is in the way, from where the camera IS.
 *
 * It used to come with the named view — Plan hid the slab, Below the floor —
 * and a cube that can put the camera anywhere has no name to ask. So it is
 * read off the camera's height: above the slab, the slab goes; below the
 * floor, the floor goes. Which also fixes orbiting up over the ceiling from
 * eye level with the room on, where the slab used to fill the screen.
 */
export function shellHidden(cameraY, room) {
  return { hideCeiling: cameraY > room.ceiling.y + 0.02, hideFloor: cameraY < -0.02 }
}

/**
 * Camera presets, derived from the room rather than hardcoded.
 *
 * Eye and corner sit INSIDE the room looking *along* the ceiling: standing
 * directly under a baffle fills the frame with one object and reads as nothing.
 * Plan looks straight down with the slab hidden — the reflected ceiling plan
 * architects lay out in. Below is the same plan from underneath, with the floor
 * dropped instead of the slab: the whole ceiling at once, seen the way the room
 * sees it, which is the only view where the drop reads as depth.
 */
export function viewsFor(room) {
  const c = room.ceiling
  const w = c.maxX - c.minX
  const d = c.maxZ - c.minZ
  const h = c.y
  return {
    eye: {
      pos: [w * 0.26, 1.5, d * 0.42],
      target: [-w * 0.1, h * 0.9, -d * 0.1],
    },
    corner: {
      pos: [w * 0.36, 1.1, d * 0.46],
      target: [0, h, 0],
    },
    plan: {
      // A fallback height, used only if the camera's real fov/aspect are not
      // available. `fit` is what actually frames it — see CameraRig.
      pos: [0, h + Math.max(w, d) * 0.78, d * 0.02],
      target: [0, h, 0],
      fit: { w, d },
    },
    // The plan again, taken from underneath.
    //
    // Fitting the whole ceiling from inside the room is not possible — from the
    // floor of a 3.2 m room you see about 3 m of a 14 m ceiling — so the camera
    // drops below the floor exactly as plan view climbs above the slab, and
    // the floor is dropped the way plan drops the ceiling — by shellHidden,
    // from the camera's height, since the view cube. Walls do not
    // occlude from dead below any more than they do from dead above.
    //
    // The small z offset is the same trick plan view uses: dead-on vertical is
    // the polar singularity, where the view direction and the camera's up
    // vector are parallel and the orbit has no azimuth left to speak of.
    bottom: {
      pos: [0, h - Math.max(w, d) * 0.78, d * 0.02],
      target: [0, h, 0],
      fit: { w, d },
      fitBelow: true,
    },
  }
}

/**
 * HOME, ON THE SETS. Asked for as "the home button moves us to an angle
 * focused on the center of the ceiling, so when the models are not in the
 * centre it misses them from the view. Can we make it move to the models, and
 * if there are multiple models, to the average centre of all of them".
 *
 * The same view as Home always was — its angle, its eye height, its distance —
 * slid across the ceiling so it looks at the average of the sets' centres
 * (each set counted once, whatever its size, as asked). Only sideways: the
 * camera stays at eye level and the target at the height Home aims at. With
 * nothing placed it is Home exactly as before.
 *
 * `centres` are the sets' plan centres in world metres, [x, y, z] — see
 * footprintCentre. Pure, like everything here.
 */
export function homeView(room, centres = []) {
  const eye = viewsFor(room)[HOME_VIEW]
  if (!centres.length) return eye
  const cx = centres.reduce((a, c) => a + c[0], 0) / centres.length
  const cz = centres.reduce((a, c) => a + c[2], 0) / centres.length
  const dx = cx - eye.target[0]
  const dz = cz - eye.target[2]
  return {
    ...eye,
    pos: [eye.pos[0] + dx, eye.pos[1], eye.pos[2] + dz],
    target: [cx, eye.target[1], cz],
  }
}

/**
 * ZOOM INTO VIEW: the camera brought in on a set — asked for as "while we are
 * in the editing modal, add a button that says zoom into view, which zooms
 * into the model we are editing".
 *
 * From where the camera already looks — its direction `dir` (target to
 * camera, unit) is kept, so the view comes closer rather than swinging round —
 * and close enough that the set's bounding sphere (`centre`, `radius`) fills
 * `fill` of the room it is given on screen.
 *
 * That room is `free`: the part of the view the editor does not cover, as its
 * centre in normalised device x (−1 left, 1 right) and its share of the
 * width. The editor stands beside the set, so the set framed in the MIDDLE of
 * the view would land under it; framed in the free part it is beside the
 * editor, where it can be seen while it is edited. The whole height is free.
 *
 * `lens` is { fov (vertical, degrees), aspect }. Returns { pos, target,
 * distance }. Pure: the scene measures the set and the editor and hands the
 * numbers in.
 */
export function frameView({ centre, radius, dir, lens, free = { x: 0, w: 1 }, fill = 0.8, min = 0.6, max = 40 }) {
  const tanV = Math.tan((lens.fov * Math.PI) / 360)
  const tanH = tanV * lens.aspect
  // The tighter of the two half-angles the set must fit in, and the distance
  // at which a sphere of `radius` subtends `fill` of it.
  const t = Math.min(tanV, tanH * free.w) * fill
  const distance = Math.min(max, Math.max(min, radius / Math.sin(Math.atan(t))))
  // Camera right: forward × world up. Straight up or down there is none to
  // speak of, and x will do.
  const fwd = [-dir[0], -dir[1], -dir[2]]
  let right = [fwd[1] * 0 - fwd[2] * 1, fwd[2] * 0 - fwd[0] * 0, fwd[0] * 1 - fwd[1] * 0]
  const len = Math.hypot(...right)
  right = len < 1e-6 ? [1, 0, 0] : right.map((v) => v / len)
  // The target slid sideways so the set lands at `free.x` across the view.
  const shift = free.x * distance * tanH
  const target = centre.map((v, i) => v - right[i] * shift)
  const pos = target.map((v, i) => v + dir[i] * distance)
  return { pos, target, distance }
}

/**
 * How far above the ceiling the camera must sit to frame the whole of it.
 *
 * A fixed multiple of the room's larger side does not work: the viewport's
 * aspect decides which side is the binding constraint. A 14 x 10 m ceiling in a
 * near-square viewport needs 13 m of height to fit its WIDTH, where the depth
 * would have been happy at 9.6 — so a height picked from the depth crops the
 * plan, which is the one view whose whole job is showing the ceiling entire.
 */
export function planHeight(fit, camera, margin = 1.08) {
  const vFov = (camera.fov * Math.PI) / 180
  const tanV = Math.tan(vFov / 2)
  const tanH = tanV * camera.aspect
  return Math.max(fit.d / 2 / tanV, fit.w / 2 / tanH) * margin
}

/**
 * Where the camera has to sit for a preset, given the live camera.
 *
 * A preset with `fit` is framed rather than placed: its own `pos.y` is only a
 * fallback for when fov/aspect are not known yet. `fitBelow` frames the same
 * rectangle from the other side — the below view is the plan view with the
 * distance's sign flipped, and nothing else about it differs.
 */
export function cameraGoal(preset, camera) {
  const [x, y, z] = preset.pos
  if (!preset.fit) return [x, y, z]
  const distance = planHeight(preset.fit, camera)
  return [x, preset.target[1] + (preset.fitBelow ? -distance : distance), z]
}
