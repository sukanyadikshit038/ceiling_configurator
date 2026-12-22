// The focus editor: one set, on its own, with the whole editing form beside it.
//
// The ceiling scene is a layout tool — sets are small, seen from across a room,
// and a single fin is a few pixels wide. This is the other half of the job:
// getting one set right. Same store, same actions, same geometry; the only
// thing that changes is that nothing else is in the way.
//
// NO ROTATE AND NO RESET VIEW in its header — asked for as "remove rotate and
// reset view from isolate mode". Turning a set is the ceiling's business (the
// editor, the selection bar, R); here the view is turned by dragging it, and
// it frames the set afresh each time Isolate opens.

import { useEffect } from 'react'
import { useStore } from '../lib/store.js'
import { baffleLabel } from '../lib/catalog.js'
import { isFinRun } from '../lib/models.js'
import FocusView from '../three/FocusView.jsx'
import TileFocusView from '../three/TileFocusView.jsx'
import CloudFocusView from '../three/CloudFocusView.jsx'
import FlyFocusView from '../three/FlyFocusView.jsx'
import SetEditor from './SetEditor.jsx'
import TileEditor from './TileEditor.jsx'
import CloudFields from './CloudFields.jsx'
import FlyFields from './FlyFields.jsx'
import { PRODUCT_TYPES, PAINT_OFFERED } from '../lib/catalog.js'
import { TILE_SIZES, tileEditCount } from '../lib/tiles.js'
import { flyName } from '../lib/fly.js'
import { Button } from './bits.jsx'
import { PaintStatus } from './PaintBar.jsx'

