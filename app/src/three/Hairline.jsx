// A cable's hairline, for a cable drawn in JSX: a one-pixel line down its axis,
// so a cable thinner than a pixel never breaks up into pieces. See lib/hairline.js.
//
// Put it inside the cable's <mesh>, which stands on end centred on its origin:
// the line runs `length` along y through that centre. One shared geometry,
// stretched, and one shared material per colour — nothing here to free.

import { hairlineMaterial, UNIT_AXIS } from '../lib/hairline.js'

export default function Hairline({ length, colour }) {
  if (!(length > 0)) return null
  return (
    <lineSegments
      geometry={UNIT_AXIS}
      material={hairlineMaterial(colour)}
      scale={[1, length, 1]}
      raycast={() => null}
      userData={{ hairline: true }}
      dispose={null}
    />
  )
}
