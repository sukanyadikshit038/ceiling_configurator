// One placed Pebble.
//
// FlySet's, with a different finish: picking, dragging, the drawn suspension
// and the outlines are the same, because a Pebble is the same kind of thing —
// one rigid assembly hung from its own fixings. What is its own:
//
//   the PEBBLES take the colour, and nothing else does — a flat Solid PET
//   colour, matte, no map, the way a PET baffle is drawn (see feltFinMaterial
//   in lib/baffle). The rails and fittings stay steel.
//
//   each pebble's EDGE is white whatever the colour: the 5 mm band round its
//   middle, the one surface that faces sideways ("5mm band"). The loader hands
//   it over as meshes of its own, tagged pebbleEdge — see "the white edge" in
//   lib/pebble.js.
//
//   the panels are drawn from BOTH SIDES. A pebble's domed shells are open
//   surfaces, one face thick, and a one-sided shell seen from behind is not
//   drawn at all.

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
import { subscribeTextile } from '../lib/textiles.js'
import { subscribeStatement } from '../lib/pebbleStatement.js'
import { maxAnisotropy } from '../lib/gpu.js'
import { pebblePresetFor, PRESET_MODELS } from '../lib/pebblePresets.js'
import { turnedOutlines } from '../lib/pieceTurns.js'
import { pivotPieces, usePieceTurns } from './pieceTurns.js'
import {
  loadPebbleModel, pebbleModel, subscribePebbleModel, pebbleFor, pebbleExtent,
  pebbleColourOf, pebbleColourAt, pebbleOnRay, PEBBLE_EDGE_COLOUR, pebbleClothTexture,
  pebbleStatementTexture, pebblePrintSide, pebblePrintReach, pebbleClothCuts, pebbleWingFit, PEBBLE_CLOTH,
} from '../lib/pebble.js'

/** The Pebble for a model id, loaded once and shared. */
export function usePebble(modelId) {
  const id = modelId != null && pebbleFor(modelId) ? modelId : null
  const [model, setModel] = useState(() => (id ? pebbleModel(id) : null))
  useEffect(() => {
    setModel(id ? pebbleModel(id) : null)
    const off = subscribePebbleModel(() => setModel(id ? pebbleModel(id) : null))
    if (id) loadPebbleModel(id)
    return off
  }, [id])
  return model
}

/**
 * A private copy, with the pebbles on materials of their own. Cloned because
 * an Object3D has one parent; the geometry is shared.
 *
 * ONE MATERIAL PER PEBBLE, since a pebble can wear a colour of its own — see
 * "one pebble's own colour" in lib/pebble.js. It was one for all eight while
 * they were one colour. Each pebble's meshes (its skins and face, by the
 * `pebbleIndex` the loader gives them) share its material, so the eight
 * still cannot disagree with themselves.
 */
export function usePebbleParts(model) {
  return useMemo(() => {
    if (!model) return null
    const object = model.object.clone(true)
    const panelMats = Array.from({ length: model.pebbles ?? 8 }, () => new THREE.MeshStandardMaterial({
      color: 0xb0aca3, roughness: 0.96, metalness: 0, side: THREE.DoubleSide,
    }))
    // The same matte as the pebbles, in white, and never recoloured.
    const edgeMat = new THREE.MeshStandardMaterial({
      color: PEBBLE_EDGE_COLOUR, roughness: 0.96, metalness: 0, side: THREE.DoubleSide,
    })
    object.traverse((o) => {
      if (!o.isMesh) return
      o.raycast = () => {}
      if (o.userData?.pebbleEdge) o.material = edgeMat
      else if (o.userData?.pebblePanel) o.material = panelMats[o.userData.pebbleIndex ?? 0] ?? panelMats[0]
    })
    // Where each pebble is, for a Statement Solution print laid on it alone,
    // and the one size every print is laid at — see "the prints" in lib/pebble.
    // And where each is cut from a fabric's sheet, when the whole does not fit
    // one (the Flower): null for the Pebble, laid flat across it.
    const outlines = model.outlines ?? []
    // Each pebble under a pivot of its own, so it can be turned alone — see
    // lib/pieceTurns. Level, it is drawn exactly where it was.
    const pivots = pivotPieces(object, 'pebbleIndex', outlines)
    return {
      object, panelMats, edgeMat, outlines, pivots,
      printSide: pebblePrintSide(outlines),
      // The side of a print a preset turns on its pebble: wide enough to
      // cover it at any angle (the 2 Formation's).
      printReach: pebblePrintReach(outlines),
      clothCuts: pebbleClothCuts(outlines),
    }
  }, [model])
}

