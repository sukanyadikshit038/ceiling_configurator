// A PERSON ON THE FLOOR, FOR SCALE — "Add a person at the floor for scale
// just to see how it looks".
//
// A plain mannequin, 1.75 m, in a mid grey that reads on the white and the
// grey background alike: made of capsules and a sphere rather than a model,
// so it costs no download and no file. It stands on the floor (y = 0) a metre
// in from the corner of the ceiling zone that Home looks toward, turned to
// face the middle of it, so it is under the ceiling where the eye goes and out
// of the sets' way (figurePlace, lib/scaleFigure.js).
//
// It is the picture's, not the ceiling's: it never takes a click (no raycast),
// is left out of the plan picture the sheet and the downloads take
// (`planHide`, lib/sheet.js), and is in no document. SHOW_SCALE_FIGURE takes it
// away in one word.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { FIGURE_HEIGHT_M, figurePlace } from '../lib/scaleFigure.js'

const noPick = () => {}

export default function ScaleFigure({ room }) {
  const c = room.ceiling
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8f99a5', roughness: 0.85, metalness: 0 }), [])
  const geo = useMemo(() => ({
    leg: new THREE.CapsuleGeometry(0.065, 0.74, 6, 12),
    foot: new THREE.BoxGeometry(0.1, 0.06, 0.24),
    torso: new THREE.CapsuleGeometry(0.16, 0.36, 8, 16),
    neck: new THREE.CylinderGeometry(0.05, 0.055, 0.1, 12),
    head: new THREE.SphereGeometry(0.105, 20, 14),
    arm: new THREE.CapsuleGeometry(0.045, 0.56, 6, 10),
  }), [])
  useEffect(() => () => { mat.dispose(); Object.values(geo).forEach((g) => g.dispose()) }, [mat, geo])
  const { x, z, turn } = figurePlace(c)
  // heights, from the floor: legs to 0.89, hips 0.83, shoulders 1.45, head top 1.75
  const part = (g, position, extra = {}) => (
    <mesh geometry={g} material={mat} position={position} raycast={noPick} castShadow={false} receiveShadow={false} {...extra} />
  )
  return (
    <group position={[x, 0, z]} rotation={[0, turn, 0]} userData={{ planHide: true, scaleFigure: true }} data-scale-figure>
      {part(geo.leg, [-0.095, 0.455, 0])}
      {part(geo.leg, [0.095, 0.455, 0])}
      {part(geo.foot, [-0.095, 0.03, 0.05])}
      {part(geo.foot, [0.095, 0.03, 0.05])}
      {part(geo.torso, [0, 1.15, 0], { scale: [1, 1, 0.62] })}
      {part(geo.neck, [0, 1.52, 0])}
      {part(geo.head, [0, FIGURE_HEIGHT_M - 0.105, 0])}
      {part(geo.arm, [-0.215, 1.095, 0], { rotation: [0, 0, -0.08] })}
      {part(geo.arm, [0.215, 1.095, 0], { rotation: [0, 0, 0.08] })}
    </group>
  )
}
