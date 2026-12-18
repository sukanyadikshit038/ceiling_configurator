import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useStore, useAccent, bomHighlightOf, ISOLATE_OFFERED } from '../lib/store.js'
import { useBaffleGroup } from './useBaffleGroup.js'
import { grainSeed } from '../lib/baffle.js'
import EditChip from './EditChip.jsx'
import { paintDown, paintCursor } from './paintPointer.js'
import { isLeft } from './pointer.js'
import { BoxOutline, FinHighlight, BOM_HIGHLIGHT } from './Outline.jsx'
import { footprint, pointToCell } from '../lib/grid.js'

/**
 * One placed baffle set.
 *
 * The geometry is built from catalogue parameters (lib/baffle.js, via
 * useBaffleGroup) and rebuilt whenever they change; the three.js resources it
 * owns are disposed when it is replaced or unmounted, which is what keeps a
 * long session from degrading.
 *
 * Picking and dragging go through an invisible box sized to the set's
 * footprint, so a click lands on the set even between its fins. Double-clicking
 * opens the set on its own in the focus editor, where the fins can be reached
 * one at a time without the rest of the ceiling in the way.
 */
export default function BaffleSet({ item, g }) {
  // The selection colour follows the theme; see lib/theme.js.
  const accent = useAccent()
  const selectedIds = useStore((s) => s.selectedIds)
  const tool = useStore((s) => s.tool)
  const select = useStore((s) => s.select)
  const askFocus = useStore((s) => s.askFocus)
  const update = useStore((s) => s.update)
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

  const { group, extent, depth, effectiveDrop, dropOffset } = useBaffleGroup(item.params, grainSeed(item.id))

  const fp = footprint(item, g)
  const x = g.originX + (fp.i0 + fp.ci / 2) * g.pitch
  const z = g.originZ + (fp.j0 + fp.cj / 2) * g.pitch

  const boxH = effectiveDrop + depth
  const boxY = -boxH / 2

  // --- drag on the ceiling plane -------------------------------------------
  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -g.y), [g.y])

  const cellUnder = (e) => {
    const hit = new THREE.Vector3()
    if (!e.ray.intersectPlane(dragPlane, hit)) return null
    return pointToCell(hit.x, hit.z, g)
  }

  const onDown = (e) => {
    // The left button only — right and middle go on to the camera. See pointer.js.
    if (!isLeft(e)) return
    if (spacePan) return // the camera owns this drag
    // The paint tool paints (or picks) instead — see paintPointer.
    if (paintDown(e, item.id)) return
    e.stopPropagation()
    // Shift adds to the selection rather than replacing it. The modifier is
    // read off the native event: R3F's synthetic one carries it, but not on
    // every version, and a missing shift silently becomes a plain click.
    select(item.id, {
      additive: !!(e.nativeEvent?.shiftKey ?? e.shiftKey),
      // Alt reaches past the group to this one item — how you pick a single
      // tile out of a zone without taking the zone apart.
      only: !!(e.nativeEvent?.altKey ?? e.altKey),
      // A press on one of several selected keeps them all, so the drag moves
      // them together; let go without moving, it narrows to this one.
      press: true,
    })
    // A click on a fin selects the SET, never the fin: "remove single fin
    // edit functionality altogether in baffles". It used to pick that fin.
    if (tool === 'obstruct') return
    const c = cellUnder(e)
    if (!c) return
    drag.current = { di: item.cell[0] - c[0], dj: item.cell[1] - c[1] }
    // Where it was, and one undo step for the whole drag — see beginDrag.
    beginDrag(item.id)
    if (controls) controls.enabled = false // orbit must not fight the drag
    e.target.setPointerCapture?.(e.pointerId)
    document.body.style.cursor = 'grabbing'
  }

  const onMove = (e) => {
    // Re-asserted on every move, not only on the way in: coming back off the
    // edit chip is no pointer-over as far as the canvas knows, and the hover
    // the chip let go of would lapse with the pointer still on the set.
    if (!spacePan) hover(item.id)
    // A paint picked since the pointer came in changes the answer.
    if (!spacePan) { const pc = paintCursor(item.id); if (pc) document.body.style.cursor = pc }
    if (!drag.current) return
    e.stopPropagation()
    const c = cellUnder(e)
    if (!c) return
    // Through the store, so the snap is one rule in one place, and one undo
    // step per drag rather than one per cell crossed. The grid counts
    // millimetres now, so an unsnapped drag would land wherever the pointer is.
    dragTo(item.id, c[0] + drag.current.di, c[1] + drag.current.dj)
  }

  const onUp = (e) => {
    if (!drag.current) return
    e.stopPropagation()
    e.target.releasePointerCapture?.(e.pointerId)
    drag.current = null
    endDrag()
    if (controls) controls.enabled = true
    document.body.style.cursor = 'grab'
  }

  const onDoubleClick = (e) => {
    if (spacePan || tool === 'obstruct' || tool === 'paint') return
    e.stopPropagation()
    // a double-click ends as a drag of zero cells; clear it so the modal does
    // not open on top of a drag that never got its pointerup
    drag.current = null
    endDrag()
    if (controls) controls.enabled = true
    document.body.style.cursor = ''
    // Isolate is hidden for now (ISOLATE_OFFERED): the double-click still
    // tidies up after itself, and opens nothing
    if (ISOLATE_OFFERED) askFocus(item.id)
  }

  // `setId` is how the DXF export finds this set's meshes — see lib/dxf.js.
  return (
    <group position={[x, g.y, z]} rotation={[0, ((item.rot ?? 0) * Math.PI) / 180, 0]} userData={{ setId: item.id }}>
      {group && (
        <group position={[0, dropOffset, 0]}>
          <primitive object={group} />
        </group>
      )}

      {(selected || hovered) && (
        <BoxOutline
          l={extent.length} h={boxH} w={extent.width} position={[0, boxY, 0]}
          color={selected ? accent : '#ffffff'}
          opacity={selected ? 1 : 0.35}
        />
      )}

      {hovered && <EditChip item={item} position={[0, boxY, 0]} />}


      {/* A lit BOM line outlines exactly the fins it counts — the Blue Fog
          ones of a run that is half StarGaze, not the run. */}
      {Array.isArray(lit) && lit.map((idx) => (
        <FinHighlight key={`bom-${idx}`} item={item} extent={extent} depth={depth} index={idx}
          color={BOM_HIGHLIGHT} opacity={1} />
      ))}

      {/* One pick target covering the whole set, so clicks between fins land.
          Preview omits it entirely rather than adding handlers that decline:
          with no pick target there is no hover cursor and no swallowed camera
          drag either, so a drag that starts on a baffle orbits the room. */}
      {!preview && (
      <mesh
        position={[0, boxY, 0]}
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
        onPointerOut={() => { unhover(item.id); document.body.style.cursor = '' }}
      >
        <boxGeometry args={[extent.length, boxH, extent.width]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      )}
    </group>
  )
}
