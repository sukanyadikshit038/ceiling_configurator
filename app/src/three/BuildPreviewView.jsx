// The set the sidebar is building, alone, in a small view of its own — the 3D
// half of the live preview (see ui/BuildPreview.jsx).
//
// Built by the same hooks the ceiling's sets are, from the brush rather than a
// placed item, so what is previewed is what a click lays down: the same
// geometry, the same finish, the same rods. Each hook makes its own copy of a
// model, so this view takes nothing from the ceiling.
//
// STILL, AND DRAG TO TURN, as asked: no spin, no zoom, no pan — the card is
// small, and a wheel or a stray drag should not lose the set out of it.
//
// FRAMED BY WHAT IS DRAWN, measured, not worked out per product: the set's
// bounds are read off the scene, and it is framed again whenever they change —
// a longer run, a deeper drop, a model arriving — so nothing is ever cut off.
// Again from the direction it was last turned to, so turning it and then
// changing a field does not snap it back.
//
// One set, unturned: Direction is about the ceiling, not the product, and an X
// × Y is several of this one (the card says so).
//
// AS SOON AS THERE IS SOMETHING TO DRAW — the brush as previewSpec fills it
// (lib/buildPreview): a size not chosen yet at a typical one, and no colour
// yet in a plain grey, on the faces only (`grey`).

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import { setMaxAnisotropy } from '../lib/gpu.js'
import { useStore } from '../lib/store.js'
import { useBaffleGroup } from './useBaffleGroup.js'
import { useTileModel, useTileBlock, useTileFinishes } from './useTileBlock.js'
import { useCloud, useCloudParts, useCloudFinish } from './useCloudModel.js'
import { useFly, useFlyParts, useFlyFinish } from './useFlyModel.js'
import { usePebble, usePebbleParts, usePebbleFinish } from './PebbleSet.jsx'
import { FocusLights } from './CloudFocusView.jsx'
import { previewFrame, boundsKey, previewDirFor, PREVIEW_GREY, FACE_TAGS } from '../lib/buildPreview.js'

// The grey a set wears with no colour chosen yet. One for every preview: it
// never changes, and is never disposed with a set.
const GREY = new THREE.MeshStandardMaterial({ color: PREVIEW_GREY, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })

/**
 * Holds the set, and frames it whenever its bounds change: from where the
 * camera already looks at it, or from `dir` for a new set — its product's own
 * (previewDirFor): baffles at an angle from the front, the rest from below.
 *
 * And with `grey`, puts the plain grey on its faces — the meshes tagged with
 * `tag` — every frame, since a finish hook or a rebuild may hand one a
 * material of its own; and gives them theirs back once a colour is chosen.
 */
function Framed({ tag, grey, dir, children }) {
  const group = useRef(null)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  const size = useThree((s) => s.size)
  const box = useMemo(() => new THREE.Box3(), [])
  const last = useRef(null)
  // Framed yet? This set's own, not the camera's: a new set — another
  // product, a new Framed — starts from its product's view again. Held here
  // rather than reset in an effect, which can run after the first frame has
  // already framed it from the old set's side.
  const framed = useRef(false)

  useFrame(() => {
    if (!group.current) return
    group.current.traverse((o) => {
      if (!o.isMesh || !o.userData?.[tag] || o.userData.pebbleEdge) return
      if (grey) {
        if (o.material !== GREY) { o.userData.ownMaterial = o.material; o.material = GREY }
      } else if (o.userData.ownMaterial) {
        o.material = o.userData.ownMaterial
        delete o.userData.ownMaterial
      }
    })
    if (!controls) return
    box.setFromObject(group.current)
    if (box.isEmpty()) return
    const key = `${boundsKey(box.min.toArray(), box.max.toArray())}|${size.width}x${size.height}`
    if (key === last.current) return
    last.current = key
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const looking = camera.position.clone().sub(controls.target)
    const f = previewFrame({
      centre: sphere.center.toArray(),
      radius: sphere.radius,
      dir: framed.current && looking.lengthSq() > 1e-9 ? looking.normalize().toArray() : dir,
      fov: camera.fov,
      aspect: size.width / Math.max(1, size.height),
    })
    camera.position.set(...f.pos)
    camera.near = f.near
    camera.far = f.far
    camera.updateProjectionMatrix()
    framed.current = true
    controls.target.set(...f.target)
    controls.update()
  })

  return <group ref={group}>{children}</group>
}

function Loading() {
  return (
    <Html center>
      <div className="whitespace-nowrap font-display text-[11px] tracking-wide text-txt-2">Loading the model…</div>
    </Html>
  )
}

