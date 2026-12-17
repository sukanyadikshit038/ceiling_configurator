// One Fly, alone, on a plain backdrop — its Isolate view.
//
// Asked for: "we want isolate option for fly too". Like a cloud's, there are no
// parts to reach into: the wings all wear the one fabric, so there is no solo
// toggle and nothing to click. It is here for the FINISH and the HANG — a Fly
// at four metres is a few pixels of cloth, and its Designer Textile cannot be
// judged from there.
//
// The same model, parts and cloth as the ceiling (useFlyModel), the same lights
// and framing as a cloud's Isolate view, and the same rods up from the four
// fixings as FlySet draws, so the drop reads as a height. No slab: like every
// Isolate view, the subject on a plain backdrop and nothing else.

import { useEffect, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
// three.js's own controls: a pinch zooms toward the fingers (pointerOrbit.js)
import { OrbitControls } from './OrbitControls.jsx'
import * as THREE from 'three'
import { setMaxAnisotropy } from '../lib/gpu.js'
import { useStore } from '../lib/store.js'
import { flyExtent } from '../lib/fly.js'
import { FocusLights, FitCamera } from './CloudFocusView.jsx'
import { useFly, useFlyParts, useFlyFinish } from './useFlyModel.js'

function Contents({ item, resetKey }) {
  const background = useStore((s) => s.background)
  const scene = useThree((s) => s.scene)

  const model = useFly(item.params.size, item.params.mirrored)
  const parts = useFlyParts(model)
  useFlyFinish(parts, model, item.params)

  useEffect(() => { scene.background = new THREE.Color(background) }, [scene, background])

  const plan = flyExtent(item.params)
  const extent = model?.extent ?? { x: plan.length, y: 0.363, z: plan.width }
  const boxH = Math.max(0.02, extent.y)
  const drop = Math.max(0, item.params.drop ?? 0)
  // Turned as it is on the ceiling, so Rotate in the header visibly turns it.
  const turn = ((item.rot ?? 0) * Math.PI) / 180

  // The whole thing INCLUDING its rods, as a cloud's view takes its wire: the
  // drop is part of what is being judged.
  //
  // Across, by its plan DIAGONAL and a little over, not its longer side as a
  // cloud is framed: four splayed wings seen from below at an angle reach out
  // to the corners, and framed by the side the nearest wing ran off the edge.
  const across = Math.hypot(extent.x, extent.z) * 1.15
  const boxRef = useRef({ l: 1, w: 1, h: 1, target: [0, 0, 0] })
  boxRef.current = {
    l: across,
    w: across,
    h: boxH + drop,
    target: [0, -(boxH + drop) / 2, 0],
  }

  return (
    <>
      <FocusLights />
      <FitCamera boxRef={boxRef} resetKey={resetKey} />

      <group rotation={[0, turn, 0]}>
        {/* The rods from where the slab would be down to the assembly, as
            FlySet draws them. */}
        {parts && drop > 0.001 && model?.hangers?.map((h, i) => (
          <mesh key={i} position={[h.x, -drop / 2, h.z]} raycast={() => {}}>
            <boxGeometry args={[h.w, drop, h.d]} />
            <meshStandardMaterial color="#9a9a9a" roughness={0.55} metalness={0.35} />
          </mesh>
        ))}

        {parts ? (
          <group position={[0, -drop, 0]}>
            <primitive object={parts.object} />
          </group>
        ) : (
          <Html center>
            <div className="font-display text-xs tracking-wide text-txt-2">Loading the model…</div>
          </Html>
        )}

        {/* NO FRAME ROUND IT — asked for as "remove the red border for when
            models go in isolate". The Fly is the only thing in the view. */}
      </group>

      {/* the wheel zooms to the pointer, as the main view does (Scene.jsx) */}
      <OrbitControls makeDefault enablePan enableDamping dampingFactor={0.08} zoomToCursor />
    </>
  )
}

export default function FlyFocusView({ item, resetKey }) {
  return (
    <Canvas
      shadows={false}
      dpr={[1, 2]}
      camera={{ fov: 50, near: 0.01, far: 100 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={(state) => {
        state.gl.outputColorSpace = THREE.SRGBColorSpace
        state.gl.toneMapping = THREE.ACESFilmicToneMapping
        state.gl.toneMappingExposure = 1.05
        setMaxAnisotropy(state.gl.capabilities.getMaxAnisotropy())
        if (import.meta.env.DEV) window.__flyFocusR3f = state
      }}
    >
      <Contents item={item} resetKey={resetKey} />
    </Canvas>
  )
}
