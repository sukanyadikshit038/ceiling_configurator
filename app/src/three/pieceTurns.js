// The renderer's half of ONE PIECE TURNED — see lib/pieceTurns.js.
//
// A set's private copy of its model has each piece's meshes (a pebble's
// skins and edge, a wing's felt) and its fitting re-hung under a pivot of its
// own: a Group at the joint, where the fitting meets the rail. Turning the
// piece is then one quaternion on its pivot. `attach` keeps every mesh exactly where
// it was, so a level set draws as it always did.

import { useEffect } from 'react'
import * as THREE from 'three'

/**
 * Each piece of `object` (meshes carrying `indexKey` — 'pebbleIndex' or
 * 'wingIndex') under a pivot Group of its own, with its FITTING (the meshes
 * lib/fittings marked `fittingOf` it — the round plate and the stack up to
 * the rail): "have the hardware move with it? the round thing".
 *
 * The pivot is the JOINT, where the fitting meets the rail (the outline's
 * `hang`), so the stack stays on the rail and the piece swings under it. A
 * piece with no fitting found turns about its own top over its middle, as it
 * always did. Returns the pivots, by piece number.
 */
export function pivotPieces(object, indexKey, outlines = []) {
  object.updateMatrixWorld(true)
  const byIndex = new Map()
  const fittings = new Map()
  object.traverse((o) => {
    if (!o.isMesh) return
    const i = o.userData?.[indexKey]
    if (Number.isInteger(i)) {
      if (!byIndex.has(i)) byIndex.set(i, [])
      byIndex.get(i).push(o)
      return
    }
    const f = o.userData?.fittingOf
    if (Number.isInteger(f)) {
      if (!fittings.has(f)) fittings.set(f, [])
      fittings.get(f).push(o)
    }
  })
  const pivots = []
  for (const [i, meshes] of byIndex) {
    const box = new THREE.Box3()
    for (const m of meshes) box.expandByObject(m, true)
    const outline = outlines.find((o) => o.index === i)
    const centre = outline?.centre ?? [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2]
    const pivot = new THREE.Group()
    pivot.name = `piece ${i}`
    pivot.userData.pieceIndex = i
    const own = fittings.get(i) ?? []
    if (outline?.hang && own.length) pivot.position.set(outline.hang[0], outline.hang[1], outline.hang[2])
    else pivot.position.set(centre[0], box.max.y, centre[1])
    object.add(pivot)
    pivot.updateMatrixWorld(true)
    for (const m of [...meshes, ...own]) pivot.attach(m)
    pivots[i] = pivot
  }
  return pivots
}

/**
 * The turn as a quaternion: spin about +y, then tilt about the spun x, then
 * roll about the spun-and-tilted z — Euler 'YXZ', the matrix Ry·Rx·Rz that
 * lib/pieceTurns' turnPoint works out by hand.
 */
export function pieceQuaternion({ spin = 0, tilt = 0, roll = 0 } = {}, q = new THREE.Quaternion()) {
  const r = Math.PI / 180
  return q.setFromEuler(new THREE.Euler(tilt * r, spin * r, roll * r, 'YXZ'))
}

/** Each pivot turned as `pieceTurns` says, level when it says nothing. */
export function usePieceTurns(pivots, pieceTurns) {
  const key = JSON.stringify(pieceTurns ?? {})
  useEffect(() => {
    if (!pivots) return
    pivots.forEach((pivot, i) => { if (pivot) pieceQuaternion(pieceTurns?.[i], pivot.quaternion) })
  }, [pivots, key]) // eslint-disable-line react-hooks/exhaustive-deps
}
