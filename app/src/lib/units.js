// Lengths on screen are in MILLIMETRES — asked for as "we will go with mm units
// everywhere".
//
// The document, the store and the scene stay in metres. A saved layout, a share
// link and every three.js position depend on that, and changing it would break
// every one of them for no gain. So the conversion happens at the screen and
// only there, through these two.
//
// Areas stay in m². "52.5 m²" is how a ceiling is quoted; 52,500,000 mm² is not
// a number anybody reads.

/** A length in metres as whole millimetres. */
export const toMm = (m) => Math.round(m * 1000)

/** Millimetres typed on screen, back to the metres the store holds. */
export const fromMm = (mm) => mm / 1000

/** For a total big enough to need grouping: 24000 → "24,000". */
export const groupedMm = (m) => toMm(m).toLocaleString('en-US')
