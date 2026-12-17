// A PIECE'S FACE AS IT HANGS — the normal of one pebble's or wing's face in
// its model, measured when the model loads (pebbleOutlines, wingOutlines), for
// holding a turn's slope from the ceiling (lib/pieceTurns: slopeOf,
// heldAngle). A Fly's wing leans 6.4° in its model, so a tilt that way slopes
// it 6.4° more than the angle says. Null until the model has loaded.

import { flyModel, flyModelFor } from './fly.js'
import { pebbleModel } from './pebble.js'

export function pieceBase(item, index) {
  const model = item?.type === 'fly'
    ? flyModel(flyModelFor(item.params)?.id)
    : item?.type === 'pebble' ? pebbleModel(item.params?.model) : null
  return model?.outlines?.[index]?.normal ?? null
}
