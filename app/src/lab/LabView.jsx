// The lab's Pebble, in 3D: the real model, on a plain backdrop, each pebble
// wearing the print it was given and laid as lib/pebbleLab.js says.
//
// The same model and parts the ceiling draws (usePebble, usePebbleParts), so a
// print sits here exactly as it would on a placed Pebble. A pebble is chosen
// by a click on it — the pointer's ray met at each pebble's own height, as
// PebbleSet paints one — and a print can be dropped on one (pickAt).

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import { setMaxAnisotropy, maxAnisotropy } from '../lib/gpu.js'
import { SELECT_COLOUR } from '../lib/theme.js'
import { pebbleOnRay } from '../lib/pebble.js'
import { usePebble, usePebbleParts } from '../three/PebbleSet.jsx'
import { printUv } from './pebbleLab.js'

/** Behind the Pebble: a pale ceiling grey, so neither white nor dark prints vanish into it. */
export const LAB_BACKDROP = '#dcdad5'

/** Where the camera looks from, for each view: below and to one side, or straight up. */
const VIEW_DIRS = {
  angled: [0.35, -0.82, 0.45],
  // A hair towards +z, so the front of the room is at the top of the screen,
  // as on the plan — see pebblePlanPoint.
  below: [0, -1, 0.02],
}

/**
 * Each pebble in its print, or the plain colour. One CLONE of a print's
 * texture per pebble, kept while the pebble keeps that print: moving a slider
 * only changes the clone's transform, which costs nothing, where a new clone
 * uploads the whole picture again.
 */
function useLabFinish(parts, placements, textures, plain) {
  const clones = useRef([])
  useEffect(() => {
    if (!parts) return
    parts.panelMats.forEach((m, i) => {
      const pl = placements[i] ?? null
      const base = pl ? textures.get(pl.print) ?? null : null
      const had = clones.current[i]
      if (!base) {
        if (had) { had.tex.dispose(); clones.current[i] = null }
        if (m.map) { m.map = null; m.needsUpdate = true }
        // A print still decoding shows grey, not the plain colour, so it does
        // not look like a pebble left empty.
        m.color.set(pl ? '#bdbab4' : plain)
        return
      }
      if (!had || had.base !== base) {
        had?.tex.dispose()
        const tex = base.clone()
        tex.anisotropy = maxAnisotropy()
        tex.needsUpdate = true
        clones.current[i] = { base, tex }
        m.map = tex
        m.color.set('#ffffff')
        m.needsUpdate = true
      }
      const t = printUv(parts.outlines[i], parts.printSide, pl)
      const tex = clones.current[i].tex
      tex.repeat.set(...t.repeat)
      tex.offset.set(...t.offset)
      tex.center.set(...t.center)
      tex.rotation = t.rotation
    })
  }, [parts, placements, textures, plain])
  // Gone with the parts they were made for.
  useEffect(() => () => {
    clones.current.forEach((c) => c?.tex.dispose())
    clones.current = []
  }, [parts])
}

/** Frames the Pebble from the chosen side, then leaves the camera alone. */
function Framing({ extent, view, resetKey }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  useEffect(() => {
    if (!controls || !extent) return
    const target = new THREE.Vector3(0, -extent.y / 2, 0)
    const tanV = Math.tan(((camera.fov * Math.PI) / 180) / 2)
    const tanH = tanV * camera.aspect
    const dist = Math.max(extent.y / 2 / tanV, extent.z / 2 / tanV, extent.x / 2 / tanH) * 1.35
    const dir = new THREE.Vector3(...(VIEW_DIRS[view] ?? VIEW_DIRS.angled)).normalize()
    camera.position.copy(target).addScaledVector(dir, dist)
    camera.near = Math.max(0.005, dist / 800)
    camera.far = dist * 40
    camera.updateProjectionMatrix()
    controls.target.copy(target)
    controls.minDistance = dist * 0.15
    controls.maxDistance = dist * 5
    controls.update()
  }, [controls, camera, extent, view, resetKey])
  return null
}