export default function FocusModal() {
  const focusId = useStore((s) => s.focusId)
  const item = useStore((s) => s.items.find((i) => i.id === s.focusId) ?? null)
  const closeFocus = useStore((s) => s.closeFocus)
  const update = useStore((s) => s.update)
  const selectedFin = useStore((s) => s.selectedFin)
  const focusSolo = useStore((s) => s.focusSolo)
  const setFocusSolo = useStore((s) => s.setFocusSolo)
  // Paint, one part at a time — see lib/paint and paintPointer.paintPart.
  const focusPaint = useStore((s) => s.focusPaint)
  const setFocusPaint = useStore((s) => s.setFocusPaint)

  // The document can drop this set out from under the modal — an undo, a room
  // change, a preset replacing the layout. Rather than teach every one of those
  // actions about the modal, the modal closes when its subject is gone.
  useEffect(() => {
    if (focusId && !item) closeFocus()
  }, [focusId, item, closeFocus])

  if (!item) return null

  // A tile block and a baffle set are the same shape of problem — a whole thing
  // and a part of it — so they share the header and the solo toggle, and
  // differ only in which view and which editor they name.
  const isTile = item.type === 'tiles'
  // A cloud has no parts to reach into, so most of what follows does not apply
  // to it: no solo toggle, no part count, nothing to click. It is here for the
  // FINISH — a 1200 mm cloud is a coin at four metres and a Cloud Series design
  // cannot be judged from there.
  const isCloud = item.type === 'clouds'
  // A Fly likewise: asked for as "we want isolate option for fly too". Its
  // wings all wear the one fabric, so it is here for the finish and the hang,
  // and everything a cloud skips below, a Fly skips too.
  const isFly = item.type === 'fly'
  const tileCount = (item.params.cols ?? 4) * (item.params.rows ?? 3)

  const overrides = isTile
    ? tileEditCount(item.params)
    : isCloud || isFly ? 0
      : Object.keys(item.params.finOverrides ?? {}).length

  // Only a run has fins to pick one out of, so only a run gets the toggle — the
  // same test the chooser uses to decide whether to ask at all. Every block has
  // tiles, so a block always gets it.
  //
  // A TILE BLOCK ONLY now: a baffle run has no Single fin view any more —
  // "remove single fin edit functionality altogether in baffles".
  const isRun = isTile
  const finIndex = selectedFin?.id === item.id ? selectedFin.index : null
  const solo = focusSolo && finIndex != null

  const partName = isTile ? 'tile' : 'fin'
  const partCount = isTile ? tileCount : item.params.count

  const subject = (label, on, onClick, title) => (
    <button
      type="button" onClick={onClick} title={title}
      className={`h-7 shrink-0 whitespace-nowrap px-2.5 text-[12px] font-medium transition-colors ${
        on ? 'bg-accent text-on-accent' : 'text-txt-2 hover:bg-fill hover:text-txt'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-bg">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line-soft px-4">
        {/* The same word as the button that opened it. */}
        <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
          Isolate
        </span>
        <div className="min-w-0">
          <span className="font-display text-[13px] font-semibold text-txt">
            {isTile ? PRODUCT_TYPES.tiles.label
              : isCloud
                ? `${(item.params.shape ?? 'Cloud')} ${item.params.size ?? ''} cloud`
                : isFly ? flyName(item.params.size ?? null, !!item.params.mirrored)
                  : baffleLabel(item.params)}
          </span>
          <span className="ml-2 text-[11px] text-txt-3">
            {isTile && item.params.size && `${TILE_SIZES[item.params.size]?.label} · `}
            {isCloud || isFly
              ? `${Math.round((item.params.drop ?? 0) * 1000)} mm drop`
              : solo
                ? `${partName} ${finIndex + 1} of ${partCount}`
                : `${partCount} ${partName}${partCount === 1 ? '' : 's'}`}
            {overrides > 0 && ` · ${overrides} edited`}
            {' · '}cell {item.cell[0]}, {item.cell[1]}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {isRun && (
            <div className="mr-1.5 flex shrink-0 overflow-hidden rounded-md border border-line">
              {subject(isTile ? 'Whole block' : 'Whole set', !solo, () => setFocusSolo(false),
                isTile ? 'Show the block as it sits' : 'Show the baffle set as it hangs')}
              {subject(isTile ? 'Single tile' : 'Single fin', solo, () => setFocusSolo(true),
                isTile
                  ? 'Show only the selected tile, with the finish it actually has. Picks the first tile if none is selected.'
                  : 'Show only the selected fin, with its own clamps and drop. Picks the first fin if none is selected.')}
            </div>
          )}
          {/* PAINT ONE PART. Decided with the user: on the ceiling the paint
              tool paints whole sets, and here — where a tile can be clicked —
              one at a time. With nothing in hand, the first click picks one
              up. Tiles only now: a fin takes no paint of its own ("nothing
              other than the suspension of a single fin"). Hidden with the
              tool: PAINT_OFFERED. */}
          {isRun && isTile && PAINT_OFFERED && (
            <Button
              variant={focusPaint ? 'solid' : 'outline'}
              className="h-7 px-2.5"
              data-focus-paint
              aria-pressed={focusPaint}
              title={`Paint one ${partName} at a time with the paint in hand — or pick one up off a ${partName}`}
              onClick={() => setFocusPaint(!focusPaint)}
            >
              Paint
            </Button>
          )}
          <Button variant="solid" className="h-7 px-3" onClick={closeFocus}>
            Done
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {/* keyed on the set, so switching focus rebuilds rather than
              inheriting the previous set's camera framing */}
          {isTile
            ? <TileFocusView key={item.id} item={item} />
            : isCloud
              ? <CloudFocusView key={item.id} item={item} />
              : isFly
                ? <FlyFocusView key={item.id} item={item} />
                : <FocusView key={item.id} item={item} />}
          {isRun && isTile && focusPaint && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2">
              <PaintStatus part={partName} onDone={() => setFocusPaint(false)} />
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-center">
            <span className="rounded-md bg-bg/70 px-2.5 py-1 text-[11px] text-txt-3">
              {/* Nothing to click on a cloud or a Fly, so it is not offered. */}
              {isCloud || isFly ? '' : solo
                ? `Showing one ${partName} · pick another from the panel · `
                : focusPaint
                  ? `Click a ${partName} to paint it · `
                  : `Click a ${partName} to edit it · `}
              drag to orbit · scroll to zoom · <b className="font-medium text-txt-2">Esc</b> closes
            </span>
          </div>
        </div>

        <aside className="flex w-[340px] shrink-0 flex-col overflow-y-auto border-l border-line-soft bg-surface">
          {isTile ? <TileEditor item={item} />
            : isCloud ? (
              <div className="p-3.5">
                <CloudFields
                  params={item.params}
                  onChange={(patch) => update(item.id, { params: patch })}
                />
              </div>
            )
              : isFly ? (
                <div className="p-3.5">
                  <FlyFields
                    params={item.params}
                    onChange={(patch) => update(item.id, { params: patch })}
                  />
                </div>
              )
                : <SetEditor item={item} focus />}
        </aside>
      </div>
    </div>
  )
}
