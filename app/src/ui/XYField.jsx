// NOT SHOWN NOW: "remove x y thing from fly, pebble and clouds too", after
// "remove x y thing from baffle altogether". No product offers the count
// (lib/xy.js, XY_OFFERED) and nothing renders this field; it is kept, as the
// hidden panels are, one list away from coming back — and its XY_WORDS still
// name what the Fill buttons lay.
//
// The X × Y count on a product's form: how many one click places, X across and
// Y down — see lib/xy.js. The clouds, Fly and Pebble had it. First
// typed, in two boxes, as the tiles' was; then a table picker, as theirs is:
// "instead of X Y thing, can we have something like a table selector? like in
// word?" — and now that picker in a modal, Presets only, with a picture of
// the block — see TablePicker.
//
// On the BRUSH only. A placed set is one set (the X × Y lands as separate
// sets, ungrouped), so a set's editor and a group's have no count to show.
// There was a Grouped | Ungrouped choice under the count; gone: "whenever we
// are placing models as a group, they should be grouped on placing (they can
// be ungrouped later on)" — and then "when placing models, make them
// ungrouped by default", so they land ungrouped and Group makes them one.
//
// OPEN TO START WITH — pinned: "the x y thing is collapsed by default
// in all the products, we don't want that". Then "make the X Y section
// collapsible too", and "the x y also has to collapse automatically like
// other inputs": open beside the first question as a form starts, it shuts
// as soon as anything else opens, and is one section among the rest after
// that (`startOpen` in Steps).

import { Field, InfoToggle } from './bits.jsx'
import { XY_FIELD, xyInfo, pickerSpan } from '../lib/xy.js'
import FillButtons from './FillButtons.jsx'
import TablePicker from './TablePicker.jsx'

/** What each product's count is of, and what the field says about it. */
export const XY_WORDS = {
  clouds: {
    label: 'Clouds X × Y', one: 'cloud', many: 'clouds',
    help: 'How many clouds one click places — X across, Y down — edge to edge, with no gap between them. Each lands as a set of its own, to edit or move alone; select several and Group makes them one.',
  },
  fly: {
    label: 'Fly X × Y', one: 'Fly', many: 'Flys',
    help: 'How many Flys one click places — X across, Y down — edge to edge, with no gap between them. Each lands as a set of its own, to edit or move alone; select several and Group makes them one.',
  },
  pebble: {
    label: 'Pebble X × Y', one: 'Pebble', many: 'Pebbles',
    help: 'How many Pebbles one click places — X across, Y down — edge to edge, with no gap between them. Each lands as a set of its own, to edit or move alone; select several and Group makes them one.',
  },
}

export default function XYField({ type, params: p, onChange }) {
  const words = XY_WORDS[type]
  if (!words) return null
  const nx = p.cols ?? XY_FIELD.default
  const ny = p.rows ?? XY_FIELD.default
  const n = nx * ny
  return (
    <Field pinned label={words.label} hint={`${n} ${n === 1 ? words.one : words.many}`} help={words.help}>
      {/* data-clouds-xy is the clouds' own, from before the others had one. */}
      <InfoToggle top label={`About ${words.label}`} lines={xyInfo(type)}>
        <div data-xy={type} data-clouds-xy={type === 'clouds' ? '' : undefined}>
          {/* No quantity here, so the grid is the limit each way, and every
              count in it can be placed: all green. */}
          <TablePicker
            cols={nx} rows={ny} span={pickerSpan(null, XY_FIELD.max)}
            one={words.one} many={words.many} label={words.label}
            onPick={onChange}
          />
        </div>
      </InfoToggle>
      {/* Fill the rest of the ceiling, or the whole of it — see FillButtons. */}
      <FillButtons type={type} />
    </Field>
  )
}