const Contents = forwardRef(function Contents({ modelId, placements, textures, plain, selected, onPick, numbers, view, resetKey, onModel }, ref) {
  const { gl, scene, camera } = useThree()
  const model = usePebble(modelId)
  const parts = usePebbleParts(model)
  useLabFinish(parts, placements, textures, plain)
  useEffect(() => { onModel?.(model, parts) }, [model, parts]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { parts?.panelMats.forEach((m) => m.dispose()); parts?.edgeMat.dispose() }, [parts])

  // The chosen pebble glows — but ONLY WHILE IT HAS NO PRINT. A glow tints
  // whatever is under it, and a print is chosen to be judged by its colour:
  // measured, a green print went olive. A printed pebble is marked by its
  // number instead, which stays up when the others are hidden. Never in a
  // saved picture (snapshot).
  const glowing = selected != null && !placements[selected] ? selected : null
  useEffect(() => {
    if (!parts) return
    parts.panelMats.forEach((m, i) => {
      if (i === glowing) { m.emissive.set(SELECT_COLOUR.light); m.emissiveIntensity = 0.22 }
      else { m.emissive.set(0x000000); m.emissiveIntensity = 0 }
    })
  }, [parts, glowing])

  const pick = (origin, dir) => (model?.outlines ? pebbleOnRay(model.outlines, origin.toArray(), dir.toArray()) : null)

  useImperativeHandle(ref, () => ({
    /** The pebble under a point of the page, or null — for a print dropped on the view. */
    pickAt(clientX, clientY) {
      const r = gl.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
      const ray = new THREE.Raycaster()
      ray.setFromCamera(ndc, camera)
      return pick(ray.ray.origin, ray.ray.direction)
    },
    /** The view as it is, as a JPEG, without the glow — the design's picture. */
    async snapshot(width = 960) {
      const glow = parts?.panelMats.map((m) => m.emissiveIntensity) ?? []
      parts?.panelMats.forEach((m) => { m.emissiveIntensity = 0 })
      gl.render(scene, camera)
      const src = gl.domElement
      const c = document.createElement('canvas')
      c.width = width
      c.height = Math.round((width * src.height) / src.width)
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height)
      parts?.panelMats.forEach((m, i) => { m.emissiveIntensity = glow[i] ?? 0 })
      return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86))
    },
  }), [gl, scene, camera, parts, model]) // eslint-disable-line react-hooks/exhaustive-deps

  // A click, not a drag: the view is turned by dragging, so a press that moved
  // is the camera's, and only one that stayed put chooses a pebble.
  const down = useRef(null)
  const extent = model?.extent ?? null

  return (
    <>
      <color attach="background" args={[LAB_BACKDROP]} />
      <hemisphereLight args={['#ffffff', '#cfc9bd', 0.9]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 4, 5]} intensity={0.4} />
      <directionalLight position={[-4, 1, -3]} intensity={0.3} color="#eaf1ff" />
      <directionalLight position={[0, -5, 2]} intensity={0.55} color="#fff4e6" />
      <Framing extent={extent} view={view} resetKey={resetKey} />

      {parts ? (
        <>
          <primitive object={parts.object} />
          {/* What a click lands on: the meshes themselves do not raycast (the
              loader turns it off), so a box round the whole Pebble does. */}
          <mesh
            position={[0, -extent.y / 2, 0]}
            onPointerDown={(e) => { down.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }}
            onPointerUp={(e) => {
              const d = down.current
              down.current = null
              if (!d || Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) > 4) return
              onPick?.(pick(e.ray.origin, e.ray.direction))
            }}
            onPointerMissed={() => { down.current = null }}
          >
            <boxGeometry args={[extent.x, Math.max(0.02, extent.y), extent.z]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          {model.outlines.filter((o) => numbers || o.index === selected).map((o) => (
            <Html key={o.index} position={[o.centre[0], o.y - 0.03, o.centre[1]]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
              <span
                data-lab-number={o.index}
                className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold shadow ${o.index === selected ? 'bg-accent text-on-accent' : 'bg-white/85 text-ink-900'}`}
              >
                {o.index + 1}
              </span>
            </Html>
          ))}
        </>
      ) : (
        <Html center>
          <div className="font-display text-xs tracking-wide text-txt-2">Loading the Pebble…</div>
        </Html>
      )}

      <OrbitControls makeDefault enablePan enableDamping dampingFactor={0.08} />
    </>
  )
})

const LabView = forwardRef(function LabView(props, ref) {
  const [, setReady] = useState(false)
  const opts = useMemo(() => ({ antialias: true, powerPreference: 'high-performance' }), [])
  return (
    <Canvas
      shadows={false}
      dpr={[1, 2]}
      camera={{ fov: 40, near: 0.01, far: 100 }}
      gl={opts}
      onCreated={(state) => {
        state.gl.outputColorSpace = THREE.SRGBColorSpace
        state.gl.toneMapping = THREE.ACESFilmicToneMapping
        state.gl.toneMappingExposure = 1.05
        setMaxAnisotropy(state.gl.capabilities.getMaxAnisotropy())
        if (import.meta.env.DEV) window.__labR3f = state
        setReady(true)
      }}
    >
      <Contents ref={ref} {...props} />
    </Canvas>
  )
})

export default LabView
