// The room around the ceiling, cut away: a floor, and the walls that face you.
//
// Asked for: "a button to toggle two corner walls and floor. The floor will
// always be visible when toggle on, only the walls facing you will be visible,
// the walls who have their backs to you will become transparent." The classic
// dollhouse cut: look at the room from any corner and the two far walls stand
// behind the ceiling, while the two near ones — which would be between you and
// it — go. COMPLETELY, as the floor does from below: they were a faint 10%
// ghost at first, and "from besides, the walls do not exactly disappear and
// have a tint of ghost" — so a wall with its back to you fades out and is then
// not drawn at all.
//
// Sized to the CEILING ZONE, not to any furnished room: the zone's width and
// length are the walls' plan, its height is theirs. Plain and neutral, so
// nothing competes with what is on the ceiling.
//
// Which walls stand is decided every frame from where the camera is, so it
// follows an orbit, the view cube and Spin alike. Inside the room every wall
// faces you, so all four stand — which is what being in a room looks like.
// The floor is one-sided, facing up: from under it (the Bottom view) it is not
// drawn, so it can never hide the ceiling it is there to give a sense of.
//
// Scenery only. Nothing here takes a click — the ceiling grid owns those — and
// none of it is in the downloaded plan (`planHide`, see shootPlan).

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useStore, DEFAULT_FLOOR_COLOUR, DEFAULT_WALL_COLOUR } from '../lib/store.js'
// The room's edges, when the Outline button is on: a dark slate line round the
// floor and round every wall that is standing. See OUTLINES below.
export const OUTLINE_COLOUR = '#4b5563'

// How much of a wall with its back to you is left: nothing. It fades to this
// and then stops being drawn.
export const WALL_GHOST = 0

/**
 * The four walls of a zone: where each stands, how wide it is, and which way
 * its face points — INTO the room. Pure, so the tests can ask it directly.
 */
export function cutawayWalls(c) {
  const w = c.maxX - c.minX
  const l = c.maxZ - c.minZ
  const h = c.y
  const cx = (c.minX + c.maxX) / 2
  const cz = (c.minZ + c.maxZ) / 2
  return [
    { id: 'z-', width: w, height: h, centre: [cx, h / 2, c.minZ], normal: [0, 0, 1] },
    { id: 'z+', width: w, height: h, centre: [cx, h / 2, c.maxZ], normal: [0, 0, -1] },
    { id: 'x-', width: l, height: h, centre: [c.minX, h / 2, cz], normal: [1, 0, 0] },
    { id: 'x+', width: l, height: h, centre: [c.maxX, h / 2, cz], normal: [-1, 0, 0] },
  ]
}

/**
 * Does this wall face the camera — is the camera on the room's side of it?
 * Measured on the plan only: height has nothing to do with which side of a
 * wall you are on. Exactly on its line counts as facing, so a camera straight
 * above the room sees every wall standing, edge-on.
 */
export const wallFacesCamera = (wall, cam) =>
  (cam.x - wall.centre[0]) * wall.normal[0] + (cam.z - wall.centre[2]) * wall.normal[2] >= 0

