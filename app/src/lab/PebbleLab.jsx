// The Pebble print lab — a temporary tool for laying your own prints on the
// eight pebbles of a Pebble, one by one, and saving the result under a name.
// What it is for, and how a print sits on a pebble: lib/pebbleLab.js. Where a
// design is saved: server/pebbleDesigns.mjs.
//
// On the page:
//   the Pebble in 3D (LabView) — click a pebble to choose it, drop a print on
//     one to put it there;
//   a plan of the eight from below, each in its print as the view lays it —
//     the same choosing, and the whole design at a glance;
//   the chosen pebble's print: which, how big, turned, slid, mirrored;
//   your prints — added from files or dropped in, kept at 2048 px;
//   the name, Save, and the designs saved so far, to open again.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { auth, authVersion, subscribe as subscribeAuth } from '../lib/auth.js'
import { assetUrl } from '../lib/assets.js'
import { API } from '../lib/api.js'
import { defaultPebbleModel, loadPebbleModel, pebbleModel, subscribePebbleModel, pebblePlanPoint } from '../lib/pebble.js'
import LabView from './LabView.jsx'
import {
  LAB_FITS, LAB_MOVE, LAB_PLAIN, LAB_PRINT_PX, LAB_SIZE, cleanPlacement, cleanPlain,
  defaultPlacement, designSlug, foldTurn, planPrintMatrix,
} from './pebbleLab.js'

// ---------------------------------------------------------------------------
// prints: files in, textures out
// ---------------------------------------------------------------------------

let nextId = 1
const newId = () => `print-${Date.now().toString(36)}-${nextId++}`

/**
 * A file as a print: decoded the way it is meant to be seen (its own
 * orientation applied), at most LAB_PRINT_PX on its longer side, on white — a
 * transparent PNG would otherwise go black — as a JPEG. What is shown is what
 * is saved.
 */
async function prepPrint(file) {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, LAB_PRINT_PX / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * k))
  const h = Math.max(1, Math.round(bmp.height * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, w, h)
  g.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('could not encode'))), 'image/jpeg', 0.92))
  return { blob, w, h }
}

/**
 * A print's texture, decoded flipped and clamped exactly as a Statement
 * Solution print is (loadStatementTexture), so it sits the same way up.
 */
async function printTexture(blob) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY' })
  const tex = new THREE.Texture(bmp)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

const asDataUrl = (blob) => new Promise((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(r.result)
  r.onerror = () => no(r.error)
  r.readAsDataURL(blob)
})

const designFileUrl = (d, file) => `${assetUrl(`textures/pebble/designs/${d.slug}/${file}`)}?v=${encodeURIComponent(d.savedAt ?? '')}`

