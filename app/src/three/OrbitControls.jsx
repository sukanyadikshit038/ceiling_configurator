// <OrbitControls> for the ceiling's canvases: drei's component, line for
// line where it matters (the default camera, the canvas's event source, an
// update every frame, `makeDefault`, onChange/onStart/onEnd), around three.js's
// own controls rather than three-stdlib's, given the canvas's scene to measure
// what the pointer is on — see pointerOrbit.js: the wheel and a pinch zoom
// toward that point, by a share of the way to it.

import { forwardRef, useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerOrbitControls } from './pointerOrbit.js'

export const OrbitControls = forwardRef(function OrbitControls(
  { makeDefault, camera, domElement, enableDamping = true, onChange, onStart, onEnd, ...rest },
  ref,
) {
  const invalidate = useThree((s) => s.invalidate)
  const defaultCamera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const events = useThree((s) => s.events)
  const set = useThree((s) => s.set)
  const get = useThree((s) => s.get)
  const cam = camera || defaultCamera
  const element = domElement || events.connected || gl.domElement
  const controls = useMemo(() => new PointerOrbitControls(cam), [cam])

  useFrame(() => {
    if (controls.enabled) controls.update()
  }, -1)

  // what the pointer is on is measured in this canvas's scene
  useEffect(() => {
    controls.depthScene = scene
    return () => { controls.depthScene = null }
  }, [controls, scene])

  useEffect(() => {
    controls.connect(element)
    return () => void controls.dispose()
  }, [element, controls])

  useEffect(() => {
    const changed = (e) => { invalidate(); onChange?.(e) }
    const started = (e) => onStart?.(e)
    const ended = (e) => onEnd?.(e)
    controls.addEventListener('change', changed)
    controls.addEventListener('start', started)
    controls.addEventListener('end', ended)
    return () => {
      controls.removeEventListener('change', changed)
      controls.removeEventListener('start', started)
      controls.removeEventListener('end', ended)
    }
  }, [onChange, onStart, onEnd, controls, invalidate])

  useEffect(() => {
    if (!makeDefault) return undefined
    const old = get().controls
    set({ controls })
    return () => set({ controls: old })
  }, [makeDefault, controls]) // eslint-disable-line react-hooks/exhaustive-deps

  return <primitive ref={ref} object={controls} enableDamping={enableDamping} {...rest} />
})