export default function CutawayRoom({ room }) {
  const c = room.ceiling
  const walls = useMemo(() => cutawayWalls(c), [c.minX, c.maxX, c.minZ, c.maxZ, c.y]) // eslint-disable-line react-hooks/exhaustive-deps

  // One material per wall, because each fades on its own. Double-sided, so a
  // wall turning its back to you is still seen while it fades out.
  // Pushed back a hair in depth (polygonOffset), so an outline drawn exactly on
  // a surface's edge wins over the surface instead of flickering against it.
  const mats = useMemo(() => walls.map(() => new THREE.MeshStandardMaterial({
    color: DEFAULT_WALL_COLOUR, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  })), [walls])
  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: DEFAULT_FLOOR_COLOUR, roughness: 0.98, metalness: 0, side: THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  }), [])

  // OUTLINES. Asked for: "a button to toggle outline in the room walls/floor".
  // Each surface carries its own four edges, so an outline belongs to its
  // surface and goes with it: a wall that has turned its back to you takes its
  // outline away too, and the floor's is not drawn from below, where the floor
  // is not. EdgesGeometry rather than a wireframe, which would draw the
  // diagonal of every quad.
  const outline = useStore((s) => s.roomOutline)
  const wallEdges = useMemo(() => walls.map((w) => new THREE.EdgesGeometry(new THREE.PlaneGeometry(w.width, w.height))), [walls])
  const floorEdges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(c.maxX - c.minX, c.maxZ - c.minZ)), [c.minX, c.maxX, c.minZ, c.maxZ])
  const lineMats = useMemo(() => walls.map(() => new THREE.LineBasicMaterial({ color: OUTLINE_COLOUR, transparent: true })), [walls])
  const floorLineMat = useMemo(() => new THREE.LineBasicMaterial({ color: OUTLINE_COLOUR }), [])
  const floorLine = useRef(null)
  useEffect(() => () => { wallEdges.forEach((g) => g.dispose()); lineMats.forEach((m) => m.dispose()) }, [wallEdges, lineMats])
  useEffect(() => () => { floorEdges.dispose(); floorLineMat.dispose() }, [floorEdges, floorLineMat])
  // The floor's colour is the viewer's to choose — see the picker in TopBar.
  // Repainted, not rebuilt.
  const floorColour = useStore((s) => s.floorColour)
  useEffect(() => { floorMat.color.set(floorColour) }, [floorMat, floorColour])
  // The walls' colour likewise — all four, standing or not.
  const wallColour = useStore((s) => s.wallColour)
  useEffect(() => { mats.forEach((m) => m.color.set(wallColour)) }, [mats, wallColour])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useEffect(() => () => floorMat.dispose(), [floorMat])

  // A fade rather than a switch, so orbiting past a corner does not flicker.
  // A fading wall stops writing depth, or it would hide the sets behind it;
  // once it is all the way out it is not drawn at all, so no tint is left.
  useFrame((state, dt) => {
    walls.forEach((wall, i) => {
      const m = mats[i]
      const target = wallFacesCamera(wall, state.camera.position) ? 1 : WALL_GHOST
      const next = m.opacity + (target - m.opacity) * Math.min(1, dt * 10)
      m.opacity = Math.abs(target - next) < 0.005 ? target : next
      const solid = m.opacity >= 1
      if (m.transparent === solid) { m.transparent = !solid; m.needsUpdate = true }
      m.depthWrite = solid
      m.visible = m.opacity > 0
      // the wall's outline fades and goes with it
      lineMats[i].opacity = m.opacity
      lineMats[i].visible = m.visible
    })
    // from under the floor, where the floor is not drawn, neither is its outline
    if (floorLine.current) floorLine.current.visible = state.camera.position.y > 0
  })

  const none = () => null
  return (
    <group name="CutawayRoom" userData={{ planHide: true }}>
      <mesh
        name="CutawayFloor"
        material={floorMat}
        position={[(c.minX + c.maxX) / 2, 0, (c.minZ + c.maxZ) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={none}
      >
        <planeGeometry args={[c.maxX - c.minX, c.maxZ - c.minZ]} />
        {outline && <lineSegments ref={floorLine} name="CutawayFloorOutline" geometry={floorEdges} material={floorLineMat} raycast={none} />}
      </mesh>
      {walls.map((wall, i) => (
        <mesh
          key={wall.id}
          name={`CutawayWall:${wall.id}`}
          material={mats[i]}
          position={wall.centre}
          // A plane faces +z; turned to face along the wall's inward normal.
          rotation={[0, Math.atan2(wall.normal[0], wall.normal[2]), 0]}
          raycast={none}
        >
          <planeGeometry args={[wall.width, wall.height]} />
          {outline && <lineSegments name={`CutawayWallOutline:${wall.id}`} geometry={wallEdges[i]} material={lineMats[i]} raycast={none} />}
        </mesh>
      ))}
    </group>
  )
}
