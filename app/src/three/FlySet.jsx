// One placed Fly.
//
// Picking and dragging are CloudSet's, wholesale — a Fly behaves like anything
// else once it is down. Two things are its own:
//
//   the WINGS take the finish, and nothing else does. A cloud is one panel with
//   two sides; a Fly is four or eight separate pieces of felt on a hardware
//   frame, and the frame is steel. So the fabric goes on the meshes build-fly
//   flagged and the rest keeps the grey it was built with.
//
//   the SUSPENSION is drawn, not scaled. A Fly's own suspension is modelled —
//   a fixing, a rod, a bracket, stacked, with the frame threaded through it —
//   and it reaches the top of the assembly, so at a drop of zero it touches the
//   slab. At any other drop the whole thing moves down and nothing bridges the
//   gap: four rods stopping in mid-air under an empty ceiling, which is what
//   "the model is not touching the ceiling" was.
//
//   A cloud scales its wire because a cloud HAS one wire. This has a stack of
//   separate parts, and stretching those in place would pull them away from each
//   other. So the assembly stays rigid and an extension is drawn above it, at
//   the four points the model itself hangs from — see hangersOf in lib/fly.
//
//   ONE WING AT A TIME, as a Pebble is a pebble at a time — "same like
//   pebble": with the paint tool a left click paints the wing under the
//   pointer and a right click the whole Fly; the wing chosen in the editor,
//   the one under the paint and the ones a lit colour chip counts glow.

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useStore, useAccent, bomHighlightOf } from '../lib/store.js'
import EditChip from './EditChip.jsx'
import Hairline from './Hairline.jsx'
import TurnHandles, { overTurnHandle, CLASH_COLOUR } from './TurnHandles.jsx'
import { registerPieces } from './pieceRegistry.js'
import { paintDown, paintCursor, painting } from './paintPointer.js'
import { isLeft } from './pointer.js'
import { BoxOutline, BOM_HIGHLIGHT } from './Outline.jsx'
import { footprint, pointToCell } from '../lib/grid.js'
import { flyExtent, SINGLE_FLY_WIRE_M } from '../lib/fly.js'
import { pebbleOnRay } from '../lib/pebble.js'
import { turnedOutlines } from '../lib/pieceTurns.js'
// The model, its parts and its cloth, shared with the Isolate view.
import { useFly, useFlyParts, useFlyFinish } from './useFlyModel.js'

