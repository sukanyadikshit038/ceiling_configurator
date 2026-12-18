// A PERSON ON THE FLOOR, FOR SCALE — "Add a person at the floor for scale
// just to see how it looks", then "I have put a human model in models/human ,
// can you please look at it and try to use it".
//
// The person is the scanned figure the user supplied (FIGURE_MODEL, a 1.70 m
// RenderPeople scan, its colour texture inside the file). It is fetched once
// the scene is up, so it costs the first picture nothing, and shown when it
// has come; until then there is no one there. If it cannot be had (a missing
// file, a failed fetch) a plain grey mannequin of capsules stands in its
// place, so the picture keeps its sense of scale.
//
// It stands on the floor (y = 0) a metre in from the corner of the ceiling
// zone that Home looks toward, turned to face the middle of it, so it is under
// the ceiling where the eye goes and out of the sets' way (figurePlace,
// lib/scaleFigure.js).
//
// It is the picture's, not the ceiling's: it never takes a click (no raycast),
// is left out of the plan picture the sheet and the downloads take
// (`planHide`, lib/sheet.js), and is in no document. SHOW_SCALE_FIGURE takes it
// away in one word.

import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { assetUrl } from '../lib/assets.js'
import {
  FIGURE_HEIGHT_M, FIGURE_MODEL, FIGURE_MODEL_SCALE, FIGURE_MODEL_TURN, figurePlace,
} from '../lib/scaleFigure.js'

const noPick = () => {}

// Fetched and parsed once for the page; each mount shows a clone, which shares
// the geometry and the texture. A failed load is not cached, so a later mount
// tries again.
let person = null
export function loadPerson() {
  if (!person) {
    person = (async () => {
      const res = await fetch(assetUrl(FIGURE_MODEL))
      if (!res.ok) throw new Error(`${FIGURE_MODEL}: HTTP ${res.status}`)
      const buffer = await res.arrayBuffer()
      const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
      const root = new FBXLoader().parse(buffer, '')
      let meshes = 0
      root.traverse((o) => {
        if (!o.isMesh) return
        meshes++
        // The file's Lambert, as a standard material, lit like everything else
        // in the scene; its own colour texture kept.
        const was = [].concat(o.material)
        const now = was.map((m) => new THREE.MeshStandardMaterial({
          map: m.map ?? null, color: m.map ? '#ffffff' : '#8f99a5', roughness: 0.85, metalness: 0,
        }))
        was.forEach((m) => m.dispose())
        o.material = Array.isArray(o.material) ? now : now[0]
        o.castShadow = false
        o.receiveShadow = false
      })
      if (!meshes) throw new Error(`${FIGURE_MODEL}: no mesh in it`)
      // Centimetres to metres, then feet on the floor, centred over its own footprint.
      root.scale.setScalar(FIGURE_MODEL_SCALE)
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
      const holder = new THREE.Group()
      holder.name = 'scale-person'
      holder.rotation.y = FIGURE_MODEL_TURN
      holder.add(root)
      return holder
    })()
    person.catch(() => { person = null })
  }
  return person
}

export default function ScaleFigure({ room }) {
  const [shown, setShown] = useState(null) // the scanned person, once it has come
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    loadPerson().then(
      (p) => {
        if (!live) return
        const copy = p.clone()
        // a clone does not keep an instance's raycast, so it is set on the copy
        copy.traverse((o) => { if (o.isMesh) o.raycast = noPick })
        setShown(copy)
      },
      (e) => {
        if (!live) return
        console.warn(`[scale figure] the person did not load (${e.message}); a mannequin stands in`)
        setFailed(true)
      },
    )
    return () => { live = false }
  }, [])
  const { x, z, turn } = figurePlace(room.ceiling)
  return (
    <group position={[x, 0, z]} rotation={[0, turn, 0]} userData={{ planHide: true, scaleFigure: true }}>
      {shown ? <primitive object={shown} /> : failed ? <Mannequin /> : null}
    </group>
  )
}

/** The stand-in: a grey mannequin, FIGURE_HEIGHT_M tall, of capsules and a sphere. */
function Mannequin() {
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
  // heights, from the floor: legs to 0.89, hips 0.83, shoulders 1.45, head top 1.75
  const part = (g, position, extra = {}) => (
    <mesh geometry={g} material={mat} position={position} raycast={noPick} castShadow={false} receiveShadow={false} {...extra} />
  )
  return (
    <group userData={{ mannequin: true }}>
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
