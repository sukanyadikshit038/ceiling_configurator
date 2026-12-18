// The schedule / bill of materials: what the ceiling would be ordered as.
//
// It lived at the foot of the right panel, which is gone — the panel's
// contents moved into the editor modal, and this is that modal's Schedule tab.
// Quantities are read off the saved document, never off the scene.

import { useStore, itemArea, scheduleByGroup } from '../lib/store.js'
import { bomSummary } from '../lib/bom.js'
import { COLOUR_FAMILIES } from '../lib/catalog.js'
import { finishName, swatchSpec, swatchCss } from '../lib/swatch.js'
import { Panel, Stat, Empty, Note } from './bits.jsx'
import { groupedMm } from '../lib/units.js'

/**
 * Quantities read off the saved document, never off the scene.
 *
 * A set is one item but N fins on an invoice, so this counts fins — including
 * per-fin colour overrides, which a naive count of items would collapse.
 */
/** One zone's lines, under its name. */
function GroupSection({ section, selectGroup }) {
  const { schedule: bom } = section
  return (
    <div className="mt-3 border-t border-line-soft pt-2 first:mt-1 first:border-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-2">
        {section.id ? (
          <button
            type="button"
            onClick={() => selectGroup(section.id)}
            title="Select this group"
            className="font-display text-[12px] font-semibold text-txt hover:text-accent"
          >
            {section.name}
          </button>
        ) : (
          <span className="font-display text-[12px] font-semibold text-txt-3">
            {section.name}
          </span>
        )}
        <span className="text-[10px] tabular-nums text-txt-3">
          {bom.totalQty} units · {section.coveredM2.toFixed(1)} m² of ceiling
        </span>
      </div>
      <table className="mt-1 w-full text-[11px]">
        <tbody className="text-txt-2">
          {bom.rows.map((r) => (
            <tr key={r.key} className="border-t border-line-soft">
              <td className="py-1 pr-2">{r.name}</td>
              <td className="py-1 text-txt-3">{r.finishLabel ?? r.colour ?? '—'}</td>
              <td className="py-1 text-right tabular-nums">{r.qty}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * `only`: the sets to count — the editor's, what it is editing ("bom should
 * only show the bom of the module in the edit modal"). Without it, the whole
 * ceiling, with what the selection takes of it.
 */
export default function Schedule({ only = null }) {
  const all = useStore((s) => s.items)
  const items = only ?? all
  const groups = useStore((s) => s.groups)
  const selectGroup = useStore((s) => s.selectGroup)
  const room = useStore((s) => s.room())
  // The same totals the BOM tiles over the canvas show — see lib/bom.js.
  const { bom, hasBaffles, covered, zoneM2: ceilingArea, coveredPct: footprintPct } = bomSummary(items, room)
  // one set or a few: one table, not the ceiling's zones
  const sections = only ? null : scheduleByGroup(items, groups)
  // What the SELECTION takes, beside what everything takes.
  //
  // Read off selectedIds rather than calling selectedItems() in the selector:
  // that builds a fresh array every time the store changes, which is never
  // Object.is-equal to the last one, so this panel would re-render on every
  // keystroke anywhere in the app.
  const pickedIds = useStore((s) => s.selectedIds)
  const picked = only ? [] : items.filter((i) => pickedIds.includes(i.id))
  // what the sets counted take of the zone, when they are a module's
  const onlyM2 = only ? items.reduce((n, i) => n + itemArea(i), 0) : 0
  const pickedM2 = picked.reduce((n, i) => n + itemArea(i), 0)

  return (
    <Panel title="Schedule / BOM">
      {!items.length ? (
        <Empty>Place a product to build a schedule. Quantities come from the saved layout, not the render.</Empty>
      ) : (
        <>
          {/* BAFFLE RUN only where there are baffles: it is the fins' length end
              to end, how a baffle is ordered, and nothing else has one — on a
              ceiling of tiles or clouds it read "0 mm" forever. In mm like every
              length; the areas beside it stay m². */}
          <div className={`grid ${hasBaffles ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5`}>
            <Stat label="Units" value={bom.totalQty} />
            {hasBaffles && <Stat label="Total baffle length" value={groupedMm(bom.totalRunM)} unit="mm" />}
            {/* the sets' own area, for a module; the ceiling's covered, else */}
            <Stat label={only ? 'Area' : 'Ceiling'} value={covered.toFixed(only ? 2 : 1)} unit="m²" />
          </div>

          <div className="mt-2 space-y-0.5">
            {only ? (
              <Note>
                <span data-schedule-only>
                  {items.length === 1 ? 'This set takes' : `These ${items.length} take`}{' '}
                  {onlyM2.toFixed(2)} m² of the {ceilingArea.toFixed(1)} m² ceiling
                  {ceilingArea > 0 && ` — ${((onlyM2 / ceilingArea) * 100).toFixed(1)}%`}
                </span>
              </Note>
            ) : (
              <Note>
                {footprintPct.toFixed(0)}% of the {ceilingArea.toFixed(1)} m² ceiling is covered
              </Note>
            )}
            {picked.length > 0 && (
              <Note>
                {picked.length === 1 ? 'The selected set takes' : `${picked.length} selected sets take`}
                {' '}{pickedM2.toFixed(2)} m² of it
                {ceilingArea > 0 && ` — ${((pickedM2 / ceilingArea) * 100).toFixed(1)}% of the zone`}
              </Note>
            )}
            {/* THE ZONE, NOT THE MATERIAL. A run of fins reserves the rectangle
                it spreads over and most of that rectangle is air. Saying so
                here is cheaper than having somebody work out later why 24
                baffles "cover" a third of the room. */}
            <Note>
              Counted as the area each set reserves, gaps included — nothing else can go there.
            </Note>
          </div>

          {/* By ZONE where there are zones, flat where there are not. The
              sections are whole schedules of their own, so they add up to the
              totals above rather than re-slicing them. */}
          {sections ? (
            <div className="mt-2">
              {sections.map((sec) => (
                <GroupSection key={sec.id ?? 'loose'} section={sec} selectGroup={selectGroup} />
              ))}
            </div>
          ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-left text-txt-3">
                  <th className="pb-1.5 font-medium">Item</th>
                  <th className="pb-1.5 font-medium">Finish</th>
                  <th className="pb-1.5 text-right font-medium">Qty</th>
                </tr>
              </thead>
              <tbody className="text-txt-2">
                {bom.rows.map((r) => (
                  <tr key={r.key} className="border-t border-line-soft">
                    <td className="py-1.5">
                      {r.name}
                      <span className="text-txt-3">
                        {' '}{r.lengthMm}×{r.depthMm}{r.thickness ? `×${r.thickness}` : ''}
                      </span>
                    </td>
                    <td className="py-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <i className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-line" style={swatchCss(swatchSpec(r))} />
                        <span className="truncate" title={COLOUR_FAMILIES[r.family]?.label}>{finishName(r)}</span>
                      </span>
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-txt">{r.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}
    </Panel>
  )
}
