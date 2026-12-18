// The editor stack for one baffle set: its finish, then its dimensions and
// run — the whole set, always.
//
// Shared by the editor and the focus editor (Isolate). The two having "the
// same options" is a requirement, not a coincidence, and the only way to keep
// it true is for there to be one of these.
//
// NO SINGLE FIN: "remove single fin edit functionality altogether in
// baffles". There was a fin picker here (All, 1, 2, 3 …) and, with a fin
// picked, that fin's own suspension height in place of the set's fields
// (FinEditor). Both are gone, with picking a fin by clicking it on the ceiling
// or in Isolate, and Isolate's Single fin view. A set is edited as one run.

import { useStore } from '../lib/store.js'
import BaffleFields, { SetFinish } from './BaffleFields.jsx'
import { Panel, Note } from './bits.jsx'

export default function SetEditor({ item, focus = false }) {
  const update = useStore((s) => s.update)
  const patch = (params) => update(item.id, { params })

  return (
    <>
      <Panel title={`Whole set — all ${item.params.count} fins`} tour="edit-finish">
        <div className="space-y-3.5">
          <Note>Every fin takes this finish.</Note>
          <SetFinish params={item.params} onChange={patch} />
        </div>
      </Panel>

      <Panel title="Dimensions & layout" tour="edit-dimensions">
        <BaffleFields
          params={item.params}
          onChange={patch}
          finish={false}
          inFocus={focus}
        />
      </Panel>
    </>
  )
}