/**
 * Each pebble in its finish: its own, or the Pebble's — a flat colour, the
 * Fly's cloth (see "the cloth" in lib/pebble), or a Statement Solution fabric
 * or print (see "the prints"). Shared by the ceiling and the live preview, so a
 * Pebble looks the same in both.
 *
 * A texture's own colour first, so a pebble reads as the right shade while its
 * image is still coming rather than flashing grey; then the image, on white,
 * or the dye would be multiplied by itself. One texture per fabric a Pebble
 * wears, whichever of its pebbles wear it; a print, one per pebble, since each
 * is laid on its own pebble.
 */
export function usePebbleFinish(parts, params) {
  // Each pebble turned as the set says (pieceTurns) — wherever it is finished,
  // so the ceiling, the preview and the cards agree.
  usePieceTurns(parts?.pivots, params?.pieceTurns)
  // Bumped when a fabric sheet lands, or the fabric map with its colours, or a
  // Statement Solution texture: a Pebble placed before its cloth downloaded
  // would otherwise keep its stand-in colour until something else re-rendered.
  const [sheets, setSheets] = useState(0)
  useEffect(() => subscribeTextile(() => setSheets((n) => n + 1)), [])
  useEffect(() => subscribeStatement(() => setSheets((n) => n + 1)), [])
  const finishes = [params?.family, params?.preset, ...(parts?.panelMats ?? []).map((_, i) => pebbleColourAt(params, i))].join('|')
  // A preset's own placing of its print: turned on each pebble, and which row
  // of it on the pebble's middle (the 2 Formation's) — see pebblePrintFit.
  const preset = pebblePresetFor(params?.preset)
  useEffect(() => {
    if (!parts) return undefined
    let live = true
    const cloth = new Map()
    parts.panelMats.forEach((m, i) => {
      const code = pebbleColourAt(params, i)
      // In the Pebble's own series: FB3_Blue_2 is a code in two of them.
      const sw = pebbleColourOf(code, params?.family ?? null)
      m.color.set(sw?.hex ?? '#b0aca3')
      m.map = null
      m.needsUpdate = true
      const textured = sw?.family === 'designer-textiles' || sw?.family === 'statement-solution'
      if (!textured) return
      const print = sw.family === 'statement-solution' && sw.kind === 'print'
      // Where it comes from — pebbleWingFit, the rule the build crops by too.
      // A texture of its own for a print, laid on its pebble, and for a
      // fabric cut from its own place on the sheet (the Flower's wings) or
      // from the spot its preset turns it at (the 3 Formation's); else one
      // for every pebble wearing it (PEBBLE_CLOTH itself).
      const fit = pebbleWingFit({
        kind: print ? 'print' : 'fabric', index: i, outlines: parts.outlines,
        printSide: parts.printSide, printReach: parts.printReach, clothCuts: parts.clothCuts,
      }, preset)
      const key = print || fit !== PEBBLE_CLOTH ? `${code}#${i}` : code
      if (!cloth.has(key)) {
        cloth.set(key, sw.family === 'statement-solution'
          ? pebbleStatementTexture(code, fit)
          : pebbleClothTexture(code, fit))
      }
      cloth.get(key).then((tex) => {
        // Replaced or gone while the sheet was coming: a material nobody
        // holds is not painted.
        if (!live || !tex) return
        tex.anisotropy = maxAnisotropy()
        m.map = tex
        m.color.set('#ffffff')
        m.needsUpdate = true
      })
    })
    return () => {
      live = false
      for (const p of cloth.values()) p.then((tex) => tex?.dispose())
    }
  }, [parts, finishes, sheets]) // eslint-disable-line react-hooks/exhaustive-deps
}

