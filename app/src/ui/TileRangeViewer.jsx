// EVERY RANGE, AND EVERY PRINT IN IT, ON ONE SCREEN.
//
// Asked for as: "in ceiling tiles, under the range section, where it says
// lay-in tile, keep a button which says View in detail, which will open a
// modal which will show the ranges and prints. It will be a big modal. It will
// have all the ranges' titles and prints, and if we select any in that, it will
// be selected in the sidebar." Decided with the user:
//   - EVERY range, each with its own faces: Wood Classic's veneers,
//     Perforation's veneers and perforations, Univic Strip's colours by style,
//     and every printed design — Floral in its sets of four;
//   - ONE SCROLL, every range after the last, with the ranges listed down the
//     left to jump to one;
//   - a pick is made at once — the sidebar behind shows it — and the viewer
//     STAYS OPEN until Done, so a print can be tried against the ceiling and
//     another one tried after it;
//   - a range not made in the size or board already chosen is shown GREYED,
//     with why ("600 × 600 only"), the way the Range list says it: its prints
//     can be looked at and not picked.
//
// DOWNLOADS: "have a download functionality for single or multiple textures
// ... when a texture is selected a download button comes in the same panel as
// where the close button is, and every sub category should have a download
// all button which downloads the zip". So:
//   - beside the ×, Download, once something is chosen: its full-size
//     texture, or a zip of them when the choice is more than one file (a set
//     of four, a veneer with its perforation);
//   - Download all on every sub-category — Base colour, Perforation, a
//     style, the sets, the single panels — or, where a range is one group, by
//     its title: a zip of every file in it, at the size shown. A greyed range
//     still downloads; looking at its prints is allowed, and so is keeping
//     them. See lib/download.js and DownloadButton.
//
// A pick is the same change the sidebar's own controls make — a range and its
// face in one patch, through the same onChange — so whatever the sidebar does
// with a choice (reconcile, the X × Y a whole set starts at, a placed block
// refusing to grow into its neighbour) it does with this one.

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import {
  TILE_SIZES, TILE_TEX, PATTERN_TEX, SET_LETTERS,
  tileTypesOffered, tileRangeMisfit, tileSizesOffered, woodsFor, perforationsFor, isArteFamily, NEST_FAMILY,
  patternsFor, patternSets, patternSetOf, patternStyles, patternsInStyle, tileFacing,
} from '../lib/tiles.js'
import { previewUrl, thumbFor, warmThumbs, subscribeThumbs, thumbVersion } from '../lib/tileThumbs.js'
import { assetUrl } from '../lib/assets.js'
import { baseName } from '../lib/download.js'
import DownloadButton from './DownloadButton.jsx'
import { CHOSEN_CARD } from './viewerCards.js'

/** A face's full-size file, to download: where it is, its own name, its weight. */
const fileOf = (f) => (f?.file ? { url: assetUrl((f.dir ?? TILE_TEX) + f.file), name: baseName(f.file), bytes: f.bytes } : null)
/** Every file a group holds: its faces, or its sets' panels. */
const filesOf = (g) => (g.sets ? g.sets.flatMap((s) => s.panels) : g.faces ?? []).map(fileOf).filter(Boolean)
/** A sub-category's name for its zip and its button, when the group has none of its own. */
const groupName = (g) => g.label ?? (g.sets ? 'Sets of 4' : 'Prints')
/**
 * A zip's name: the range, the sub-category when it has one, and the size for
 * Wood Classic, whose veneers and perforations are filed per size —
 * "Wood Classic - Base colour - 600 × 600".
 */
const zipNameOf = (t, part, size) =>
  [t.label, part, t.range === 'woodClassic' ? TILE_SIZES[size]?.label ?? size : null].filter(Boolean).join(' - ')

/**
 * One face's picture: the built preview, over the sidebar's small thumbnail
 * while it loads — and the thumbnail alone where no preview was built, asked
 * for then rather than for every face up front.
 */
