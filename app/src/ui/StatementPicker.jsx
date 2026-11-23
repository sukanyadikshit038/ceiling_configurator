// Statement Solution's textures, collection by collection — the swatches a
// Pebble in that series is picked from, for the whole Pebble or one pebble.
//
// NOT USED, FOR NOW. Statement Solution became the presets for the Pebble and
// the Fly — "put them all under statement solutions … the finishes we already
// have in statement solutions — we dont want that for now" — so nothing offers
// a hand-picked texture any more (PEBBLE_OWN_FAMILIES, FLY_OWN_FAMILIES). Kept
// rather than deleted: it is not in git, and "for now" says it may come back.
// To bring it back, put 'statement-solution' in those two lists and render
// this where the panels (PebbleFields, FlyFields) and the editors' plans
// (PebblePicker, FlyPicker) used to, in the series' colour field.
//
// Swatches, not a list: they are judged by eye, as every colour and fabric is
// ("don't make colors and fabric swatches dropdown"). Each chip is the
// texture's own picture — a print whole, a fabric as a 300 mm patch of it — on
// its average colour while the picture loads. Under each collection's name, its
// print's cuts first and then its plains, the order the collection reads in.

import { SWATCHES, SWATCH, Note } from './bits.jsx'
import { COLOUR_FAMILIES } from '../lib/catalog.js'
import { STATEMENT_COLLECTIONS } from '../lib/pebbleStatement.js'

/**
 * `value` is lit; `onPick(code)` on a click. `own` names the Pebble's own
 * texture, said in a chip's tooltip when one pebble is being picked for.
 */
export default function StatementPicker({ value, onPick, own = null, dataAttr = 'data-pebble-colours' }) {
  const swatches = COLOUR_FAMILIES['statement-solution']?.swatches ?? []
  const byCode = new Map(swatches.map((s) => [s.code, s]))
  if (!swatches.length) {
    return <Note tone="warn">Statement Solution textures have not loaded — run python scripts/build-pebble-statement.py.</Note>
  }
  return (
    <div className="space-y-2.5" {...{ [dataAttr]: '' }}>
      {STATEMENT_COLLECTIONS.map((c) => (
        <div key={c.id} data-statement-collection={c.id}>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-txt-3">{c.name}</div>
          <div className={SWATCHES}>
            {c.textures.map((code) => {
              const sw = byCode.get(code)
              if (!sw) return null
              const what = `${sw.label} — ${sw.kind === 'print' ? 'print' : 'fabric'}`
              return (
                <button
                  key={code}
                  type="button"
                  title={code === own ? `${what} — the Pebble's` : what}
                  data-colour={code}
                  data-kind={sw.kind}
                  onClick={() => onPick(code)}
                  style={{
                    backgroundColor: sw.hex,
                    backgroundImage: sw.thumb ? `url(${sw.thumb})` : undefined,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                  className={`${SWATCH} ${value === code ? 'ring-2 ring-accent' : 'ring-1 ring-line'}`}
                />
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
