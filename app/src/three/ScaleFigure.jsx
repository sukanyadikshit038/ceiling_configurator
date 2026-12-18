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
//
// HOVERED, IT SAYS ITS HEIGHT, and nothing else: "on hovering the model, just
// show its height". A label over the head, "1700 mm". Found by a ray of its
// own on the canvas (useHovered), not by the scene's pointer events, so the
// person still takes no click: a click on it selects nothing and does not
// count as a click on something.

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { assetUrl } from '../lib/assets.js'
import {
  FIGURE_HEIGHT_M, FIGURE_MODEL, FIGURE_MODEL_SCALE, FIGURE_MODEL_TURN, figurePlace, figureHeightLabel,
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
      // how tall, as measured on the file — what hovering it says
      holder.userData.heightM = box.max.y - box.min.y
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
  const group = useRef(null)
  const hovered = useHovered(group)
  const height = shown ? shown.userData.heightM ?? null : failed ? FIGURE_HEIGHT_M : null
  return (
    <group ref={group} position={[x, 0, z]} rotation={[0, turn, 0]} userData={{ planHide: true, scaleFigure: true }}>
      {shown ? <primitive object={shown} /> : failed ? <Mannequin /> : null}
      {hovered && height != null && (
        <Html position={[0, height + 0.14, 0]} center zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
          <div
            data-figure-height
            data-scene-label
            className="select-none whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
            style={{ background: 'rgba(14,17,22,0.86)', color: '#e9edf2', border: '1px solid rgba(233,237,242,0.33)' }}
          >
            {figureHeightLabel(height)}
          </div>
        </Html>
      )}
    </group>
  )
}

/**
 * Whether the pointer is over the person — tested with a ray of its own on
 * the canvas, once a frame at most, against the person's own meshes. Their
 * `raycast` is switched off so the scene's events pass through them; the
 * class's own is called here instead. Not while a button is down (a drag or
 * an orbit passing over it), nor while it is hidden (the plan picture).
 */
function useHovered(group) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const [hovered, setHovered] = useState(false)
  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const hits = []
    let at = null
    let frame = 0
    const test = () => {
      frame = 0
      const g = group.current
      let seen = !!(g && at)
      for (let o = g; seen && o; o = o.parent) if (!o.visible) seen = false
      if (!seen) { setHovered(false); return }
      const r = el.getBoundingClientRect()
      ndc.set(((at.x - r.left) / r.width) * 2 - 1, -((at.y - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      hits.length = 0
      g.traverse((o) => { if (o.isMesh) Object.getPrototypeOf(o).raycast.call(o, ray, hits) })
      setHovered(hits.length > 0)
    }
    const move = (e) => {
      if (e.buttons) { at = null; setHovered(false); return }
      at = { x: e.clientX, y: e.clientY }
      if (!frame) frame = requestAnimationFrame(test)
    }
    const leave = () => { at = null; setHovered(false) }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [gl, camera, group])
  return hovered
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