export default function PebbleSet({ item, g }) {
  const accent = useAccent()
  const selectedIds = useStore((s) => s.selectedIds)
  const tool = useStore((s) => s.tool)
  const select = useStore((s) => s.select)
  const dragTo = useStore((s) => s.dragTo)
  const beginDrag = useStore((s) => s.beginDrag)
  const endDrag = useStore((s) => s.endDrag)
  const spacePan = useStore((s) => s.spacePan)
  const preview = useStore((s) => s.preview)

  const controls = useThree((s) => s.controls)
  const hovered = useStore((s) => s.hoverId === item.id)
  const hover = useStore((s) => s.hover)
  const unhover = useStore((s) => s.unhover)
  const drag = useRef(null)

  const selected = selectedIds.includes(item.id)
  // What the lit BOM line counts of this set: the whole Pebble ('all') for a
  // schedule line, or some of its pebbles for a colour chip — see bomChips.
  const lit = useStore((s) => bomHighlightOf(s.items, s.bomHighlight).get(item.id) ?? null)
  // The pebble chosen in the editor's plan of this Pebble, if it is this one.
  const picked = useStore((s) => (s.pebblePick?.id === item.id ? s.pebblePick.index : null))
  // The piece with the turn handles on it, if it is one of this set's — see TurnHandles.
  const turning = useStore((s) => (s.turnPick?.id === item.id ? s.turnPick.index : null))
  // ...and touching something mid-drag: that piece glows red (TurnHandles).
  const clashing = useStore((s) => (s.turnClash?.id === item.id ? s.turnClash.index : null))
  const model = usePebble(item.params.model)
  const parts = usePebbleParts(model)

  // Its pieces, for a turn stepped or typed in the sidebar to be tested as a
  // dragged one is (three/pieceRegistry) — this canvas's scene only.
  const scene = useThree((s) => s.scene)
  useEffect(() => (parts?.object && parts.pivots ? registerPieces(item.id, { scene, host: parts.object, pivots: parts.pivots }) : undefined),
    [item.id, parts, scene])
  // The pebble under the pointer while painting — what a left click paints.
  const [paintOver, setPaintOver] = useState(null)
  const inner = useRef(null)

  // Each pebble in its own finish, or the Pebble's — see usePebbleFinish.
  usePebbleFinish(parts, item.params)

  // LIT, a pebble at a time: the one a left click would paint, the one chosen
  // in the editor, and the ones a lit colour chip counts. A glow on its own
  // material rather than a box: eight boxes round eight irregular shapes in a
  // 2 m frame would be a tangle.
  const litOnes = Array.isArray(lit) ? lit : []
  const glow = (parts?.panelMats ?? []).map((_, i) => (
    i === clashing ? 'clash' : i === paintOver || i === picked || i === turning ? 'pick' : litOnes.includes(i) ? 'bom' : ''
  )).join('|')
  useEffect(() => {
    if (!parts) return
    const how = glow.split('|')
    parts.panelMats.forEach((m, i) => {
      if (how[i] === 'clash') { m.emissive.set(CLASH_COLOUR); m.emissiveIntensity = 0.85 }
      else if (how[i] === 'pick') { m.emissive.set(accent); m.emissiveIntensity = 0.45 }
      else if (how[i] === 'bom') { m.emissive.set(BOM_HIGHLIGHT); m.emissiveIntensity = 0.5 }
      else { m.emissive.set(0x000000); m.emissiveIntensity = 0 }
    })
  }, [parts, glow, accent])

  useEffect(() => () => { parts?.panelMats.forEach((m) => m.dispose()); parts?.edgeMat.dispose() }, [parts])

  /**
   * The pebble under the pointer: the pointer's ray, turned into the
   * Pebble's own frame, met at each pebble's own height — see pebbleOnRay.
   */
  const pebbleUnder = (e) => {
    if (!inner.current || !model?.outlines) return null
    inner.current.updateWorldMatrix(true, false)
    const ray = e.ray.clone().applyMatrix4(inner.current.matrixWorld.clone().invert())
    // Each pebble where it is turned to (pieceTurns), not where it was drawn.
    return pebbleOnRay(turnedOutlines(model.outlines, item.params.pieceTurns), ray.origin.toArray(), ray.direction.toArray())
  }
  // A right press with the paint tool, to tell a right CLICK (paints the
  // whole Pebble) from a right DRAG (pans). See pointer.js.
  const rightDown = useRef(null)

  const fp = footprint(item, g)
  const x = g.originX + (fp.i0 + fp.ci / 2) * g.pitch
  const z = g.originZ + (fp.j0 + fp.cj / 2) * g.pitch

  const plan = pebbleExtent(item.params)
  const extent = model?.extent ?? { x: plan.length, y: 0.37, z: plan.width }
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
    // it paints the whole Pebble (onUp). Not stopped: a right drag still pans.
    if (painting() && (e.button ?? e.nativeEvent?.button) === 2 && !spacePan) {
      rightDown.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }
      return
    }
    // The left button only — right and middle go on to the camera. See pointer.js.
    if (!isLeft(e)) return
    // A press on a turn handle is the handle's, not a move of the set.
    if (overTurnHandle(e)) return
    if (spacePan) return
    // THE PAINT TOOL, A PEBBLE AT A TIME: a left click paints (or picks) the
    // pebble under it. Over a gap or a rail there is no pebble, and it says
    // how to paint the whole.
    if (painting()) {
      e.stopPropagation()
      const s = useStore.getState()
      const at = pebbleUnder(e)
      if (at != null) s.paintClick(item.id, at, { onCeiling: true })
      else s.sayPaint('Click on a pebble to paint it — or right-click to paint the whole Pebble.', false)
      return
    }
    // (paintDown is how every other set paints; a Pebble paints above.)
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
    beginDrag(item.id)
    if (controls) controls.enabled = false
    e.target.setPointerCapture?.(e.pointerId)
    document.body.style.cursor = 'grabbing'
  }

  const onMove = (e) => {
    if (!spacePan) hover(item.id)
    // While painting, the pebble under the pointer is lit, and the cursor
    // says whether the paint will go on IT — over a gap, nothing to paint.
    if (!spacePan && painting()) {
      const at = pebbleUnder(e)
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
    // The right press let go: a click if it barely moved — the whole Pebble.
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

  // A DOUBLE-CLICK ON A PEBBLE puts the turn handles on it — Fusion's Move/Copy,
  // for one piece (TurnHandles). Over a rail or a gap there is no piece, and
  // nothing happens. Selects the set too: the handles go with the selection.
  const onDoubleClick = (e) => {
    if (spacePan || preview || painting() || tool !== 'select' || overTurnHandle(e)) return
    const at = pebbleUnder(e)
    if (at == null) return
    e.stopPropagation()
    // a double-click ends as a drag of no cells; make sure it is over
    drag.current = null
    endDrag()
    if (controls) controls.enabled = true
    document.body.style.cursor = ''
    useStore.getState().setTurnPick({ id: item.id, index: at })
  }
  // What a piece of it is called: a pebble, or a preset's own (a Fly design's wing).
  const preset = pebblePresetFor(item.params.preset)
  const noun = preset ? (PRESET_MODELS[preset.model]?.part ?? 'pebble') : 'pebble'

  // `setId` is how the DXF export finds this set's meshes — see lib/dxf.js.
  return (
    <group position={[x, g.y, z]} rotation={[0, ((item.rot ?? 0) * Math.PI) / 180, 0]} userData={{ setId: item.id }}>
      {/* The rods from the slab down to the four fixings, as on a Fly. */}
      {parts && drop > 0.001 && model?.hangers?.map((h, i) => (
        <mesh key={i} position={[h.x, -drop / 2, h.z]}>
          <boxGeometry args={[h.w, drop, h.d]} />
          <meshStandardMaterial color="#9a9a9a" roughness={0.55} metalness={0.35} />
          {/* never in pieces when thinner than a pixel (lib/hairline) */}
          <Hairline length={drop} colour="#9a9a9a" />
        </mesh>
      ))}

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

      {lit === 'all' && (
        <BoxOutline
          l={extent.x * 1.04} h={boxH * 1.04} w={extent.z * 1.04} position={[0, midY, 0]}
          color={BOM_HIGHLIGHT} opacity={1}
        />
      )}

      {hovered && <EditChip item={item} position={[0, midY, 0]} />}

      {/* The turn handles, on the one piece double-clicked — while its set is
          selected, and never in preview or with another tool in hand. */}
      {parts && turning != null && selected && !preview && tool === 'select' && parts.pivots?.[turning] && (
        <TurnHandles item={item} index={turning} pivot={parts.pivots[turning]} host={parts.object} noun={noun} />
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
          // The browser's own menu would follow a right click that paints.
          onContextMenu={(e) => { if (painting()) e.nativeEvent?.preventDefault?.() }}
        >
          <boxGeometry args={[extent.x, boxH, extent.z]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}
