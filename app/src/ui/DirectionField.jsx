// The Direction of a Fly or a Pebble, two buttons as the baffles' is:
// "pebble and fly also needs to have direction buttons". Which way the long
// side runs, and what a quarter turn does — see lib/direction.js.
//
// On the brush it turns what is about to be placed (the ghost turns with it);
// in a placed one's editor it turns that set, as Rotate does, through the
// store's update, which keeps `item.rot` and `params.rot` together and refuses
// a turn that will not fit.

import { Field, Choice } from './bits.jsx'
import { DIRECTIONS, directionOf, directionLabel, turnFor } from '../lib/direction.js'

const NAME = { fly: 'Fly', pebble: 'Pebble' }

export default function DirectionField({ type, params: p, onChange, locked = null }) {
  const lies = directionOf(type, p.rot)
  const name = NAME[type] ?? 'set'
  return (
    <Field
      label="Direction"
      hint={directionLabel(lies)}
      summary={directionLabel(lies)}
      help={`Which way the ${name}'s long side runs on the ceiling: Vertical, up and down the plan; Horizontal, across it.`}
      locked={locked}
    >
      <div data-direction={type}>
        <Choice
          cols={2}
          value={lies}
          options={DIRECTIONS}
          onChange={(d) => { if (d !== lies) onChange({ rot: turnFor(type, p.rot, d) }) }}
        />
      </div>
    </Field>
  )
}