export default function FlySet({ item, g }) {
  // The selection colour follows the theme; see lib/theme.js.
  const accent = useAccent()
  const selectedIds = useStore((s) => s.selectedIds)
  const tool = useStore((s) => s.tool)
  const select = useStore((s) => s.select)
  const dragTo = useStore((s) => s.dragTo)
  // A refusal must not outlive the drag that caused it — see dragBlocked
  // in the store. Called wherever this component forgets the drag.
  const beginDrag = useStore((s) => s.beginDrag)
  const endDrag = useStore((s) => s.endDrag)
  const spacePan = useStore((s) => s.spacePan)
  const preview = useStore((s) => s.preview)

  const controls = useThree((s) => s.controls)
  // One hover across the whole ceiling, held in the store so the edit chip
  // can keep it while the pointer crosses onto it — see EditChip.
  const hovered = useStore((s) => s.hoverId === item.id)
  const hover = useStore((s) => s.hover)
  const unhover = useStore((s) => s.unhover)
  const drag = useRef(null)

  const selected = selectedIds.includes(item.id)
  // What the lit BOM line counts of this set — 'all', or fin indexes. See
  // bomHighlightOf: the same array back every time, so this re-renders only
  // when the highlight or the ceiling actually changes.
  const lit = useStore((s) => bomHighlightOf(s.items, s.bomHighlight).get(item.id) ?? null)
  const model = useFly(item.params.size, item.params.mirrored)
  const parts = useFlyParts(model)

  // Its pieces, for a turn stepped or typed in the sidebar to be tested as a
  // dragged one is (three/pieceRegistry) — this canvas's scene only.
  const sceneOf = useThree((s) => s.scene)
  useEffect(() => (parts?.object && parts.pivots ? registerPieces(item.id, { scene: sceneOf, host: parts.object, pivots: parts.pivots }) : undefined),
    [item.id, parts, sceneOf])
  useFlyFinish(parts, model, item.params)
  // The wing chosen in the editor's plan of this Fly, if it is this one — the
  // store's part pick, shared with the Pebble's.
  const picked = useStore((s) => (s.pebblePick?.id === item.id ? s.pebblePick.index : null))
  // The piece with the turn handles on it, if it is one of this set's — see TurnHandles.
  const turning = useStore((s) => (s.turnPick?.id === item.id ? s.turnPick.index : null))
  // ...and touching something mid-drag: that piece glows red (TurnHandles).
  const clashing = useStore((s) => (s.turnClash?.id === item.id ? s.turnClash.index : null))
  // The wing under the pointer while painting — what a left click paints.
  const [paintOver, setPaintOver] = useState(null)
  const inner = useRef(null)
  const rightDown = useRef(null)

  // LIT, a wing at a time, as a Pebble's pebbles are: a glow on its own
  // material. The whole Fly is still a box when its schedule line is lit.
  const litOnes = Array.isArray(lit) ? lit : []
  const glow = (parts?.wingMats ?? []).map((_, i) => (
    i === clashing ? 'clash' : i === paintOver || i === picked || i === turning ? 'pick' : litOnes.includes(i) ? 'bom' : ''
  )).join('|')
  useEffect(() => {
    if (!parts) return
    const how = glow.split('|')
    parts.wingMats.forEach((m, i) => {
      if (how[i] === 'clash') { m.emissive.set(CLASH_COLOUR); m.emissiveIntensity = 0.85 }
      else if (how[i] === 'pick') { m.emissive.set(accent); m.emissiveIntensity = 0.45 }
      else if (how[i] === 'bom') { m.emissive.set(BOM_HIGHLIGHT); m.emissiveIntensity = 0.5 }
      else { m.emissive.set(0x000000); m.emissiveIntensity = 0 }
    })
  }, [parts, glow, accent])

  /** The wing under the pointer: the ray in the Fly's own frame, met at each wing's height. */
  const wingUnder = (e) => {
    if (!inner.current || !model?.outlines) return null
    inner.current.updateWorldMatrix(true, false)
    const ray = e.ray.clone().applyMatrix4(inner.current.matrixWorld.clone().invert())
    // Each wing where it is turned to (pieceTurns), not where it was drawn.
    return pebbleOnRay(turnedOutlines(model.outlines, item.params.pieceTurns), ray.origin.toArray(), ray.direction.toArray())
  }

  const fp = footprint(item, g)
  const x = g.originX + (fp.i0 + fp.ci / 2) * g.pitch
  const z = g.originZ + (fp.j0 + fp.cj / 2) * g.pitch

  const plan = flyExtent(item.params)
  const extent = model?.extent ?? { x: plan.length, y: 0.363, z: plan.width }
  const boxH = Math.max(0.02, extent.y)
  const drop = Math.max(0, item.params.drop ?? 0)
  const midY = -drop - boxH / 2

  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -g.y), [g.y])
  const cellUnder = (e) => {
    const hit = new THREE.Vector3()
    if (!e.ray.intersectPlane(dragPlane, hit)) return null
    return pointToCell(hit.x, hit.z, g)
  }

  const onDown = (e) => {
    // A RIGHT press with the paint tool is remembered — let go without moving,
    // it paints the whole Fly (onUp). Not stopped: a right drag still pans.
    if (painting() && (e.button ?? e.nativeEvent?.button) === 2 && !spacePan) {
      rightDown.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }
      return
    }
    // The left button only — right and middle go on to the camera. See pointer.js.
    if (!isLeft(e)) return
    // A press on a turn handle is the handle's, not a move of the set.
    if (overTurnHandle(e)) return
    if (spacePan) return
    // THE PAINT TOOL, A WING AT A TIME: a left click paints (or picks) the
    // wing under it. Over the frame there is no wing, and it says how to
    // paint the whole.
    if (painting()) {
      e.stopPropagation()
      const s = useStore.getState()
      const at = wingUnder(e)
      if (at != null) s.paintClick(item.id, at, { onCeiling: true })
      else s.sayPaint('Click on a wing to paint it — or right-click to paint the whole Fly.', false)
      return
    }
    if (paintDown(e, item.id)) return
    e.stopPropagation()
    select(item.id, {
      additive: !!(e.nativeEvent?.shiftKey ?? e.shiftKey),
      only: !!(e.nativeEvent?.altKey ?? e.altKey),
      // A press on one of several selected keeps them all, so the drag moves
      // them together; let go without moving, it narrows to this one.
      press: true,
    })
    if (tool === 'obstruct') return
    const c = cellUnder(e)
    if (!c) return
    drag.current = { di: item.cell[0] - c[0], dj: item.cell[1] - c[1] }
    // Where it was, and one undo step for the whole drag — see beginDrag.
    beginDrag(item.id)
    if (controls) controls.enabled = false
    e.target.setPointerCapture?.(e.pointerId)
    document.body.style.cursor = 'grabbing'
  }

  const onMove = (e) => {
    // Re-asserted on every move, not only on the way in: coming back off the
    // edit chip is no pointer-over as far as the canvas knows, and the hover
    // the chip let go of would lapse with the pointer still on the set.
    if (!spacePan) hover(item.id)
    // While painting, the wing under the pointer is lit, and the cursor says
    // whether the paint will go on IT.
    if (!spacePan && painting()) {
      const at = wingUnder(e)
      if (at !== paintOver) setPaintOver(at)
      const v = at == null ? null : useStore.getState().paintVerdict(item.id, at, { onCeiling: true })
      document.body.style.cursor = v === 'ok' ? 'copy' : v === 'pick' ? 'crosshair' : v ? 'not-allowed' : 'default'
    } else if (paintOver != null) setPaintOver(null)
    // A paint picked since the pointer came in changes the answer.
    if (!spacePan && !painting()) { const pc = paintCursor(item.id); if (pc) document.body.style.cursor = pc }
    if (!drag.current) return
    e.stopPropagation()
    const c = cellUnder(e)
    if (!c) return
    dragTo(item.id, c[0] + drag.current.di, c[1] + drag.current.dj)
  }

  const onUp = (e) => {
    // The right press let go: a click if it barely moved — the whole Fly.
    if (rightDown.current && (e.button ?? e.nativeEvent?.button) === 2) {
      const d = rightDown.current
      rightDown.current = null
      if (painting() && Math.hypot(e.nativeEvent.clientX - d.x, e.nativeEvent.clientY - d.y) < 4) {
        e.stopPropagation()
        useStore.getState().paintClick(item.id)
      }
      return
    }
    if (!drag.current) return
    e.stopPropagation()
    e.target.releasePointerCapture?.(e.pointerId)
    drag.current = null
    endDrag()
    if (controls) controls.enabled = true
    document.body.style.cursor = 'grab'
  }

  // A DOUBLE-CLICK ON A WING puts the turn handles on it — Fusion's Move/Copy,
  // for one piece (TurnHandles). Over the frame there is no wing, and nothing
  // happens. Selects the set too: the handles go with the selection.
  const onDoubleClick = (e) => {
    if (spacePan || preview || painting() || tool !== 'select' || overTurnHandle(e)) return
    const at = wingUnder(e)
    if (at == null) return
    e.stopPropagation()
    // a double-click ends as a drag of no cells; make sure it is over
    drag.current = null
    endDrag()
    if (controls) controls.enabled = true
    document.body.style.cursor = ''
    useStore.getState().setTurnPick({ id: item.id, index: at })
  }

  // `setId` is how the DXF export finds this set's meshes — see lib/dxf.js.
  return (
    <group position={[x, g.y, z]} rotation={[0, ((item.rot ?? 0) * Math.PI) / 180, 0]} userData={{ setId: item.id }}>
      {/* The rod from the slab down to the assembly. Drawn at the fixing's own
          section, so it reads as the same rod continuing rather than a
          different part arriving. Nothing at all at a drop of zero, where the
          model already touches. */}
      {parts && drop > 0.001 && model?.hangers?.map((h, i) => {
        // A single fly hangs from a ceiling plate, so the rod starts under
        // it and runs to the top of what hangs (hangGap below the slab).
        const run = drop + (model.hangGap ?? 0)
        // And on a THIN WIRE, not the rod a Fly set has: "the suspension will
        // be a thin wire" (SINGLE_FLY_WIRE_M across).
        if (model.canopy) {
          return (
            <mesh key={i} position={[h.x, -run / 2, h.z]}>
              <cylinderGeometry args={[SINGLE_FLY_WIRE_M / 2, SINGLE_FLY_WIRE_M / 2, run, 8]} />
              <meshStandardMaterial color="#8a8a8a" roughness={0.45} metalness={0.6} />
              {/* never in pieces when thinner than a pixel (lib/hairline) */}
              <Hairline length={run} colour="#8a8a8a" />
            </mesh>
          )
        }
        return (
          <mesh key={i} position={[h.x, -run / 2, h.z]}>
            <boxGeometry args={[h.w, run, h.d]} />
            <meshStandardMaterial color="#9a9a9a" roughness={0.55} metalness={0.35} />
            <Hairline length={run} colour="#9a9a9a" />
          </mesh>
        )
      })}
      {/* A single fly's ceiling plate, on the ceiling whatever the drop. */}
      {parts?.canopy && <primitive object={parts.canopy} />}

      {parts && (
        <group ref={inner} position={[0, -drop, 0]}>
          <primitive object={parts.object} />
        </group>
      )}

      {(selected || hovered) && (
        <BoxOutline
          l={extent.x} h={boxH} w={extent.z} position={[0, midY, 0]}
          color={selected ? accent : '#ffffff'}
          opacity={selected ? 1 : 0.35}
        />
      )}

      {/* Lit from the BOM tiles: a whole item is one unit of its line. A
          shade larger than the selection's box, so both show when both apply. */}
      {lit === 'all' && (
        <BoxOutline
          l={extent.x * 1.04} h={boxH * 1.04} w={extent.z * 1.04} position={[0, midY, 0]}
          color={BOM_HIGHLIGHT} opacity={1}
        />
      )}

      {hovered && <EditChip item={item} position={[0, midY, 0]} />}

      {/* The turn handles, on the one wing double-clicked — while its set is
          selected, and never in preview or with another tool in hand. */}
      {parts && turning != null && selected && !preview && tool === 'select' && parts.pivots?.[turning] && (
        <TurnHandles item={item} index={turning} pivot={parts.pivots[turning]} host={parts.object} noun="Wing" />
      )}

      {!preview && (
        <mesh
          position={[0, midY, 0]}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onDoubleClick={onDoubleClick}
          onPointerOver={(e) => {
            if (spacePan) return
            e.stopPropagation()
            hover(item.id)
            document.body.style.cursor = paintCursor(item.id) ?? 'grab'
          }}
          onPointerOut={() => { unhover(item.id); setPaintOver(null); document.body.style.cursor = '' }}
        >
          <boxGeometry args={[extent.x, boxH, extent.z]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}
