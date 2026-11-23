// The 3D view's part of the editor's spotlight — see lib/spotlight.js.
//
// THIS DRAWS THE SCREEN. A frame callback with a priority takes the render
// over from r3f, so the scene is drawn here, then — while the editor is open —
// two more passes over it:
//
//   MARK  the sets being edited, drawn again into the stencil buffer only (no
//         colour, no depth), through the depth the scene left. So a pixel is
//         marked where the set is the nearest thing — not where something
//         stands in front of it.
//   DIM   one quad over the whole view in the scrim's colour, everywhere
//         NOT marked.
//
// The set keeps its own pixels, exactly as the scene drew them — not drawn a
// second time on top, which would blend its see-through parts twice.
//
// THE VIEW CUBE is drawn by its own HUD after this (renderPriority 2 in
// Scene.jsx), over whatever is there — so it would sit undimmed on a dimmed
// view. Its colours cannot be tinted to match instead: they go through the
// tone mapping, and come out brighter than the scrim leaves them. So its
// corner of the view is left out of the dimming here and dimmed once the cube
// is in it, at priority 3. The two dims are scissored to rectangles that share
// their edges exactly, so no pixel is dimmed twice or not at all. And the cube
// takes the marks off wherever it is drawn (CubeClearsMarks), so it is dimmed
// even in front of a lit set — a set close to the camera can stand right
// behind it.

import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../lib/store.js'
import { spotlitIds, readScrim, pickOnly, spotRoots, SCRIM_ALPHA } from '../lib/spotlight.js'

// The layer the mark pass draws, and only it. Set on a set's parts for that
// pass and taken off again straight after, so nothing else ever sees it.
const SPOT_LAYER = 7

// A sliver toward the camera, so the mark's depth — computed by another
// shader than the one that drew the set — is never a hair BEHIND the set's
// own and turned away: 2e-5 of clip depth is millimetres at room distances.
const NUDGE = '\n  gl_Position.z -= 2e-5 * gl_Position.w;'

/**
 * Inside the cube's HUD: every part of the cube draws a 0 into the stencil,
 * taking off the mark of any lit set behind it — see the top of this file.
 * Set each frame, since drei makes the cube's materials and may make them
 * again.
 */
export function CubeClearsMarks() {
  const hud = useThree((st) => st.scene)
  useFrame(() => {
    hud.traverse((o) => {
      if (!o.material) return
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.stencilWrite && m.stencilRef === 0) continue
        m.stencilWrite = true
        m.stencilRef = 0
        m.stencilFunc = THREE.AlwaysStencilFunc
        m.stencilZPass = THREE.ReplaceStencilOp
      }
    })
  })
  return null
}

/** The dimming over one rectangle of the view, in CSS pixels from bottom left. */
function dimIn(gl, scene, camera, x, y, w, h) {
  if (w <= 0 || h <= 0) return
  gl.setScissor(x, y, w, h)
  gl.render(scene, camera)
}

/**
 * `corner`: [width, height] in CSS pixels of the box at the view's top right
 * that the cube's HUD draws in.
 */
export default function Spotlight({ corner = [0, 0] }) {
  const theme = useStore((s) => s.theme)

  const { mark, dim, dimScene } = useMemo(() => {
    const mark = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      // both faces: a fin seen edge-on or from behind is still the set
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
    })
    mark.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${NUDGE}`)
    }
    // Raw sRGB out, as the DOM scrim blends: no tone mapping, no colour-space
    // conversion — neither is applied unless the shader includes it.
    const dim = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Vector3() }, alpha: { value: SCRIM_ALPHA } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform vec3 tint; uniform float alpha; void main() { gl_FragColor = vec4(tint, alpha); }',
      transparent: true,
      depthTest: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dim)
    quad.frustumCulled = false
    const dimScene = new THREE.Scene()
    dimScene.add(quad)
    return { mark, dim, dimScene }
  }, [])

  // The scrim's colour is the theme's; Dark can be pressed with the editor open.
  useEffect(() => { dim.uniforms.tint.value.fromArray(readScrim()) }, [dim, theme])

  useEffect(() => () => {
    mark.dispose()
    dim.dispose()
    dimScene.children[0].geometry.dispose()
  }, [mark, dim, dimScene])

  useFrame(({ gl, scene, camera, size }) => {
    const was = gl.autoClear
    gl.autoClear = true
    gl.render(scene, camera)

    const { editId, selectedIds } = useStore.getState()
    const ids = spotlitIds(editId, selectedIds)
    if (ids.length) {
      gl.autoClear = false

      const marked = []
      for (const r of spotRoots(scene, ids)) {
        r.traverse((o) => {
          if (o.material && pickOnly(o.material)) return
          o.layers.enable(SPOT_LAYER)
          marked.push(o)
        })
      }
      if (marked.length) {
        const mask = camera.layers.mask
        const background = scene.background
        const override = scene.overrideMaterial
        camera.layers.set(SPOT_LAYER)
        // A colour background is a clear, even with autoClear off.
        scene.background = null
        scene.overrideMaterial = mark
        gl.render(scene, camera)
        scene.overrideMaterial = override
        scene.background = background
        camera.layers.mask = mask
        for (const o of marked) o.layers.disable(SPOT_LAYER)
      }

      // Everything but the cube's corner: below it, then beside it.
      const cw = Math.min(size.width, corner[0])
      const ch = Math.min(size.height, corner[1])
      gl.setScissorTest(true)
      dimIn(gl, dimScene, camera, 0, 0, size.width, size.height - ch)
      dimIn(gl, dimScene, camera, 0, size.height - ch, size.width - cw, ch)
      gl.setScissorTest(false)
      gl.setScissor(0, 0, size.width, size.height)
    }
    gl.autoClear = was
  }, 1)

  // The cube's corner, now the cube is drawn in it. The stencil still holds
  // the marks — the HUD clears only depth — so a set behind the corner is
  // still left alone, except where the cube took its marks off.
  useFrame(({ gl, camera, size }) => {
    const { editId } = useStore.getState()
    if (editId == null) return
    const was = gl.autoClear
    gl.autoClear = false
    const cw = Math.min(size.width, corner[0])
    const ch = Math.min(size.height, corner[1])
    gl.setScissorTest(true)
    dimIn(gl, dimScene, camera, size.width - cw, size.height - ch, cw, ch)
    gl.setScissorTest(false)
    gl.setScissor(0, 0, size.width, size.height)
    gl.autoClear = was
  }, 3)

  return null
}
