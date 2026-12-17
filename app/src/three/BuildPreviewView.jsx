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
// One set — an X × Y is several of this one (the card says so) — TURNED TO ITS
// DIRECTION, as on the ceiling: "vertical horizontal direction needs to be
// visually represented in the product view, right now, either its horizontal
// or vertical, it looks the same". A baffle run is turned by its `rot` the way
// BaffleSet turns a placed one, under a camera that stays put, so Horizontal
// swings the run a quarter round in front of you and it lies as it will on
// the ceiling from the ceiling's own opening angle (the view cube's Front,
// turned toward its Right). It was drawn unturned, so the two looked the same.
//
// AS SOON AS THERE IS SOMETHING TO DRAW — the brush as previewSpec fills it
// (lib/buildPreview): a size not chosen yet at a typical one, and no colour
// yet in a plain grey, on the faces only (`grey`).

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { setMaxAnisotropy } from '../lib/gpu.js'
import { useStore } from '../lib/store.js'
import { useBaffleGroup } from './useBaffleGroup.js'
import { useTileModel, useTileBlock, useTileFinishes } from './useTileBlock.js'
import { useCloud, useCloudParts, useCloudFinish } from './useCloudModel.js'
import { useFly, useFlyParts, useFlyFinish } from './useFlyModel.js'
import { usePebble, usePebbleParts, usePebbleFinish } from './PebbleSet.jsx'
import { FocusLights } from './CloudFocusView.jsx'
import { previewFrame, boundsKey, previewDirFor, PREVIEW_GREY, FACE_TAGS, suspensionRuler, rulerSegments } from '../lib/buildPreview.js'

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
      if (!o.isMesh || !(o.userData?.[tag] || o.userData?.cloudFinish) || o.userData.pebbleEdge || o.userData.cloudEdge) return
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

/** Flat [x, y, z, ...] as [x, y, z] points, as drei's Line takes them. */
const triples = (flat) => {
  const out = []
  for (let i = 0; i < flat.length; i += 3) out.push([flat[i], flat[i + 1], flat[i + 2]])
  return out
}

// The ruler's ink: dark, as the first ruler was — "change the color back to
// the first variation of the ruler" — to read on the light backdrop and the
// grey alike.
const RULER_INK = '#2b3340'
// A pale halo round the figure in place of a pill: "u don't have to highlight
// the suspension number with a solid background". It keeps the dark figure
// readable where it crosses a fin or a rod.
const RULER_HALO = '0 0 2px rgba(255,255,255,0.95), 0 0 4px rgba(255,255,255,0.85)'

/**
 * THE SUSPENSION, AS A RULER — one, just past the front fin's right-hand end
 * and out in front of its face (see suspensionRuler in lib/buildPreview): a
 * dimension line from the ceiling to the top of the fin, its arrowheads
 * against a line out from the fin's face at each end, light ticks every
 * 100 mm, and the figure beside it.
 *
 * In real pixels (drei's Line), a little over one — "thin it a lil bit" from
 * the 1.75 it was. Drawn over the fins (depthTest off), as the ceiling's
 * dimensions are, so a fin turned in front of it never hides it. Inside the
 * framed group, so the framing keeps it in view as it does the set.
 */
function SuspensionRuler({ ruler }) {
  const seg = useMemo(() => rulerSegments(ruler), [ruler])
  const lines = useMemo(() => triples(seg.lines), [seg])
  const ticks = useMemo(() => triples(seg.ticks), [seg])
  return (
    <>
      <Line points={lines} segments color={RULER_INK} lineWidth={1.25} depthTest={false} renderOrder={10} raycast={() => null} />
      {ticks.length > 0 && (
        <Line points={ticks} segments color={RULER_INK} lineWidth={1} transparent opacity={0.5} depthTest={false} renderOrder={10} raycast={() => null} />
      )}
      {/* Room above the ceiling for the figure, so the framing — which reads
          the drawn bounds — never cuts it off. Not drawn. */}
      <mesh visible={false} position={[ruler.x, ruler.reach * 1.5, ruler.z]} raycast={() => null}>
        <boxGeometry args={[0.001, 0.001, 0.001]} />
      </mesh>
      {/* THE FIGURE ABOVE THE RULER, over its top arrow. Beside it, at
          mid-height, the rods ran through it from one angle or another, now
          it has no background; above the ceiling nothing hangs, so nothing
          ever crosses it. */}
      <Html position={[ruler.x, 0, ruler.z]} zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
        <div
          data-suspension-ruler={ruler.fin}
          className="flex select-none flex-col items-center whitespace-nowrap leading-none"
          style={{
            color: RULER_INK,
            textShadow: RULER_HALO,
            transform: 'translate(-50%, calc(-100% - 6px))',
          }}
        >
          <span className="text-[7.5px] font-semibold uppercase tracking-[0.08em] opacity-70">Suspension</span>
          <span data-suspension-mm className="mt-[2px] text-[11px] font-semibold tabular-nums">{ruler.mm} mm</span>
        </div>
      </Html>
    </>
  )
}

function Baffles({ params }) {
  const { group, dropOffset } = useBaffleGroup(params)
  // The run's right-hand end and its front face, measured off what is drawn,
  // so the ruler stands just in front of the fin whatever its model or size.
  //
  // IN THE RUN'S OWN FRAME, not the world's: the run is turned to its
  // direction, and its world bounds would put the ruler at the wrong end. The
  // box is taken back through whatever holds it — the turn and the drop — and
  // a quarter turn takes a box to a box, so nothing is lost on the way.
  const ruler = useMemo(() => {
    if (!group) return null
    group.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(group)
    if (box.isEmpty()) return null
    if (group.parent) box.applyMatrix4(group.parent.matrixWorld.clone().invert())
    return suspensionRuler(params, { xMin: box.min.x, xMax: box.max.x, zMax: box.max.z })
  }, [group, params])
  // Turned as BaffleSet turns a placed run, the ruler with it, so it stays at
  // the front fin's end whichever way the run lies.
  const turn = ((params.rot ?? 0) * Math.PI) / 180
  return group ? (
    <group rotation={[0, turn, 0]}>
      <group position={[0, dropOffset, 0]}>
        <primitive object={group} />
      </group>
      {ruler && <SuspensionRuler ruler={ruler} />}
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
  const model = useFly(params.size, params.mirrored)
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

/** The product view's pixel ratio: the screen's, but 2 at least and 3 at most — see the Canvas. */
export const PREVIEW_DPR = [2, 3]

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
      // DRAWN AT TWICE THE SCREEN'S PIXELS AT LEAST, three at most: "these
      // pixels are getting distorted". At [1, 2] a 1x screen drew it 1:1, and
      // the suspension wires — under a pixel wide at this size — broke into
      // dashes, the fins' edges into steps. Twice over and shrunk to fit is
      // supersampling: cheap on a 320 px card, and smooth.
      dpr={PREVIEW_DPR}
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
