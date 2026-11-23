// Takes the preset carousel's pictures from below — see lib/presetShots.js.
//
// Each job's sets are mounted, through a portal, into a scene of the shooter's
// own — one of a few kept slots (see ShotSlot) — inside this canvas, so they
// share its renderer, its loaded models and its textures; that scene is shot
// from below, never drawn on screen. Pointer events are off in it, so nothing
// there can be hovered, picked or dragged through the live view.
//
// SEVERAL JOBS AT ONCE, started one a frame. They had been one at a time, each
// holding the next back for its full 3.2 s so that late textures could still
// land in it — five cards took 14 s to fill. Now every card has its first
// picture a few frames after the strip opens, and they all fill in together.
//
// Shot more than once: at once, and again as models and textures arrive, so a
// card goes from a plain picture to the finished one. Each shot replaces the
// last; after the final one the job is unmounted.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../lib/store.js'
import { gridOf } from '../lib/grid.js'
import { subscribe, shotsVersion, takeJob, holdJob, letGo, putShot, hasJobs, thumbCamera, shootThumb } from '../lib/presetShots.js'
import BaffleSet from './BaffleSet.jsx'
import TileSet from './TileSet.jsx'
import CloudSet from './CloudSet.jsx'
import FlySet from './FlySet.jsx'
import PebbleSet from './PebbleSet.jsx'

/** How big a card's picture is shot, along its longer side, in pixels. */
export const THUMB_PX = 240
/** When each job is shot, in milliseconds after its sets are mounted. */
export const SHOT_TIMES = [0, 1400, 3200]
/** How many jobs are mounted at once — a strip's worth, and no more. */
export const LIVE_JOBS = 6

export default function PresetShooter() {
  // A job, or null, for each slot.
  const [slots, setSlots] = useState(() => Array(LIVE_JOBS).fill(null))
  const v = useSyncExternalStore(subscribe, shotsVersion, shotsVersion)

  // A slot free and something waiting: start it — one a frame, so no one
  // frame mounts every card's sets.
  useEffect(() => {
    if (!slots.includes(null) || !hasJobs()) return undefined
    const id = requestAnimationFrame(() => {
      const job = takeJob()
      if (!job) return
      setSlots((s) => {
        const free = s.indexOf(null)
        if (free < 0 || s.some((j) => j?.key === job.key)) return s
        return s.map((j, i) => (i === free ? job : j))
      })
    })
    return () => cancelAnimationFrame(id)
  }, [slots, v])

  const done = useCallback((key) => setSlots((s) => s.map((j) => (j?.key === key ? null : j))), [])
  return slots.map((job, i) => <ShotSlot key={i} job={job} onDone={done} />)
}

// A SCENE AND ITS PORTAL, KEPT, with one job after another mounted in it.
//
// Kept because r3f's portal never lets go: createPortal subscribes to the
// canvas's own state as it mounts and never unsubscribes (r3f 9.7, `Portal`),
// so every portal ever mounted stays reachable, and with it its scene and
// everything that was in it. A portal a job, as these had been, held on to
// every set ever shot — about 2.5 MB of page memory each time the ceiling
// changed size. A handful of slots, mounted once, hold on to nothing more.
function ShotSlot({ job, onDone }) {
  const background = useStore((s) => s.background)
  const [scene] = useState(() => new THREE.Scene())

  // The ceiling's colour behind the sets, as on screen.
  useEffect(() => { scene.background = new THREE.Color(background) }, [scene, background])

  return createPortal(
    job ? <ShotJob key={job.key} job={job} scene={scene} onDone={onDone} /> : null,
    scene,
    { events: { enabled: false } },
  )
}

function ShotJob({ job, scene, onDone }) {
  const gl = useThree((st) => st.gl)
  // A job may ask for its own size and times — a draft's picture is bigger,
  // and taken sooner (see lib/drafts.js).
  const times = job.times ?? SHOT_TIMES
  const [{ cam, w, h }] = useState(() => thumbCamera(job.room, job.px ?? THUMB_PX))
  const g = useMemo(() => gridOf(job.room), [job.room])
  const run = useRef({ born: 0, frames: 0, next: 0, busy: false, compiled: false })

  // Unmounted before its last take — the canvas going, say: let it be asked
  // for again rather than counted as being shot for ever (see letGo).
  useEffect(() => {
    holdJob(job.key)
    return () => { if (run.current.next < times.length) letGo(job.key) }
  }, [job.key]) // eslint-disable-line react-hooks/exhaustive-deps

  // Each take in a frame, BEFORE the screen is drawn (priority 0 runs ahead
  // of Spotlight's render, at 1), so the screen's own draw clears the corner the
  // take used. Never before the sets have had a couple of frames to build,
  // and the shaders compiled first — in parallel, where the GPU can — so a
  // take is a small render and not a stall.
  useFrame(() => {
    const r = run.current
    if (r.next >= times.length) return
    if (r.compiled) {
      r.compiled = false
      const k = r.next
      const last = k === times.length - 1
      let shot
      try {
        shot = shootThumb(gl, scene, cam, w, h)
      } catch (e) {
        shot = Promise.reject(e)
      }
      shot
        .catch(() => null) // a lost context, say: the card keeps its drawing
        .then((url) => {
          putShot(job.key, url, last)
          r.next = k + 1
          r.busy = false
          if (last) onDone(job.key)
        })
      return
    }
    if (r.busy) return
    const now = performance.now()
    if (!r.born) r.born = now
    r.frames += 1
    if (r.frames < 3 || now - r.born < times[r.next]) return
    r.busy = true
    gl.compileAsync(scene, cam)
      .catch(() => {})
      .then(() => { r.compiled = true })
  })

  return (
    <>
      {/* The soft lights the plan sheet keeps: no directional glare from below. */}
      <hemisphereLight args={['#ffffff', '#cfc9bd', 0.95]} />
      <ambientLight intensity={0.32} />
      <directionalLight position={[2, job.room.ceiling.y + 4, 3]} intensity={0.5} />
      <Suspense fallback={null}>
        {job.items.map((it) => {
          if (it.type === 'tiles') return <TileSet key={it.id} item={it} g={g} />
          if (it.type === 'clouds') return <CloudSet key={it.id} item={it} g={g} />
          if (it.type === 'fly') return <FlySet key={it.id} item={it} g={g} />
          if (it.type === 'pebble') return <PebbleSet key={it.id} item={it} g={g} />
          return <BaffleSet key={it.id} item={it} g={g} />
        })}
      </Suspense>
    </>
  )
}