function Baffles({ params }) {
  const { group, dropOffset } = useBaffleGroup(params)
  return group ? (
    <group position={[0, dropOffset, 0]}>
      <primitive object={group} />
    </group>
  ) : <Loading />
}

function Tiles({ params }) {
  const model = useTileModel(params)
  const block = useTileBlock(model, { pickable: false, cols: params.cols ?? 1, rows: params.rows ?? 1 })
  useTileFinishes(block, params, model?.tileMm)
  // the rods stand above the block, scaled to its drop as on the ceiling
  const rodSpan = Math.max(0, (params.drop ?? 0) - (model?.faceOffset ?? 0))
  if (!block) return <Loading />
  return (
    <>
      {block.rods && block.rodHeight > 0 && rodSpan > 0 && (
        <group scale={[1, rodSpan / block.rodHeight, 1]}>
          <primitive object={block.rods} />
        </group>
      )}
      <primitive object={block.object} />
    </>
  )
}

function Cloud({ params }) {
  const model = useCloud(params.shape, params.size)
  const parts = useCloudParts(model)
  useCloudFinish(parts, params)
  const drop = Math.max(0, params.drop ?? 0)
  return parts ? (
    <group position={[0, -drop, 0]}>
      <primitive object={parts.object} />
      {parts.wires && parts.wireHeight > 0 && (
        <group scale={[1, drop / parts.wireHeight, 1]}>
          <primitive object={parts.wires} />
        </group>
      )}
    </group>
  ) : <Loading />
}

/** The rods from where the slab would be down to a hung assembly, and the assembly. */
function Hung({ parts, hangers, drop }) {
  if (!parts) return <Loading />
  return (
    <>
      {drop > 0.001 && hangers?.map((h, i) => (
        <mesh key={i} position={[h.x, -drop / 2, h.z]} raycast={() => {}}>
          <boxGeometry args={[h.w, drop, h.d]} />
          <meshStandardMaterial color="#9a9a9a" roughness={0.55} metalness={0.35} />
        </mesh>
      ))}
      <group position={[0, -drop, 0]}>
        <primitive object={parts.object} />
      </group>
    </>
  )
}

function Fly({ params }) {
  const model = useFly(params.size)
  const parts = useFlyParts(model)
  useFlyFinish(parts, model, params)
  return <Hung parts={parts} hangers={model?.hangers} drop={Math.max(0, params.drop ?? 0)} />
}

function Pebble({ params }) {
  const model = usePebble(params.model)
  const parts = usePebbleParts(model)
  // each pebble in its finish, as on the ceiling
  usePebbleFinish(parts, params)
  useEffect(() => () => { parts?.panelMats.forEach((m) => m.dispose()); parts?.edgeMat.dispose() }, [parts])
  return <Hung parts={parts} hangers={model?.hangers} drop={Math.max(0, params.drop ?? 0)} />
}

const PRODUCTS = { baffles: Baffles, tiles: Tiles, clouds: Cloud, fly: Fly, pebble: Pebble }

function Contents({ brush, grey }) {
  const background = useStore((s) => s.background)
  const scene = useThree((s) => s.scene)
  // the ceiling's own backdrop, so a finish is judged against what it will hang in front of
  useEffect(() => { scene.background = new THREE.Color(background) }, [scene, background])
  const Product = PRODUCTS[brush.type] ?? Baffles
  return (
    <>
      <FocusLights />
      {/* A new product is a new set: framed from the start. */}
      <Framed key={brush.type} tag={FACE_TAGS[brush.type] ?? FACE_TAGS.baffles} grey={grey} dir={previewDirFor(brush.type)}>
        <Product params={brush.params} />
      </Framed>
      <OrbitControls makeDefault enableZoom={false} enablePan={false} enableDamping dampingFactor={0.1} />
    </>
  )
}

/**
 * `brush`: what to draw — the sidebar's, as previewSpec fills it. `grey`: no
 * colour chosen yet. `live`: false while the card is away (Preview, the
 * editor, folded), when nothing is drawn.
 */
export default function BuildPreviewView({ brush, grey = false, live = true }) {
  return (
    <Canvas
      shadows={false}
      dpr={[1, 2]}
      frameloop={live ? 'always' : 'never'}
      camera={{ fov: 40, near: 0.01, far: 100 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={(state) => {
        state.gl.outputColorSpace = THREE.SRGBColorSpace
        state.gl.toneMapping = THREE.ACESFilmicToneMapping
        state.gl.toneMappingExposure = 1.05
        setMaxAnisotropy(state.gl.capabilities.getMaxAnisotropy())
        if (import.meta.env.DEV) window.__previewR3f = state
      }}
    >
      <Contents brush={brush} grey={grey} />
    </Canvas>
  )
}
