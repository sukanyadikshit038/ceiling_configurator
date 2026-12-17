// NOT USED. "remove single fin edit functionality altogether in baffles":
// nothing imports this any more (see SetEditor). Kept, unimported, so the
// fin picker and a fin's own suspension height can come back without
// rewriting them; delete it once that is settled.
//
// Per-fin editing, shared by the right panel and the focus editor.
//
// Both name the set explicitly rather than relying on the selection, so the
// focus editor keeps working on its subject even when something behind it —
// an undo, say — has cleared the selection.

import { useStore } from '../lib/store.js'
import { dropRangeMm, DropNote } from './BaffleFields.jsx'
import { Panel, Button, Field, SliderStepper, Note } from './bits.jsx'

/**
 * Editor for one fin inside a set: its SUSPENSION HEIGHT, and nothing else.
 *
 * Asked for: "when editing baffles, we shouldn't be allowed to change anything
 * other than the suspension of a single fin". A fin used to take its own
 * finish, thickness, length, height and facing, and could be hidden; a set is
 * made and finished as one run, so all of that is the set's now, changed with
 * All picked. A fin may still hang at its own height — that is how a run
 * steps or waves — so that one field stays.
 *
 * "Reset to set" deletes the fin's override rather than writing the set's
 * current value into it, so the fin follows the set again. It also clears
 * anything a fin was given before this change (a colour, a size, hidden).
 */
export function FinEditor({ item, index }) {
  const updateFinOf = useStore((s) => s.updateFinOf)
  const resetFinOf = useStore((s) => s.resetFinOf)
  const selectFinOf = useStore((s) => s.selectFinOf)

  const p = item.params
  const ov = p.finOverrides?.[index] ?? {}
  const overridden = Object.keys(ov).length > 0
  // A fin hangs from the set's model, so the range is the set's.
  const drop = dropRangeMm(p)

  return (
    <Panel
      title={`Fin ${index + 1} of ${p.count}`}
      right={
        <button
          type="button"
          onClick={() => selectFinOf(item.id, null)}
          className="text-[11px] text-txt-3 hover:text-txt"
        >
          close
        </button>
      }
    >
      <div className="space-y-3.5">
        <Note tone={overridden ? 'warn' : 'dim'}>
          {overridden ? 'This fin differs from the set.' : 'This fin follows the set.'}
        </Note>

        {ov.hidden ? (
          <Note>This fin was hidden before fins lost their own settings. Reset to set shows it again.</Note>
        ) : (
          <>
            {/* THE SAME FIELD THE SET HAS, under the same name and with the
                same limits — see dropRangeMm. The hint says whose number it
                is: a fin with no drop of its own follows the set, and changing
                the set moves it — not obvious from a stepper showing the set's
                value.
                A SLIDER over the box — "make the suspension height in the
                modal a slider". This panel is only ever in a modal (the editor
                or Isolate), with the fin in front of you: sweep it and watch it
                rise and fall, or type the number. */}
            {/* Folded in the editor (Folds), its closed header says the
                height itself, and whose it is. */}
            <Field
              label="Suspension height"
              hint={ov.drop == null ? "the set's" : 'this fin'}
              summary={`${Math.max(Math.round((ov.drop ?? p.drop) * 1000), drop.min)} mm · ${ov.drop == null ? "the set's" : 'this fin'}`}
              help="Slab to the top of this fin."
            >
              <SliderStepper
                value={Math.max(Math.round((ov.drop ?? p.drop) * 1000), drop.min)}
                min={drop.min} max={drop.max} step={10} unit="mm"
                onChange={(v) => updateFinOf(item.id, index, { drop: v / 1000 })}
              />
            </Field>
            <DropNote params={p} />
          </>
        )}

        <Note>
          A single fin only hangs at its own height. Its finish, size and facing are the set's — pick All to change them.
        </Note>

        <Button
          variant="outline"
          className="h-8 w-full"
          disabled={!overridden}
          onClick={() => resetFinOf(item.id, index)}
        >
          Reset to set
        </Button>
      </div>
    </Panel>
  )
}

/**
 * Reach the whole set, or any fin in it, by number.
 *
 * "All" is not a no-op that happens to clear the fin selection: no fin picked
 * IS the whole set selected, and the set is what the colour under it paints.
 * Making that a chip of its own means there is a way back to the set from a
 * fin, and something showing which of the two you are editing.
 */
export function FinPicker({ item, label = true }) {
  const selectedFin = useStore((s) => s.selectedFin)
  const selectFinOf = useStore((s) => s.selectFinOf)
  const overrides = item.params.finOverrides ?? {}
  const n = Math.max(1, item.params.count | 0)
  const whole = !(selectedFin?.id === item.id && selectedFin.index != null)

  return (
    <div>
      {label && (
        <div className="mb-1.5 text-[11px] font-medium text-txt-2">
          Fins <span className="text-txt-3">— click one here or in the 3D view</span>
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          title="Select the whole set — every fin at once"
          onClick={() => selectFinOf(item.id, null)}
          className={`h-6 rounded px-2 text-[10px] font-medium transition ${
            whole ? 'bg-accent text-on-accent' : 'bg-fill text-txt-2 hover:bg-fill-2'
          }`}
        >
          All
        </button>
        {Array.from({ length: n }, (_, i) => {
          const ov = overrides[i]
          const edited = ov && Object.keys(ov).length > 0
          const on = selectedFin?.id === item.id && selectedFin.index === i
          return (
            <button
              key={i}
              type="button"
              title={ov?.hidden ? `Fin ${i + 1} — hidden` : `Fin ${i + 1}${edited ? ' — edited' : ''}`}
              onClick={() => selectFinOf(item.id, on ? null : i)}
              className={`h-6 min-w-[1.5rem] rounded px-1 text-[10px] tabular-nums transition ${
                on ? 'bg-accent text-on-accent'
                  : ov?.hidden ? 'bg-fill text-txt-3 line-through'
                  : edited ? 'bg-accent/20 text-accent'
                  : 'bg-fill text-txt-2 hover:bg-fill-2'
              }`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}
