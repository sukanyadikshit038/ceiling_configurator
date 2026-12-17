// A Fly's model, its parts and its finish — shared by the ceiling (FlySet) and
// the Isolate view (FlyFocusView), so a Fly looks the same in both. Moved out of
// FlySet when the Isolate view arrived, the way useCloudModel serves CloudSet
// and CloudFocusView.

import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import {
  loadFlyModel, flyModel, subscribeFlyModel, flyFor, flyModelFor, flyWingTexture,
  flyColourAt, flyColourOf, flyStatementTexture, wingPrintSide,
} from '../lib/fly.js'
import { subscribeTextile } from '../lib/textiles.js'
import { subscribeStatement } from '../lib/pebbleStatement.js'
import { maxAnisotropy } from '../lib/gpu.js'
import { pivotPieces, usePieceTurns } from './pieceTurns.js'

/** The Fly for a size, loaded once and shared. */
export function useFly(size, mirrored = false) {
  // The mirrored single fly is a model of its own (Fly-1-mirrored).
  const entry = size != null ? flyModelFor({ size, mirrored }) : null
  const id = entry?.id ?? null
  const [model, setModel] = useState(() => (id ? flyModel(id) : null))
  useEffect(() => {
    setModel(id ? flyModel(id) : null)
    const off = subscribeFlyModel(() => setModel(id ? flyModel(id) : null))
    if (id) loadFlyModel(id)
    return off
  }, [id])
  return model
}

/**
 * A private copy, with each WING on a material of its own.
 *
 * Cloned because an Object3D has one parent and two placed Flys would steal the
 * model from each other. ONE MATERIAL PER WING, since a wing can wear a colour
 * of its own ("same like pebble" — see "one wing's own colour" in lib/fly).
 * It was one for all of them while they were one colour. A wing's meshes (Fly
 * 8's edge strips are meshes of their own) share its material, by the
 * `wingIndex` the loader gives them, so a wing cannot disagree with itself.
 *
 * The hardware keeps the grey build-fly gave it and is never touched.
 */
export function useFlyParts(model) {
  const parts = useMemo(() => {
    if (!model) return null
    const object = model.object.clone(true)
    const wingMats = Array.from({ length: model.wingCount ?? 4 }, () => new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.95, metalness: 0,
    }))
    const wings = []
    object.traverse((o) => {
      if (!o.isMesh) return
      o.raycast = () => {}
      if (o.userData?.flyWing) { o.material = wingMats[o.userData.wingIndex ?? 0] ?? wingMats[0]; wings.push(o) }
    })
    // Where each wing is, and the one size a print is laid at on all of them.
    const outlines = model.outlines ?? []
    // Each wing under a pivot of its own, so it can be turned alone — see
    // lib/pieceTurns. Level, it is drawn exactly where it was.
    const pivots = pivotPieces(object, 'wingIndex', outlines)
    // A single fly's ceiling plate, which FlySet keeps on the ceiling.
    const canopy = model.canopy ? model.canopy.clone(true) : null
    canopy?.traverse((o) => { if (o.isMesh) o.raycast = () => {} })
    return { object, wingMats, wings, outlines, pivots, printSide: wingPrintSide(outlines), canopy }
  }, [model])
  useEffect(() => () => parts?.wingMats.forEach((m) => m.dispose()), [parts])
  return parts
}

/**
 * Each wing in its finish — its own, or the Fly's: an FB3 shade's cloth at
 * true scale (flyWingTexture, wingCrop), or a Statement Solution fabric the
 * same way, or a print laid on that wing alone (flyStatementTexture). Shared
 * by the ceiling, the Isolate view and the Product view.
 *
 * A finish's own colour first, so a wing reads as the right colour while its
 * image is still coming rather than flashing white; then the image, on white,
 * or the dye would be multiplied by itself. One texture per fabric a Fly
 * wears, whichever wings wear it; a print, one per wing.
 */
export function useFlyFinish(parts, model, params) {
  // Each wing turned as the set says (pieceTurns) — see lib/pieceTurns.
  usePieceTurns(parts?.pivots, params?.pieceTurns)
  // Bumped when a fabric sheet or a Statement texture lands: a Fly placed
  // before its cloth downloaded would otherwise sit on its stand-in colour.
  const [sheets, setSheets] = useState(0)
  useEffect(() => subscribeTextile(() => setSheets((n) => n + 1)), [])
  useEffect(() => subscribeStatement(() => setSheets((n) => n + 1)), [])
  const finishes = [params?.family, ...(parts?.wingMats ?? []).map((_, i) => flyColourAt(params, i))].join('|')

  useEffect(() => {
    if (!parts) return undefined
    let live = true
    const cloth = new Map()
    parts.wingMats.forEach((m, i) => {
      const code = flyColourAt(params, i)
      // In the Fly's own series: FB3_Blue_2 is a code in both.
      const sw = flyColourOf(code, params?.family ?? null)
      m.color.set(sw?.hex ?? '#c9c9c9')
      m.map = null
      m.needsUpdate = true
      if (!sw) return
      const print = sw.family === 'statement-solution' && sw.kind === 'print'
      const key = print ? `${code}#${i}` : code
      if (!cloth.has(key)) {
        cloth.set(key, sw.family === 'statement-solution'
          ? flyStatementTexture(code, model?.wingCrop, parts.outlines[i] ?? null, parts.printSide)
          : flyWingTexture(code, model?.wingCrop))
      }
      cloth.get(key).then((tex) => {
        // The Fly may have been replaced or unmounted while the image was
        // coming; painting onto a material nobody holds is how a disposed one
        // gets used.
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
  }, [parts, model, finishes, sheets]) // eslint-disable-line react-hooks/exhaustive-deps
}