const when = (iso) => {
  const t = new Date(iso)
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// ---------------------------------------------------------------------------
// small parts, in the configurator's look
// ---------------------------------------------------------------------------

const BTN = 'inline-flex items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-colors select-none disabled:cursor-not-allowed disabled:opacity-40'
const btn = (kind = 'ghost', on = false) => `${BTN} ${{
  ghost: on ? 'bg-accent text-on-accent' : 'bg-fill text-txt hover:bg-fill-2',
  solid: 'bg-accent text-on-accent hover:bg-accent-600',
  outline: 'border border-line text-txt-2 hover:bg-fill hover:text-txt',
  danger: 'bg-danger/10 text-danger hover:bg-danger/20',
}[kind]}`

function Section({ title, right, children }) {
  return (
    <section className="border-b border-line-soft px-4 py-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-txt-3">{title}</h2>
        {right}
      </header>
      {children}
    </section>
  )
}

function Range({ label, value, min, max, step, onChange, show, data }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-[11px]">
        <span className="font-medium text-txt-2">{label}</span>
        <span className="tabular-nums text-txt-3">{show(value)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-accent" data-lab-range={data}
      />
    </div>
  )
}

const Note = ({ children, tone = 'dim' }) => (
  <p className={`text-[11px] leading-relaxed ${tone === 'bad' ? 'text-danger' : tone === 'good' ? 'text-emerald-600' : 'text-txt-3'}`}>{children}</p>
)

// ---------------------------------------------------------------------------
// the plan of the eight
// ---------------------------------------------------------------------------

function Plan({ outlines, side, placements, prints, selected, onPick, onDropPrint }) {
  const shapes = outlines.map((o) => ({
    index: o.index,
    ring: o.ring.map((q) => pebblePlanPoint(q, 0)),
    centre: pebblePlanPoint(o.centre, 0),
    outline: o,
  }))
  const xs = shapes.flatMap((s) => s.ring.map((q) => q[0]))
  const ys = shapes.flatMap((s) => s.ring.map((q) => q[1]))
  const pad = 0.05
  const x0 = Math.min(...xs) - pad
  const y0 = Math.min(...ys) - pad
  const w = Math.max(...xs) - x0 + pad
  const h = Math.max(...ys) - y0 + pad
  const urlOf = (id) => prints.find((p) => p.id === id)?.url ?? null
  return (
    <svg
      data-lab-plan viewBox={`${x0} ${y0} ${w} ${h}`}
      className="block w-full rounded-md bg-fill"
      style={{ aspectRatio: `${w} / ${h}` }}
      role="group" aria-label="The Pebble from below — click a pebble to choose it"
    >
      <defs>
        {shapes.map((s) => (
          <clipPath key={s.index} id={`lab-clip-${s.index}`}>
            <polygon points={s.ring.map((q) => q.join(',')).join(' ')} />
          </clipPath>
        ))}
      </defs>
      {shapes.map((s) => {
        const pl = placements[s.index]
        const url = pl ? urlOf(pl.print) : null
        const on = s.index === selected
        return (
          <g
            key={s.index} data-lab-pebble={s.index} role="button" aria-pressed={on}
            aria-label={`Pebble ${s.index + 1}`} tabIndex={0} className="cursor-pointer outline-none"
            onClick={() => onPick(on ? null : s.index)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(on ? null : s.index) } }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); e.stopPropagation(); onDropPrint(e, s.index) }}
          >
            <polygon points={s.ring.map((q) => q.join(',')).join(' ')} fill={pl ? '#bdbab4' : '#ffffff'} />
            {url && (
              <g clipPath={`url(#lab-clip-${s.index})`}>
                <image
                  href={url} width="1" height="1" preserveAspectRatio="none"
                  transform={`matrix(${planPrintMatrix(s.outline, side, pl).join(' ')})`}
                />
              </g>
            )}
            <polygon
              points={s.ring.map((q) => q.join(',')).join(' ')} fill="none"
              stroke={on ? 'hsl(var(--accent))' : 'rgba(0,0,0,0.3)'} strokeWidth={on ? 3 : 1}
              vectorEffect="non-scaling-stroke"
            />
            {/* Dark on a bare pebble; white, outlined, over a print, which
                can be any colour at all. */}
            <text
              x={s.centre[0]} y={s.centre[1]} textAnchor="middle" dominantBaseline="central"
              fontSize={Math.min(w, h) * 0.12} fontWeight="700"
              fill={url ? '#fff' : '#65758b'} stroke={url ? 'rgba(0,0,0,0.6)' : 'none'} strokeWidth={2.5} paintOrder="stroke"
              vectorEffect="non-scaling-stroke" pointerEvents="none"
            >
              {s.index + 1}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// the page
// ---------------------------------------------------------------------------

const snapshotOf = (name, plain, placements) => JSON.stringify({
  name: name.trim(), plain, placements: placements.map((p) => (p ? cleanPlacement(p) : null)),
})

export default function PebbleLab({ ready }) {
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const who = auth()
  const modelId = ready ? defaultPebbleModel() : null
  useSyncExternalStore(subscribePebbleModel, () => pebbleModel(modelId), () => null)
  const model = modelId ? pebbleModel(modelId) : null
  const count = model?.pebbles ?? 8
  // Loaded HERE, not only by the view: a canvas starts nothing until it has
  // been measured, and a page opened in a background tab is not — measured,
  // the plan waited a minute on "loading" for a model nobody had asked for.
  useEffect(() => { if (modelId) loadPebbleModel(modelId) }, [modelId])

  const [prints, setPrints] = useState([])               // { id, name, blob, url, w, h, from? }
  const [textures, setTextures] = useState(() => new Map())
  const [placements, setPlacements] = useState(() => Array(8).fill(null))
  const [selected, setSelected] = useState(null)
  const [name, setName] = useState('')
  const [plain, setPlain] = useState(LAB_PLAIN)
  const [opened, setOpened] = useState(null)            // { slug, name } of the design open
  const [clean, setClean] = useState(() => snapshotOf('', LAB_PLAIN, Array(8).fill(null)))
  const [designs, setDesigns] = useState([])
  const [status, setStatus] = useState(null)            // { tone, text }
  const [replacing, setReplacing] = useState(null)      // slug a second click saves over
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState('angled')
  const [numbers, setNumbers] = useState(true)
  const [resetKey, setResetKey] = useState(0)
  const [busy, setBusy] = useState(0)                   // prints being read
  const viewRef = useRef(null)
  const fileRef = useRef(null)
  const parts = useRef(null)
  const [side, setSide] = useState(0.7)

  // As many pebbles as the model has, once it is known.
  useEffect(() => {
    setPlacements((was) => (was.length === count ? was : Array.from({ length: count }, (_, i) => was[i] ?? null)))
  }, [count])

  const dirty = snapshotOf(name, plain, placements) !== clean
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // --- the saved designs --------------------------------------------------
  const loadDesigns = useCallback(async () => {
    try {
      const res = await fetch(`${API}/pebble-designs`, { credentials: 'same-origin', cache: 'no-cache' })
      const out = await res.json().catch(() => ({}))
      if (res.ok) setDesigns(out.designs ?? [])
      else if (res.status !== 401) setStatus({ tone: 'bad', text: out.error ?? `Could not list the designs (${res.status}).` })
    } catch {
      setStatus({ tone: 'bad', text: 'Could not reach the API — is npm run dev running?' })
    }
  }, [])
  useEffect(() => { if (who.status === 'in') loadDesigns() }, [who.status, loadDesigns])

  // --- prints ---------------------------------------------------------------
  /** Into the library: shown at once, its texture when it has decoded. */
  const takePrint = useCallback((p) => {
    setPrints((was) => [...was, p])
    printTexture(p.blob)
      .then((tex) => setTextures((was) => new Map(was).set(p.id, tex)))
      .catch(() => setStatus({ tone: 'bad', text: `${p.name} could not be drawn.` }))
    return p.id
  }, [])

  /** Files in; the ids of the prints made of them, in order. */
  const addFiles = useCallback(async (files) => {
    const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name))
    if (!list.length) { setStatus({ tone: 'bad', text: 'Those are not pictures. Prints can be JPEG, PNG or WebP.' }); return [] }
    setBusy((n) => n + list.length)
    const ids = []
    const bad = []
    for (const f of list) {
      try {
        const { blob, w, h } = await prepPrint(f)
        ids.push(takePrint({ id: newId(), name: f.name, blob, url: URL.createObjectURL(blob), w, h }))
      } catch {
        bad.push(f.name)
      }
      setBusy((n) => n - 1)
    }
    setStatus(bad.length
      ? { tone: 'bad', text: `Could not read ${bad.join(', ')} as ${bad.length === 1 ? 'a picture' : 'pictures'}.` }
      : { tone: 'dim', text: `${ids.length} print${ids.length === 1 ? '' : 's'} added. Choose a pebble, then a print.` })
    return ids
  }, [takePrint])

  const used = useMemo(() => new Set(placements.filter(Boolean).map((p) => p.print)), [placements])

  const dropPrint = (id) => {
    if (used.has(id)) return
    setPrints((was) => {
      const p = was.find((x) => x.id === id)
      if (p) URL.revokeObjectURL(p.url)
      return was.filter((x) => x.id !== id)
    })
    setTextures((was) => {
      const tex = was.get(id)
      if (!tex) return was
      tex.image?.close?.()
      tex.dispose()
      const next = new Map(was)
      next.delete(id)
      return next
    })
  }

  // --- pebbles ----------------------------------------------------------------
  const setAt = (i, p) => setPlacements((was) => was.map((x, k) => (k === i ? p : x)))
  const change = (patch) => {
    if (selected == null || !placements[selected]) return
    setAt(selected, cleanPlacement({ ...placements[selected], ...patch }))
  }

  /** A print onto a pebble: the chosen one, or — none chosen — the next without a print. */
  const putPrint = (id, at = selected) => {
    let i = at
    if (i == null) i = placements.findIndex((p) => !p)
    if (i == null || i < 0) { setStatus({ tone: 'dim', text: 'Every pebble has a print — choose one to change it.' }); return }
    const was = placements[i]
    // A print swapped for another keeps how the last one sat.
    setAt(i, was ? { ...was, print: id } : defaultPlacement(id))
    setSelected(i)
  }

  /** Something dropped on a pebble: a print from the library, or files. */
  const onDropOnPebble = async (e, index) => {
    if (index == null) return
    const id = e.dataTransfer.getData('text/x-lab-print')
    if (id) { putPrint(id, index); return }
    if (e.dataTransfer.files?.length) {
      const [first] = await addFiles(e.dataTransfer.files)
      if (first) putPrint(first, index)
    }
  }

  // --- designs ----------------------------------------------------------------
  const fresh = () => {
    if (dirty && !window.confirm('Start a new design? The changes not saved will be lost.')) return
    const empty = Array(count).fill(null)
    setPlacements(empty)
    setName('')
    setPlain(LAB_PLAIN)
    setOpened(null)
    setSelected(null)
    setReplacing(null)
    setClean(snapshotOf('', LAB_PLAIN, empty))
    setStatus(null)
  }

  const open = async (d) => {
    if (dirty && !window.confirm(`Open “${d.name}”? The changes not saved will be lost.`)) return
    setStatus({ tone: 'dim', text: `Opening “${d.name}”…` })
    try {
      // Its prints into the library — once: opening it again reuses them.
      const ids = await Promise.all(d.prints.map(async (pr) => {
        const from = `${d.slug}/${pr.file}@${d.savedAt}`
        const have = prints.find((p) => p.from === from)
        if (have) return have.id
        const res = await fetch(designFileUrl(d, pr.file))
        if (!res.ok) throw new Error(`${res.status} for ${pr.file}`)
        const blob = await res.blob()
        return takePrint({ id: newId(), name: pr.name || pr.file, blob, url: URL.createObjectURL(blob), from })
      }))
      const next = Array.from({ length: count }, (_, i) => {
        const p = d.pebbles[i]
        return p && ids[p.print] ? cleanPlacement({ ...p, print: ids[p.print] }) : null
      })
      setPlacements(next)
      setName(d.name)
      setPlain(cleanPlain(d.plain))
      setOpened({ slug: d.slug, name: d.name })
      setSelected(null)
      setReplacing(null)
      setClean(snapshotOf(d.name, cleanPlain(d.plain), next))
      setStatus({ tone: 'dim', text: `Opened “${d.name}”. Save keeps the name and saves over it; a new name saves a new design.` })
    } catch (e) {
      setStatus({ tone: 'bad', text: `Could not open “${d.name}”: ${e.message}` })
    }
  }

  const slug = designSlug(name)
  const clash = slug ? designs.find((d) => d.slug === slug) ?? null : null
  // Saving over the design that is open is what Save means; over ANOTHER one,
  // it takes a second click that says so.
  const overOpen = clash && opened?.slug === clash.slug
  const printed = placements.filter(Boolean).length

  const save = async () => {
    if (!name.trim()) { setStatus({ tone: 'bad', text: 'Give the design a name first.' }); return }
    if (!slug) { setStatus({ tone: 'bad', text: 'The name needs at least one letter or number.' }); return }
    if (!printed) { setStatus({ tone: 'bad', text: 'Put a print on at least one pebble first.' }); return }
    if (clash && !overOpen && replacing !== clash.slug) { setReplacing(clash.slug); return }
    setSaving(true)
    setStatus({ tone: 'dim', text: 'Saving…' })
    try {
      const ids = [...new Set(placements.filter(Boolean).map((p) => p.print))]
      const body = {
        name: name.trim(),
        model: modelId,
        plain,
        replace: !!clash,
        pebbles: placements.map((p) => (p ? { ...cleanPlacement(p), print: ids.indexOf(p.print) } : null)),
        prints: await Promise.all(ids.map(async (id) => {
          const p = prints.find((x) => x.id === id)
          return { name: p.name, data: await asDataUrl(p.blob) }
        })),
        preview: await viewRef.current?.snapshot().then((b) => (b ? asDataUrl(b) : null)),
      }
      const res = await fetch(`${API}/pebble-designs`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const out = await res.json().catch(() => ({}))
      if (res.status === 409 && out.exists) {
        // Saved by somebody else since this page listed them.
        await loadDesigns()
        setReplacing(out.slug)
        setStatus({ tone: 'bad', text: out.error })
        return
      }
      if (!res.ok) { setStatus({ tone: 'bad', text: out.error ?? `Could not save (${res.status}).` }); return }
      const d = out.design
      setOpened({ slug: d.slug, name: d.name })
      setReplacing(null)
      setClean(snapshotOf(name, plain, placements))
      setStatus({ tone: 'good', text: `Saved “${d.name}” — assets/textures/pebble/designs/${d.slug}/` })
      loadDesigns()
    } catch (e) {
      setStatus({ tone: 'bad', text: `Could not save: ${e.message}` })
    } finally {
      setSaving(false)
    }
  }

  // A different name is a different question.
  useEffect(() => { setReplacing(null) }, [slug])

  const pl = selected != null ? placements[selected] : null
  const plPrint = pl ? prints.find((p) => p.id === pl.print) : null

  // The tests' way in, in development only.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__lab = { placements, prints, selected, name, opened, designs, textures, parts: parts.current, side }
  })

  const onModel = useCallback((_m, pp) => {
    parts.current = pp
    if (pp?.printSide) setSide(pp.printSide)
  }, [])

  const signedIn = who.status === 'in'
  const saveLabel = saving ? 'Saving…'
    : clash && (overOpen || replacing === clash.slug) ? `Save over “${clash.name}”`
      : 'Save design'

  return (
    <div
      className="flex h-screen flex-col bg-bg text-txt"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files) }}
    >
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
        <h1 className="font-display text-[15px] font-bold">Pebble print lab</h1>
        <span className="rounded-full bg-fill px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-txt-3">Temporary tool</span>
        <span className="ml-auto text-[12px] text-txt-3">{signedIn ? who.user.email : null}</span>
        <a href={import.meta.env.BASE_URL} className={`${btn('outline')} h-8 px-3`}>Back to the configurator</a>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* --- the view ---------------------------------------------------- */}
        <main
          className="relative min-w-0 flex-1"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            const at = viewRef.current?.pickAt(e.clientX, e.clientY) ?? null
            if (at != null) onDropOnPebble(e, at)
            else if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files)
          }}
        >
          {ready ? (
            <LabView
              ref={viewRef} modelId={modelId} placements={placements} textures={textures} plain={plain}
              selected={selected} onPick={(i) => setSelected(i)} numbers={numbers} view={view}
              resetKey={resetKey} onModel={onModel}
            />
          ) : (
            <div className="grid h-full place-items-center p-8 text-center text-[13px] text-txt-2">
              No Pebble model in the catalogue. Is the API running (npm run dev), with the asset folder in place?
            </div>
          )}
          <div className="absolute left-3 top-3 flex gap-1.5">
            {[['angled', 'Angled'], ['below', 'From below']].map(([v, label]) => (
              <button key={v} type="button" data-lab-view={v} className={`${btn('ghost', view === v)} h-8 px-3 shadow-sm`}
                onClick={() => { setView(v); setResetKey((n) => n + 1) }}>{label}</button>
            ))}
            <button type="button" data-lab-numbers className={`${btn('ghost', numbers)} h-8 px-3 shadow-sm`} onClick={() => setNumbers((v) => !v)}>
              Numbers
            </button>
          </div>
          <p className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-white/80 px-2.5 py-1.5 text-[11px] text-ink-900 shadow-sm">
            Click a pebble to choose it · drag to turn the view, scroll to zoom · drop a print on a pebble to put it there
          </p>
        </main>

        {/* --- the panel ---------------------------------------------------- */}
        <aside className="w-[380px] shrink-0 overflow-y-auto border-l border-line bg-surface" data-lab-panel>
          <Section title="Design" right={dirty ? <span className="text-[11px] text-txt-3" data-lab-dirty>Not saved</span> : null}>
            <div className="space-y-2.5">
              <input
                data-lab-name value={name} onChange={(e) => setName(e.target.value)} maxLength={80}
                placeholder="Name this design" aria-label="Design name"
                className="h-9 w-full rounded-md border border-line bg-surface-2 px-3 text-[13px] text-txt outline-none focus:border-accent"
                onKeyDown={(e) => { if (e.key === 'Enter') save() }}
              />
              <label className="flex items-center justify-between gap-2 text-[11px] text-txt-2">
                <span>Pebbles with no print</span>
                <input type="color" value={plain} onChange={(e) => setPlain(cleanPlain(e.target.value))} data-lab-plain className="h-7 w-12 cursor-pointer rounded border border-line bg-transparent" />
              </label>
              <div className="flex gap-2">
                <button type="button" data-lab-save className={`${btn(clash && !overOpen && replacing === clash.slug ? 'danger' : 'solid')} h-9 flex-1 px-3`}
                  disabled={saving || !signedIn} onClick={save}>{saveLabel}</button>
                <button type="button" data-lab-new className={`${btn('outline')} h-9 px-3`} onClick={fresh}>New</button>
              </div>
              {clash && !overOpen && replacing === clash.slug && (
                <Note tone="bad">“{clash.name}” is already saved. Click again to replace it, or change the name.</Note>
              )}
              {!signedIn && who.status !== 'unknown' && (
                <Note tone="bad">
                  Sign in to save: open <a className="underline" href={import.meta.env.BASE_URL}>the configurator</a>, sign in there, then reload this page.
                </Note>
              )}
              {status && <div data-lab-status><Note tone={status.tone}>{status.text}</Note></div>}
            </div>
          </Section>

          <Section title="Pebbles" right={<span className="text-[11px] text-txt-3">{printed} of {count} printed</span>}>
            {model?.outlines?.length ? (
              <Plan
                outlines={model.outlines} side={side} placements={placements} prints={prints}
                selected={selected} onPick={setSelected} onDropPrint={onDropOnPebble}
              />
            ) : <Note>The Pebble is loading…</Note>}
            <p className="mt-2 text-[11px] leading-snug text-txt-3">Seen from below, front of the room at the top — each print where the view puts it.</p>
          </Section>

          <Section title={selected != null ? `Pebble ${selected + 1}` : 'Pebble'}>
            {selected == null ? (
              <Note>Choose a pebble — on the plan above or in the view.</Note>
            ) : !pl ? (
              <Note>No print yet. Click one of your prints below to put it on this pebble, or drop one on it.</Note>
            ) : (
              <div className="space-y-3.5" data-lab-controls>
                <div className="flex items-center gap-3">
                  {plPrint && <img src={plPrint.url} alt="" className="h-12 w-12 rounded object-cover ring-1 ring-line" />}
                  <div className="min-w-0 text-[12px]">
                    <div className="truncate font-medium text-txt" title={plPrint?.name}>{plPrint?.name ?? 'Print'}</div>
                    <div className="text-txt-3">{placements.filter((p) => p?.print === pl.print).length > 1 ? `on ${placements.filter((p) => p?.print === pl.print).length} pebbles` : 'on this pebble'}</div>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-[11px] font-medium text-txt-2">Fit</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LAB_FITS.map((f) => (
                      <button key={f} type="button" data-lab-fit={f} className={`${btn('ghost', pl.fit === f)} h-8 px-2`} onClick={() => change({ fit: f })}
                        title={f === 'shared' ? 'One size on all eight, as Statement prints are' : 'As wide as this pebble, so the print fills it'}>
                        {f === 'shared' ? 'Same size on all' : 'Fill this pebble'}
                      </button>
                    ))}
                  </div>
                </div>

                <Range label="Size" data="size" value={pl.size} min={LAB_SIZE.min} max={LAB_SIZE.max} step={0.01}
                  show={(v) => `${Math.round(v * 100)}%`} onChange={(v) => change({ size: v })} />

                <div>
                  <Range label="Turn" data="turn" value={pl.turn} min={-180} max={180} step={1}
                    show={(v) => `${Math.round(v)}°`} onChange={(v) => change({ turn: v })} />
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    <button type="button" data-lab-turn="-90" className={`${btn()} h-7`} onClick={() => change({ turn: foldTurn(pl.turn - 90) })} title="A quarter turn anticlockwise, as seen from below">↺ 90°</button>
                    <button type="button" data-lab-turn="90" className={`${btn()} h-7`} onClick={() => change({ turn: foldTurn(pl.turn + 90) })} title="A quarter turn clockwise, as seen from below">↻ 90°</button>
                  </div>
                </div>

                <Range label="Slide right" data="x" value={pl.x} min={-LAB_MOVE} max={LAB_MOVE} step={0.005}
                  show={(v) => `${Math.round(v * 100)}%`} onChange={(v) => change({ x: v })} />
                <Range label="Slide up" data="y" value={pl.y} min={-LAB_MOVE} max={LAB_MOVE} step={0.005}
                  show={(v) => `${Math.round(v * 100)}%`} onChange={(v) => change({ y: v })} />

                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" data-lab-flip className={`${btn('ghost', pl.flip)} h-8`} onClick={() => change({ flip: !pl.flip })}>Mirror</button>
                  <button type="button" data-lab-reset className={`${btn()} h-8`} onClick={() => setAt(selected, defaultPlacement(pl.print))}>Reset</button>
                  <button type="button" data-lab-all className={`${btn()} h-8`}
                    onClick={() => setPlacements((was) => was.map(() => ({ ...pl })))}
                    title="This print, sitting just like this, on every pebble">Use on all {count}</button>
                  <button type="button" data-lab-remove className={`${btn('danger')} h-8`} onClick={() => setAt(selected, null)}>Remove print</button>
                </div>
              </div>
            )}
          </Section>

          <Section
            title="Your prints"
            right={(
              <button type="button" data-lab-add className={`${btn('outline')} h-7 px-2.5`} onClick={() => fileRef.current?.click()}>
                Add prints…
              </button>
            )}
          >
            <input
              ref={fileRef} type="file" accept="image/*" multiple className="hidden" data-lab-file
              onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
            />
            {busy > 0 && <Note>Reading {busy} print{busy === 1 ? '' : 's'}…</Note>}
            {prints.length ? (
              <div className="grid grid-cols-3 gap-2" data-lab-prints>
                {prints.map((p) => {
                  const on = pl?.print === p.id
                  return (
                    <div key={p.id} className="group relative">
                      <button
                        type="button" data-lab-print={p.id} draggable
                        onDragStart={(e) => { e.dataTransfer.setData('text/x-lab-print', p.id); e.dataTransfer.effectAllowed = 'copy' }}
                        onClick={() => putPrint(p.id)}
                        title={`${p.name}${selected != null ? ` — put on pebble ${selected + 1}` : ' — put on the next pebble without a print'}`}
                        className={`block aspect-square w-full overflow-hidden rounded-md ring-offset-2 ring-offset-surface ${on ? 'ring-2 ring-accent' : used.has(p.id) ? 'ring-1 ring-line-strong' : 'ring-1 ring-line'}`}
                      >
                        <img src={p.url} alt={p.name} className="h-full w-full object-cover" draggable={false} />
                      </button>
                      <div className="mt-1 truncate text-[10px] text-txt-3" title={p.name}>{p.name}</div>
                      {!used.has(p.id) && (
                        <button
                          type="button" aria-label={`Take ${p.name} out of the list`} data-lab-drop-print={p.id}
                          onClick={() => dropPrint(p.id)}
                          className="absolute right-1 top-1 hidden h-5 w-5 place-items-center rounded-full bg-black/60 text-[11px] text-white group-hover:grid"
                        >×</button>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-line px-3 py-5 text-center text-[12px] leading-relaxed text-txt-3">
                Add your prints, or drop the files anywhere on this page. They are kept at {LAB_PRINT_PX} px on the longer side.
              </p>
            )}
          </Section>

          <Section title="Saved designs" right={signedIn ? <button type="button" className="text-[11px] text-txt-3 hover:text-accent" onClick={loadDesigns}>Refresh</button> : null}>
            {!signedIn ? (
              <Note>Sign in to see them.</Note>
            ) : designs.length ? (
              <ul className="space-y-2" data-lab-designs>
                {designs.map((d) => (
                  <li key={d.slug}>
                    <button
                      type="button" data-lab-design={d.slug} onClick={() => open(d)}
                      className={`flex w-full items-center gap-3 rounded-md p-1.5 text-left hover:bg-fill ${opened?.slug === d.slug ? 'bg-fill-2 ring-1 ring-accent' : ''}`}
                    >
                      {d.preview
                        ? <img src={designFileUrl(d, d.preview)} alt="" className="h-12 w-16 shrink-0 rounded object-cover ring-1 ring-line" />
                        : <span className="h-12 w-16 shrink-0 rounded bg-fill" />}
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-medium text-txt">{d.name}</span>
                        <span className="block text-[11px] text-txt-3">
                          {d.pebbles.filter(Boolean).length} printed · {d.prints.length} print{d.prints.length === 1 ? '' : 's'} · {when(d.savedAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Note>None yet. Saved designs go to assets/textures/pebble/designs/, a folder each.</Note>
            )}
          </Section>
        </aside>
      </div>
    </div>
  )
}