function FacePicture({ file, dir }) {
  const [broken, setBroken] = useState(false)
  const src = previewUrl(file, dir)
  const thumb = thumbFor(file, dir)
  useEffect(() => { if (broken || !src) warmThumbs([file], dir) }, [broken, src, file, dir])
  return (
    <span
      className="absolute inset-0 block bg-fill-2"
      style={thumb ? { backgroundImage: `url(${thumb})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
    >
      {src && !broken && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      )}
    </span>
  )
}

/** The tick on a chosen card. */
function Tick() {
  return (
    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-on-accent shadow">
      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 6.2 5 8.6l4.5-5" />
      </svg>
    </span>
  )
}

/** One face: its picture, at its tile's shape, and its name under it. */
function FaceCard({ face, wide, disabled, reason, onPick }) {
  return (
    <button
      type="button"
      data-range-face={face.code}
      aria-pressed={face.chosen}
      disabled={disabled}
      title={disabled ? `${face.name} — ${reason}` : face.name}
      onClick={() => onPick(face.pick)}
      className={`group flex min-w-0 flex-col gap-1.5 text-left transition-transform duration-200 ease-out ${
        face.chosen ? CHOSEN_CARD : ''} ${disabled ? 'cursor-not-allowed' : ''}`}
    >
      <span
        className={`relative block w-full overflow-hidden rounded-md ring-offset-2 ring-offset-surface transition ${
          wide ? 'aspect-[2/1]' : 'aspect-square'
        } ${face.chosen ? 'ring-2 ring-accent' : 'ring-1 ring-line group-enabled:group-hover:ring-line-strong'}`}
      >
        <FacePicture file={face.file} dir={face.dir} />
        {face.chosen && <Tick />}
      </span>
      <span className={`truncate text-[11px] ${face.chosen ? 'font-medium text-txt' : 'text-txt-2'}`}>
        {face.name}
      </span>
    </button>
  )
}

/**
 * A SET — one design in four panels, A B over C D — as the sidebar shows it:
 * the four apart so each can be picked, closing up into the pattern while the
 * pointer is on "Use all 4", and joined while the whole set is the choice.
 */
function SetCard({ set, disabled, reason, onPick }) {
  const [joining, setJoining] = useState(false)
  const joined = set.chosen || joining
  return (
    <div data-range-set={set.id} className={`flex min-w-0 flex-col gap-1.5 transition-transform duration-200 ease-out ${set.chosen ? CHOSEN_CARD : ''}`}>
      <div
        data-joined={joined ? 'true' : 'false'}
        className={`grid grid-cols-2 rounded-md transition-[gap] duration-300 ease-out ${joined ? 'gap-0' : 'gap-1'} ${
          set.chosen ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}`}
      >
        {set.panels.map((panel, q) => (
          <button
            key={panel.code}
            type="button"
            data-range-face={panel.code}
            aria-pressed={panel.chosen}
            aria-label={`${set.name} · ${SET_LETTERS[q]}`}
            disabled={disabled}
            title={disabled ? `${set.name} · ${SET_LETTERS[q]} — ${reason}` : `${set.name} · ${SET_LETTERS[q]} — ${panel.code}`}
            onClick={() => onPick(panel.pick)}
            className={`group relative aspect-square overflow-hidden transition-all duration-300 ease-out ${
              joined ? 'rounded-none' : 'rounded-[4px]'} ${
              panel.chosen ? 'z-10 scale-[1.08] ring-2 ring-accent' : joined ? '' : 'ring-1 ring-line'} ${
              disabled ? 'cursor-not-allowed' : ''}`}
          >
            <FacePicture file={panel.file} dir={PATTERN_TEX} />
            <span className={`absolute left-1 top-1 rounded-sm bg-surface/75 px-1 text-[9px] font-semibold leading-tight text-txt transition-opacity duration-200 ${
              joined ? 'opacity-0' : 'opacity-100'}`}>
              {SET_LETTERS[q]}
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className={`truncate text-[11px] ${set.chosen ? 'font-medium text-txt' : 'text-txt-2'}`} title={set.id}>
          {set.name}
        </span>
        <button
          type="button"
          data-range-use-all={set.id}
          aria-pressed={set.chosen}
          disabled={disabled}
          onPointerEnter={() => setJoining(true)}
          onPointerLeave={() => setJoining(false)}
          onFocus={() => setJoining(true)}
          onBlur={() => setJoining(false)}
          onClick={() => onPick(set.pick)}
          className={`h-6 shrink-0 rounded px-2 text-[10px] font-medium transition-colors disabled:cursor-not-allowed ${
            set.chosen ? 'bg-accent text-on-accent' : 'bg-fill text-txt-2 enabled:hover:bg-fill-2 enabled:hover:text-txt'}`}
        >
          {set.chosen ? 'All 4 — chosen' : 'Use all 4'}
        </button>
      </div>
    </div>
  )
}

/**
 * What a range offers, as groups of faces — each with the patch that picks it,
 * and whether it is the one chosen now. Read off the same lists the sidebar
 * reads, so the viewer cannot offer a face the sidebar would not.
 */
function groupsOf(t, p, size) {
  const mine = p.ttype === t.id
  const wide = size === '1200x600'
  if (t.range === 'woodClassic') {
    const veneers = {
      key: 'wood', label: 'Base colour', wide,
      faces: woodsFor(size).map((w) => ({
        code: w.code, name: w.code, file: w.file, dir: undefined, bytes: w.bytes,
        chosen: mine && p.wood === w.code, pick: { ttype: t.id, wood: w.code },
      })),
    }
    if (!t.perforated) return [veneers]
    return [veneers, {
      key: 'perforation', label: 'Perforation', wide,
      faces: perforationsFor(size).map((f) => ({
        code: f.code, name: f.code, file: f.file, dir: undefined, bytes: f.bytes,
        chosen: mine && p.perforation === f.code, pick: { ttype: t.id, perforation: f.code },
      })),
    }]
  }
  if (t.range !== 'pattern') return []
  const family = t.family
  const styles = patternStyles(family)
  if (styles.length) {
    return styles.map((style) => ({
      key: style, label: style, wide: false,
      faces: patternsInStyle(family, style).map((x) => ({
        code: x.code, name: x.colour ?? x.code, file: x.file, dir: PATTERN_TEX, bytes: x.bytes,
        chosen: mine && p.pattern === x.code, pick: { ttype: t.id, pattern: x.code },
      })),
    }))
  }
  const sets = patternSets(family)
  const inSets = new Set(sets.flatMap((s) => s.panels.map((x) => x.code)))
  const face = (x) => ({
    code: x.code, name: x.code, file: x.file, dir: PATTERN_TEX, bytes: x.bytes,
    chosen: mine && !p.patternSet && p.pattern === x.code,
    pick: { ttype: t.id, pattern: x.code, patternSet: null },
  })
  const groups = []
  if (sets.length) {
    groups.push({
      key: 'sets', label: null, sets: sets.map((s) => ({
        id: s.id, name: s.name, chosen: mine && p.patternSet === s.id,
        // A whole set: see onPickSet, which starts the block at 2 x 2.
        pick: { set: s.id, ttype: t.id },
        panels: s.panels.map(face),
      })),
    })
  }
  const loose = patternsFor(family).filter((x) => !inSets.has(x.code))
  if (loose.length) groups.push({ key: 'loose', label: sets.length ? 'Single panels' : null, wide: false, faces: loose.map(face) })
  return groups
}

/**
 * How many there are to pick from, said as what they are: a veneer and a
 * perforation are not prints, and a Univic Strip face is a colour.
 */
const NOUNS = { wood: ['veneer', 'veneers'], perforation: ['perforation', 'perforations'] }
function countOf(t, groups) {
  const n = (k, [one, many]) => `${k} ${k === 1 ? one : many}`
  if (t.range === 'woodClassic') {
    return groups.map((g) => n(g.faces.length, NOUNS[g.key])).join(' · ')
  }
  const sets = groups.find((g) => g.sets)?.sets.length ?? 0
  const faces = groups.reduce((k, g) => k + (g.faces?.length ?? 0), 0)
  if (sets) return n(sets, ['set', 'sets']) + ' of 4'
  return n(faces, t.printed === false ? ['colour', 'colours'] : ['print', 'prints'])
}

export default function TileRangeViewer({ params: p, onChange, onPickSet, onClose }) {
  useSyncExternalStore(subscribeThumbs, thumbVersion, thumbVersion)
  const dialog = useRef(null)
  const scroller = useRef(null)
  const pressed = useRef(false)
  // The size the faces are shown at: the one chosen, else the first there is.
  const size = p.size ?? tileSizesOffered()[0] ?? '600x600'
  // IN THE FOUR MAIN RANGES' ORDER: Arte's collections under an "Arte"
  // heading, then Wood Classics, Wood Perforations and Nest — "four main
  // categories in ceiling tiles are arte, wood classics, wood perforations,
  // and nest … all the other textures come under arte". It was the veneers
  // first and every printed range, Nest among them, under "Printed".
  const all = tileTypesOffered()
  const main = ['wood-classic', 'perforated', NEST_FAMILY]
  const others = all.filter((t) => !isArteFamily(t.id))
  const offered = [
    ...all.filter((t) => isArteFamily(t.id)),
    ...main.map((id) => others.find((t) => t.id === id)).filter(Boolean),
    ...others.filter((t) => !main.includes(t.id)),
  ]
  // where each heading goes: "Arte" over the first of its, "Other ranges" over the rest
  const arteCount = offered.filter((t) => isArteFamily(t.id)).length
  const ranges = offered.map((t) => {
    const groups = groupsOf(t, p, size)
    return { t, groups, count: countOf(t, groups), misfit: tileRangeMisfit(t.id, { size: p.size, thickness: p.thickness }) }
  })
  const [inView, setInView] = useState(p.ttype ?? offered[0]?.id ?? null)

  // Opens AT the range chosen, so what is on the ceiling is what is on screen.
  useLayoutEffect(() => {
    const box = scroller.current
    const at = p.ttype && box?.querySelector(`[data-range-section="${CSS.escape(p.ttype)}"]`)
    if (at) box.scrollTop = at.offsetTop - box.offsetTop - 16
    dialog.current?.focus({ preventScroll: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ESCAPE CLOSES THIS, and only this. Heard on the window ahead of everyone
  // (capture), because the app's own Escape would close the editor behind or
  // drop the selection. Every other key stops at the viewer too: Delete with
  // a card focused must not delete the set being edited behind it.
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (!dialog.current?.contains(e.target)) e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  // The range at the top of the scroll is the one lit on the list.
  const onScroll = () => {
    const box = scroller.current
    if (!box) return
    let at = null
    for (const s of box.querySelectorAll('[data-range-section]')) {
      if (s.offsetTop - box.offsetTop - box.scrollTop <= 48) at = s.dataset.rangeSection
    }
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) {
      at = box.querySelector('[data-range-section]:last-of-type')?.dataset.rangeSection ?? at
    }
    setInView(at ?? offered[0]?.id ?? null)
  }
  const jump = (id) => {
    const box = scroller.current
    const at = box?.querySelector(`[data-range-section="${CSS.escape(id)}"]`)
    if (!at) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    box.scrollTo({ top: at.offsetTop - box.offsetTop - 16, behavior: still ? 'auto' : 'smooth' })
    setInView(id)
  }

  const pick = (patch) => {
    if (patch.set) onPickSet(patch.set, patch.ttype)
    else onChange(patch)
  }

  // Tab goes round the viewer and not out of it, into the page behind.
  const onKeyDown = (e) => {
    e.stopPropagation()
    if (e.key !== 'Tab') return
    const all = [...dialog.current.querySelectorAll('button:not([disabled])')]
    if (!all.length) return
    const first = all[0]
    const last = all[all.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
      e.preventDefault(); last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus()
    }
  }

  const chosen = offered.find((t) => t.id === p.ttype) ?? null
  const set = chosen?.family ? patternSetOf(chosen.family, p.patternSet) : null
  const facing = set ? `${set.name} · all 4` : tileFacing(p)
  // WHAT IS CHOSEN, AS FILES: the faces lit in the chosen range — a veneer and
  // its perforation, a print, a style's colour — or a whole set's four.
  const mineGroups = ranges.find((r) => r.t.id === p.ttype)?.groups ?? []
  const chosenFiles = mineGroups.flatMap((g) => (g.sets
    ? g.sets.flatMap((s) => (s.chosen ? s.panels : s.panels.filter((x) => x.chosen)))
    : (g.faces ?? []).filter((f) => f.chosen))).map(fileOf).filter(Boolean)

  return createPortal(
    <div
      data-range-viewer
      className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/40 p-4 sm:p-6"
      // The page behind is under a portal, not under this in the DOM — but
      // React still bubbles to it, and the sidebar's form would read a pick
      // here as a choice in its Range step and move on underneath.
      onClick={(e) => {
        e.stopPropagation()
        if (pressed.current && e.target === e.currentTarget) onClose()
        pressed.current = false
      }}
      onPointerDown={(e) => { e.stopPropagation(); pressed.current = e.target === e.currentTarget }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="range-viewer-title"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex h-full max-h-[880px] w-full max-w-[1200px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-start gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 id="range-viewer-title" className="font-display text-[16px] font-semibold text-txt">
              {/* named as the field that opens it — "VMT Print Series" */}
              VMT Print Series
            </h2>
            <p className="mt-0.5 truncate text-[12px] text-txt-3">
              {[TILE_SIZES[size]?.label, p.thickness ? `${p.thickness} mm` : null].filter(Boolean).join(' · ')}
              {' — '}every range and its prints. Click one to choose it.
            </p>
          </div>
          {chosen && chosenFiles.length > 0 && (
            <DownloadButton
              look="bar"
              data-range-download
              files={chosenFiles}
              zipName={`${chosen.label} - ${facing || chosenFiles.map((f) => f.name).join(' + ')}`}
              label="Download"
              what={chosenFiles.length === 1
                ? `Download ${facing || chosen.label}: the full-size texture`
                : `Download ${facing || chosen.label}: its ${chosenFiles.length} full-size textures as a zip`}
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the range viewer"
            title="Close (Esc)"
            className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[18px] leading-none text-txt-3 transition-colors hover:bg-fill-2 hover:text-txt"
          >
            &times;
          </button>
        </header>

        <div className="flex min-h-0 flex-1">
          <nav aria-label="Ranges" className="hidden w-52 shrink-0 overflow-y-auto border-r border-line-soft p-2 sm:block">
            {ranges.map(({ t, count, misfit }, i) => (
              <div key={t.id}>
                {(i === 0 && arteCount > 0) || (i === arteCount && arteCount > 0) ? (
                  <div data-range-heading className={`px-2.5 pb-1 ${i === 0 ? 'pt-1' : 'pt-3'} text-[10px] font-semibold uppercase tracking-[0.12em] text-txt-3`}>
                    {i === 0 ? 'Arte' : 'Other ranges'}
                  </div>
                ) : null}
                <button
                  type="button"
                  data-range-jump={t.id}
                  aria-current={inView === t.id ? 'true' : undefined}
                  onClick={() => jump(t.id)}
                  className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                    inView === t.id ? 'bg-fill-2' : 'hover:bg-fill'}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[12px] font-medium ${misfit ? 'text-txt-3' : 'text-txt'}`}>
                      {t.label}
                    </span>
                    <span className="block truncate text-[10px] text-txt-3">{misfit ?? count}</span>
                  </span>
                  {p.ttype === t.id && (
                    <span aria-label="chosen" title="Chosen" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                  )}
                </button>
              </div>
            ))}
          </nav>

          <div ref={scroller} onScroll={onScroll} className="min-w-0 flex-1 overflow-y-auto px-5 pb-8 pt-4 sm:px-6">
            {ranges.map(({ t, groups, count, misfit }) => (
              <section
                key={t.id}
                data-range-section={t.id}
                data-range-misfit={misfit ? '' : undefined}
                aria-labelledby={`range-${t.id}`}
                className="border-b border-line-soft py-5 first:pt-1 last:border-b-0"
              >
                <header className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 id={`range-${t.id}`} className={`font-display text-[15px] font-semibold ${misfit ? 'text-txt-3' : 'text-txt'}`}>
                    {t.label}
                  </h3>
                  <span className="text-[11px] text-txt-3">{t.hint}</span>
                  {p.ttype === t.id && (
                    <span className="rounded-full bg-accent/15 px-2 py-px text-[10px] font-semibold text-accent">Chosen</span>
                  )}
                  {misfit && (
                    <span data-range-why className="rounded-full bg-fill-2 px-2 py-px text-[10px] font-medium text-txt-2">
                      {misfit}
                    </span>
                  )}
                  <span className="ml-auto text-[11px] tabular-nums text-txt-3">{count}</span>
                  {/* one group: its Download all by the range's own title */}
                  {groups.length === 1 && filesOf(groups[0]).length > 1 && (
                    <DownloadButton
                      data-range-download-all={`${t.id}|${groups[0].key}`}
                      files={filesOf(groups[0])}
                      zipName={zipNameOf(t, groups[0].label, size)}
                      label="Download all"
                      what={`Download all of ${t.label}, ${filesOf(groups[0]).length} full-size textures, as a zip`}
                    />
                  )}
                </header>
                <div className={`space-y-4 ${misfit ? 'opacity-50' : ''}`}>
                  {groups.map((g) => (
                    <div key={g.key}>
                      {groups.length > 1 ? (
                        // several sub-categories: each its own Download all
                        <div className="mb-2 flex items-center gap-2">
                          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-txt-3">{groupName(g)}</div>
                          {filesOf(g).length > 0 && (
                            <DownloadButton
                              className="ml-auto"
                              data-range-download-all={`${t.id}|${g.key}`}
                              files={filesOf(g)}
                              zipName={zipNameOf(t, groupName(g), size)}
                              label="Download all"
                              what={`Download all of ${t.label} · ${groupName(g)}, ${filesOf(g).length} full-size textures, as a zip`}
                            />
                          )}
                        </div>
                      ) : g.label && (
                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-txt-3">{g.label}</div>
                      )}
                      {g.sets ? (
                        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(176px, 1fr))' }}>
                          {g.sets.map((s) => (
                            <SetCard key={s.id} set={s} disabled={!!misfit} reason={misfit} onPick={pick} />
                          ))}
                        </div>
                      ) : (
                        <div className="grid gap-x-3 gap-y-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${g.wide ? 200 : 120}px, 1fr))` }}>
                          {g.faces.map((f) => (
                            <FaceCard key={f.code} face={f} wide={g.wide} disabled={!!misfit} reason={misfit} onPick={pick} />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {!groups.some((g) => g.sets?.length || g.faces?.length) && (
                    <p className="text-[12px] text-txt-3">No pictures for this range — run npm run manifest.</p>
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>

        <footer className="flex items-center gap-3 border-t border-line-soft px-5 py-3">
          <p data-range-chosen className="min-w-0 flex-1 truncate text-[12px] text-txt-2">
            {chosen
              ? <>Chosen: <span className="font-medium text-txt">{chosen.label}</span>{facing && <> · {facing}</>}</>
              : 'No range chosen yet'}
          </p>
          <button
            type="button"
            data-range-done
            onClick={onClose}
            className="h-8 rounded-md bg-accent px-4 text-[12px] font-semibold text-on-accent transition-colors hover:bg-accent-600"
          >
            Done
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
