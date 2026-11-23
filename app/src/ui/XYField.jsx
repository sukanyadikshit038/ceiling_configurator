// The X × Y count on a product's form: how many one click places, X across and
// Y down — see lib/xy.js. First as the tiles' is, typed as theirs is, with the
// axis icons.
//
// On the BRUSH only. A placed set is one set (the X × Y lands as separate
// sets, grouped or not as chosen under the count), so a set's editor and a
// group's have no count to show.
//
// ALWAYS OPEN — pinned, never folded: "the x y thing is collapsed by default
// in all the products, we don't want that".

import { Field, Stepper, AxisIcon, SubLabel, Button } from './bits.jsx'
import { useStore } from '../lib/store.js'
import { XY_FIELD } from '../lib/xy.js'
import FillButtons from './FillButtons.jsx'

/** What each product's count is of, and what the field says about it. */
export const XY_WORDS = {
  clouds: {
    label: 'Clouds X × Y', one: 'cloud', many: 'clouds',
    help: 'How many clouds one click places — X across, Y down — edge to edge, with no gap between them. Grouped, they land as one group, so they move, turn and delete together; Ungrouped, each is one on its own.',
  },
  baffles: {
    label: 'Runs X × Y', one: 'run', many: 'runs',
    help: 'How many baffle runs one click places — X across, Y down. Side by side they keep the run\'s own spacing between them, so the fins stay evenly spaced; end to end they meet. Grouped, they land as one group, so they move, turn and delete together; Ungrouped, each is one on its own.',
  },
  fly: {
    label: 'Fly X × Y', one: 'Fly', many: 'Flys',
    help: 'How many Flys one click places — X across, Y down — edge to edge, with no gap between them. Grouped, they land as one group, so they move, turn and delete together; Ungrouped, each is one on its own.',
  },
  pebble: {
    label: 'Pebble X × Y', one: 'Pebble', many: 'Pebbles',
    help: 'How many Pebbles one click places — X across, Y down — edge to edge, with no gap between them. Grouped, they land as one group, so they move, turn and delete together; Ungrouped, each is one on its own.',
  },
}

export default function XYField({ type, params: p, onChange }) {
  const words = XY_WORDS[type]
  if (!words) return null
  const nx = p.cols ?? XY_FIELD.default
  const ny = p.rows ?? XY_FIELD.default
  const n = nx * ny
  const grouped = useStore((s) => s.xyGrouped)
  const setGrouped = useStore((s) => s.setXyGrouped)
  return (
    <Field pinned label={words.label} hint={`${n} ${n === 1 ? words.one : words.many}`} help={words.help}>
      {/* data-clouds-xy is the clouds' own, from before the others had one. */}
      <div className="flex items-center gap-1.5" data-xy={type} data-clouds-xy={type === 'clouds' ? '' : undefined}>
        <div className="min-w-0 flex-1">
          <Stepper
            arrows={false}
            value={nx}
            min={XY_FIELD.min}
            max={XY_FIELD.max}
            step={1}
            prefix={<AxisIcon axis="x" />}
            ariaLabel={`${words.many[0].toUpperCase()}${words.many.slice(1)} across (X)`}
            onChange={(cols) => onChange({ cols })}
          />
        </div>
        <span aria-hidden="true" className="text-[12px] text-txt-3">×</span>
        <div className="min-w-0 flex-1">
          <Stepper
            arrows={false}
            value={ny}
            min={XY_FIELD.min}
            max={XY_FIELD.max}
            step={1}
            prefix={<AxisIcon axis="y" />}
            ariaLabel={`${words.many[0].toUpperCase()}${words.many.slice(1)} down (Y)`}
            onChange={(rows) => onChange({ rows })}
          />
        </div>
      </div>
      {/* Grouped or not, the store's xyGrouped: "the option to keep them
          grouped or in ungrouped manner". */}
      <div className="mt-2" data-xy-group>
        <SubLabel>Place them</SubLabel>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            [true, 'Grouped', `As one group: the ${words.many} move, turn and delete together. Ungroup frees them later.`],
            [false, 'Ungrouped', `Each on its own: every one of the ${words.many} moves, turns and deletes by itself.`],
          ].map(([v, label, title]) => (
            <Button
              key={label}
              active={grouped === v}
              aria-pressed={grouped === v}
              data-xy-group-option={v ? 'grouped' : 'ungrouped'}
              onClick={() => setGrouped(v)}
              className="h-7 px-0"
              title={title}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {/* Fill the rest of the ceiling, or the whole of it — see FillButtons. */}
      <FillButtons type={type} />
    </Field>
  )
}
