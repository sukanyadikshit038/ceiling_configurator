// Pebble PRESETS: finished designs, a Statement Solution texture on each of
// the eight pebbles, chosen as a whole and never edited once placed.
//
// Asked for: "we have to make presets which will not be editable, users can
// still move or remove them", each given as a picture of the Pebble with the
// texture marked on every pebble. Decided with the user:
//   - picked in the Pebble panel, as a fourth series beside Solid PET,
//     Designer Textiles and Statement Solution, then placed as any Pebble is;
//   - LOCKED: the finish — every pebble's texture — cannot be changed, by the
//     editor, a group's edit or the paint tool. Moving, turning, the hanging
//     height, copying and removing all still work: they change where it is,
//     not what it is;
//   - the parts list names it ("Pebble · Sage & Slate") and counts the
//     textures under it, so it can still be ordered.
//
// A PRESET PEBBLE IS A STATEMENT SOLUTION PEBBLE with each pebble's texture
// set (pebbleOverrides) and a `preset` naming the design — so drawing it,
// keeping its textures loaded, the parts list and saving all work as they do
// for any Pebble. The lock is reconcilePebble's: a Pebble naming a preset is
// given the preset's textures every time it is reconciled, which every change
// to a Pebble is. See "presets" in lib/pebble.js.
//
// `pebbles` is indexed by the model's own pebble number (pebbleIndex, 0–7, the
// numbers the editor's plan shows), read off the user's picture by matching
// the shapes: their picture is the plan SEEN FROM ABOVE, turned a quarter
// anticlockwise — every outline and its tilt lines up that way and no other.
// The codes are the built Statement manifest's (lib/pebbleStatement.js).

/**
 * The models a preset can be on, as the panel and the parts list name them,
 * and what their parts are called. The Flower is the helper FLY folder's
 * "Direct Surface Mounting" Flower — five felt wings round a centre — asked
 * for as Pebble presets ("in pebble presets on the bottom. add these two
 * presets the model is flower"); it is its presets' alone (`presetOnly`), so
 * a new or an ordinary Pebble is never a Flower. See lib/pebble.js.
 */
export const PRESET_MODELS = Object.freeze({
  pebble: Object.freeze({ name: 'Pebble', part: 'pebble', parts: 'pebbles' }),
  // Each of the Fly designs' models hangs from 2 mm wire, not rods (`hanging`,
  // see PEBBLE_WIRE_M in lib/pebble.js).
  flower: Object.freeze({ name: 'Flower', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // The same folder's "2 Formation": eight wings in four pairs round a centre,
  // 2,226 mm square — "we will add another preset", Olive Stripe.
  '2-formation': Object.freeze({ name: '2 Formation', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And its "3 Formation": twelve wings in four threes, 2,270 mm square.
  '3-formation': Object.freeze({ name: '3 Formation', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And "Direct Mount with Extensions"'s Random: thirty-two wings scattered
  // over a 2.9 m square, hung at heights of their own — Sage Mosaic.
  random: Object.freeze({ name: 'Random', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And the Spiral folder's Large Round: eighteen wings on a 2.9 m spiral
  // rail, each hung lower than the last — Evergreen.
  'large-round': Object.freeze({ name: 'Large Round', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And its smaller sister beside it, Small Round: fourteen wings on a 2 m
  // spiral rail in two halves — Navy Zigzag.
  'small-round': Object.freeze({ name: 'Small Round', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // The chandelier folder's Flow Wave - Full: six wings along a wave-shaped
  // rail, 3 m long — Blue Streak.
  'flow-wave-full': Object.freeze({ name: 'Flow Wave Full', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And Flow Wave - Half beside it: the same six wings, the rail in two
  // pieces of three — Toffee Stripe.
  'flow-wave-half': Object.freeze({ name: 'Flow Wave Half', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // The bended folder's 2 Ring Rounded: fourteen wings on two ring rails, an
  // inner and an outer, by turns — Russet Check.
  '2-ring-rounded': Object.freeze({ name: '2 Ring Rounded', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And 2 Ring - Small Rounded beside it: twelve wings — Rust Blush.
  '2-ring-small-rounded': Object.freeze({ name: '2 Ring Small Rounded', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // And from the helper Pebble folder, Way Flow - Full: eight round pebbles
  // along a wave-shaped channel — Sea Glass. Pebbles, not wings, and THE
  // PEBBLE'S (`product`): "this model should be in pebble", on a screenshot of
  // its card in the Fly's bar. Its card is in the Pebble's bar, and it is a
  // Pebble wherever the product is named. Every other design here is the Fly's.
  'way-flow-full': Object.freeze({ name: 'Way Flow Full', part: 'pebble', parts: 'pebbles', presetOnly: true, hanging: 'wire', product: 'pebble' }),
  // The chandelier folder's 2 Module Chandelier: sixteen wings in four fours —
  // Ash Fade.
  '2-module-chandelier': Object.freeze({ name: '2 Module Chandelier', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
  // The bended folder's Sunflower: seven wings in a star inside a ring of
  // seven — Steel Bloom.
  sunflower: Object.freeze({ name: 'Sunflower', part: 'wing', parts: 'wings', presetOnly: true, hanging: 'wire' }),
})

const modelOf = (preset) => PRESET_MODELS[preset?.model] ?? PRESET_MODELS.pebble

/**
 * The product an item is SHOWN as. The Flower and the 2 and 3 Formations are
 * the helper FLY folder's, and their designs the Fly's — "all these four are
 * of fly" — placed from the Fly's layout presets; they are drawn as Pebble
 * models only because that is where their textures were built. So anywhere
 * the product is named for the user (the selection, the editor, a group, a
 * draft, the drawing's layer) one of them is a Fly.
 */
export const shownType = (item) =>
  item?.type === 'pebble' && designProductOf(item.params?.model) === 'fly' ? 'fly' : item?.type

/**
 * Whose a design model is — the product whose layout presets its designs are
 * cards in, and that it is shown as: 'fly' unless the model says otherwise
 * (Way Flow Full is the Pebble's). null for a model that is not a design's
 * alone (the Pebble itself).
 */
export function designProductOf(modelId) {
  const m = PRESET_MODELS[modelId]
  return m?.presetOnly ? (m.product ?? 'fly') : null
}

/** A preset as the parts list and the item's label name it: "Pebble · Sage & Slate", "Flower · Pale Blue". */
export const presetLabel = (preset) => `${modelOf(preset).name} · ${preset.name}`

/**
 * The name a preset goes by among the Pebble's: its own on the Pebble, with
 * its model's in front on any other — "Sage & Slate", "Flower · Pale Blue" —
 * so a Flower's is not taken for a Pebble's.
 */
export const presetName = (preset) => (modelOf(preset) === PRESET_MODELS.pebble ? preset?.name ?? '' : presetLabel(preset))

/** What a preset is made of: "8 pebbles", "5 wings". */
export function presetParts(preset) {
  const m = modelOf(preset)
  const n = preset?.pebbles?.length ?? 0
  return `${n} ${n === 1 ? m.part : m.parts}`
}

/** The finished designs, in the order the panel offers them. */
export const PEBBLE_PRESETS = Object.freeze([
  {
    id: 'sage-slate',
    name: 'Sage & Slate',
    model: 'pebble',
    // The user's numbers: FB-PT-58 1, FB2_Blue_2 2 ("FB-Blue-2", Sage &
    // Slate's blue), FB-GR-08 3, WP-YL-01_A 4, WP-YL-01_B 5.
    pebbles: Object.freeze([
      'FB-PT-58', //   1  their 1
      'WP-YL-01_B', // 2  their 5
      'FB-GR-08', //   3  their 3
      'FB2_Blue_2', // 4  their 2
      'FB-PT-58', //   5  their 1
      'WP-YL-01_A', // 6  their 4
      'FB-GR-08', //   7  their 3
      'FB2_Blue_2', // 8  their 2
    ]),
  },
  {
    id: 'earthbound',
    name: 'Earthbound',
    model: 'pebble',
    // The same picture of the eight as Sage & Slate's, coloured rather than
    // numbered: the plain pebbles are the cream TP-NE-14 and the rust
    // FB5_Rust_5 (sampled off it: #e9ddc6 and #984b27 against the built
    // textures' #e9dbc4 and #984b27), and 2, 6 and 8 the WP-OR-02 leaf print.
    // That print has two cuts and they are one artwork turned about 130°, so
    // the picture cannot say which pebble wears which: the user chose A on 6
    // and B on 2 and 8.
    pebbles: Object.freeze([
      'TP-NE-14', //   1  cream
      'WP-OR-02_B', // 2  leaf
      'FB5_Rust_5', // 3  rust
      'FB5_Rust_5', // 4  rust
      'TP-NE-14', //   5  cream
      'WP-OR-02_A', // 6  leaf
      'FB5_Rust_5', // 7  rust
      'WP-OR-02_B', // 8  leaf
    ]),
  },
  {
    id: 'earth-form',
    name: 'Earth & Form',
    model: 'pebble',
    // The same picture again, coloured. The plains sampled off it against the
    // built textures: cream #e4d9cd (FB-NE-06 #e2dbd0), rust #803119
    // (FB3_Rust_1 #813219), pink #b5796d (TP-PK-01 #b5786c). 2, 5 and 7 are
    // the AB-NC-15 print, one cut each — unlike WP-OR-02's, its cuts are
    // different parts of the artwork, so they can be told apart: only A has
    // the dark green and the black dots (pebble 2), only B the grey dashed
    // band beside the maroon dots (5), and C is 7.
    pebbles: Object.freeze([
      'FB-NE-06', //   1  cream
      'AB-NC-15_A', // 2  print
      'FB3_Rust_1', // 3  rust
      'TP-PK-01', //   4  pink
      'AB-NC-15_B', // 5  print
      'FB-NE-06', //   6  cream
      'AB-NC-15_C', // 7  print
      'FB3_Rust_1', // 8  rust
    ]),
  },
  {
    id: 'woven-check',
    name: 'Woven Check',
    model: 'pebble',
    // The same picture again. The plains sampled off it: taupe #94887a
    // (FB-BR-04 #9a8c81) on 2 and 7, light grey #c9c5be (TP-GY-03 #ccc7c0)
    // on 4 and 5. 1, 3, 6 and 8 are the WP-RD-01 check, whose four cuts are
    // one check turned four ways — told apart only by the grid's angle, and
    // the picture's designer turned it on every pebble. So the cuts are
    // chosen for how the app DRAWS them, as asked of Earthbound ("we want
    // them to look similar like on the ss"): measured on a render and turned
    // into the picture's terms, B lies nearest the picture's 53° on 1, 3
    // and 6 (within 8°), and D nearest its square-on 8 (11° off).
    pebbles: Object.freeze([
      'WP-RD-01_B', // 1  check
      'FB-BR-04', //   2  taupe
      'WP-RD-01_B', // 3  check
      'TP-GY-03', //   4  grey
      'TP-GY-03', //   5  grey
      'WP-RD-01_B', // 6  check
      'FB-BR-04', //   7  taupe
      'WP-RD-01_D', // 8  check, square-on
    ]),
  },
  {
    id: 'soft-slate',
    name: 'Soft Slate',
    model: 'pebble',
    // The same picture again. The plains sampled off it: brown #736960 —
    // TP-GY-01's own #736960 — on 2, 4 and 8, and cream #dbd8cf (FB3_Grey_2
    // #cfccc3, the collection's only light fabric) on 3 and 6. 1, 5 and 7 are
    // the AB-NC-12 print, dark along one side: its three cuts are one image
    // with the dark band a little wider or narrower (32, 30, 26 % across;
    // 0.88–0.92 alike), so every cut fits every pebble of the picture as
    // well (0.99). One each, in pebble order, as Earth & Form's turned out.
    // Drawn, the band lies at the top of each pebble in the picture's terms,
    // as the picture has it.
    pebbles: Object.freeze([
      'AB-NC-12_A', // 1  print
      'TP-GY-01', //   2  brown
      'FB3_Grey_2', // 3  cream
      'TP-GY-01', //   4  brown
      'AB-NC-12_B', // 5  print
      'FB3_Grey_2', // 6  cream
      'AB-NC-12_C', // 7  print
      'TP-GY-01', //   8  brown
    ]),
  },
  {
    id: 'garnet-check',
    name: 'Garnet Check',
    model: 'pebble',
    // (Its folder is spelt "Granet Check"; the collection is Garnet.) The
    // same picture again. The plains sampled off it: cream #e7d9c1 (TP-NE-14
    // #e9dbc4) on 2 and 6, rust #803119 (FB3_Rust_1 #813219) on 4 and 8,
    // pink #b27468 (TP-PK-01 #b5786c) on 5. 1, 3 and 7 are the WP-RD-02
    // check, whose three cuts are one checkerboard turned three ways — so,
    // as for Woven Check, the cuts are chosen for how the app draws them:
    // turned into the picture's terms (a mirror, measured on Woven Check's
    // render), B is the nearest to the strongly tilted check on 1 and 3
    // (15–19° off; no cut is turned further), and A to the square-on 7
    // (5° off).
    pebbles: Object.freeze([
      'WP-RD-02_B', // 1  check, tilted
      'TP-NE-14', //   2  cream
      'WP-RD-02_B', // 3  check, tilted
      'FB3_Rust_1', // 4  rust
      'TP-PK-01', //   5  pink
      'TP-NE-14', //   6  cream
      'WP-RD-02_A', // 7  check, square-on
      'FB3_Rust_1', // 8  rust
    ]),
  },
  {
    id: 'deep-current',
    name: 'Deep Current',
    model: 'pebble',
    // The same picture again. The plains sampled off it: light grey #cfd0d2
    // (FB-GY-07 #c9c9c9) on 1, 6 and 8, navy #344a62 (FB2_Blue_2 #364a61) on
    // 2, 4 and 5. 3 and 7 are the FB-PT-43 zigzag, whose two cuts are one
    // zigzag at two slants (A's runs at 24° in its image, B's at 9°). Drawn
    // and turned into the picture's terms (Woven Check's render), B runs up
    // the pebble as the picture's do (8° off on 3, 22° on 7); A would lean
    // the other way from 7's (37° off). So B on both.
    pebbles: Object.freeze([
      'FB-GY-07', //   1  grey
      'FB2_Blue_2', // 2  navy
      'FB-PT-43_B', // 3  zigzag
      'FB2_Blue_2', // 4  navy
      'FB2_Blue_2', // 5  navy
      'FB-GY-07', //   6  grey
      'FB-PT-43_B', // 7  zigzag
      'FB-GY-07', //   8  grey
    ]),
  },
  {
    id: 'woodland',
    name: 'Woodland',
    model: 'pebble',
    // (Not the layout carousel's "Woodland row", which stays as it is.) The
    // same picture again. The plains sampled off it: dark teal #314c4e
    // (AB-BL-01 #30494b) on 1, 5 and 7, sage #9caf81 (FB-GR-16 #a5b787) on 3
    // and 6. 2, 4 and 8 are the SR-NC-03 stripe print, whose three cuts are
    // different parts of the artwork (A and C not alike at all), so they
    // were matched by content, as Earth & Form's: B on 2 (0.94 against C's
    // 0.90 and A's 0.75), C on 4 (0.97, near exact) and C, mirrored, on 8
    // (0.94 against B's 0.85). A fits none of them.
    pebbles: Object.freeze([
      'AB-BL-01', //   1  teal
      'SR-NC-03_B', // 2  stripes
      'FB-GR-16', //   3  sage
      'SR-NC-03_C', // 4  stripes
      'AB-BL-01', //   5  teal
      'FB-GR-16', //   6  sage
      'AB-BL-01', //   7  teal
      'SR-NC-03_C', // 8  stripes
    ]),
  },
  {
    id: 'aged-ink',
    name: 'Aged Ink',
    model: 'pebble',
    // The same picture again. The plains sampled off it: brown #74685e
    // (TP-GY-01 #736960) on 1, 6 and 8, mustard #a2814c (FB-BR-06 #a2875b)
    // on 3 and 7. 2, 4 and 5 are the SR-NC-06 ink-band print. Its bands
    // repeat, so content tells its cuts apart only narrowly (0.69–0.83, no
    // near-exact fit as Woodland's had), and the app draws all three within
    // 18° of one another; the best on each pebble is still one cut each:
    // B on 2 (0.82, tied with C; also the nearest by angle), A on 4 (0.83)
    // and C on 5 (0.71).
    pebbles: Object.freeze([
      'TP-GY-01', //   1  brown
      'SR-NC-06_B', // 2  ink bands
      'FB-BR-06', //   3  mustard
      'SR-NC-06_A', // 4  ink bands
      'SR-NC-06_C', // 5  ink bands
      'TP-GY-01', //   6  brown
      'FB-BR-06', //   7  mustard
      'TP-GY-01', //   8  brown
    ]),
  },
  {
    id: 'botanical-rhythm',
    name: 'Botanical Rhythm',
    model: 'pebble',
    // (Its folder is spelt "Botanical Rythmn".) The same picture again. The
    // plains sampled off it: olive #86884f (FB1_Green_7 #939355) on 2 and 4,
    // grey-green #7b7b5f (FB-GR-08 #837f66) on 3, 6 and 8. 1, 5 and 7 are the
    // AB-GR-03 ring print: matched by content, sharp and blurred, C is the
    // best on all three (sharp 0.31, 0.45, 0.23 against at most 0.24;
    // blurred 0.63 and 0.67 against at most 0.55 on 1 and 5, a tie on 7).
    pebbles: Object.freeze([
      'AB-GR-03_C', // 1  rings
      'FB1_Green_7', // 2 olive
      'FB-GR-08', //   3  grey-green
      'FB1_Green_7', // 4 olive
      'AB-GR-03_C', // 5  rings
      'FB-GR-08', //   6  grey-green
      'AB-GR-03_C', // 7  rings
      'FB-GR-08', //   8  grey-green
    ]),
  },
  {
    id: 'circular-rhythm',
    name: 'Circular Rhythm',
    model: 'pebble',
    // (Its folder is spelt "Circular Rythmn".) The same picture again. The
    // plains sampled off it: navy #344a62 — FB3_Blue_2's own — on 2 and 6,
    // grey #bababa (FB1_Grey_7 #adb2b6, the collection's only grey) on 4
    // and 5. The ring print comes in two colourways, two cuts each: blue
    // AB-BL-03 on 1 and 8, grey AB-GY-03 on 3 and 7. Rings look alike at
    // any angle and the picture is small, so content cannot tell the cuts
    // apart (every pebble's two within 0.04); one each, in pebble order, as
    // Soft Slate's.
    pebbles: Object.freeze([
      'AB-BL-03_A', // 1  blue rings
      'FB3_Blue_2', // 2  navy
      'AB-GY-03_A', // 3  grey rings
      'FB1_Grey_7', // 4  grey
      'FB1_Grey_7', // 5  grey
      'FB3_Blue_2', // 6  navy
      'AB-GY-03_B', // 7  grey rings
      'AB-BL-03_B', // 8  blue rings
    ]),
  },
  {
    id: 'sandstone-ripple',
    name: 'Sandstone Ripple',
    model: 'pebble',
    // The same picture again. The plains sampled off it: light cream #ebe4cf
    // (FB-NE-18 #eee7d2) on 2, 4 and 7, mottled cream #ead8be (TP-NE-14
    // #e9dbc4) on 3, 6 and 8. 1 and 5 are the AB-NC-11 ripple, whose two
    // cuts are one ring layout shifted 6 % (0.98 alike blurred; only the
    // dots differ), so the picture cannot tell them apart: one each, in
    // pebble order. Drawn, the rings' centre — at the foot of the print —
    // falls on each pebble's right in the picture's terms, as it has it.
    pebbles: Object.freeze([
      'AB-NC-11_A', // 1  ripple
      'FB-NE-18', //   2  light cream
      'TP-NE-14', //   3  mottled cream
      'FB-NE-18', //   4  light cream
      'AB-NC-11_B', // 5  ripple
      'TP-NE-14', //   6  mottled cream
      'FB-NE-18', //   7  light cream
      'TP-NE-14', //   8  mottled cream
    ]),
  },
  {
    id: 'dusk-grain',
    name: 'Dusk Grain',
    model: 'pebble',
    // The same picture again. Grey-blue #85919c (FB-BL-17 #8a919e) on 2, 4
    // and 7. The dark pebbles, 3, 6 and 8, are a bluer #2d5474 in the picture
    // than the collection's only dark plain, FB-PT-75 (#343f47, a slate); the
    // nearest blues are other collections' (Circular Rhythm's FB3_Blue_2,
    // Deep Current's FB2_Blue_2), and a preset keeps to its own folder, so
    // FB-PT-75 — said so to the user. 1 and 5 are the SR-NC-04 streak print:
    // matched by content, B on both, near exact (0.77 against A's 0.74 on 1,
    // mirrored there; 0.79 against 0.72 on 5) — A is far darker than either.
    pebbles: Object.freeze([
      'SR-NC-04_B', // 1  streaks
      'FB-BL-17', //   2  grey-blue
      'FB-PT-75', //   3  dark
      'FB-BL-17', //   4  grey-blue
      'SR-NC-04_B', // 5  streaks
      'FB-PT-75', //   6  dark
      'FB-BL-17', //   7  grey-blue
      'FB-PT-75', //   8  dark
    ]),
  },
  // THE FLOWER, last, as asked ("on the bottom"): the same five wings, each
  // design one fabric on all five, as the picture labels them — TP-BL-03 on
  // the pale one, TP-BL-01 on the deeper one, in the picture's order. Both
  // came in assets/fixed_presets/textures_for_models and are filed as the "Flower"
  // collection (scripts/build-pebble-statement.py); measured, #c1cfe1 and
  // #789ac1. One fabric on every wing, so which wing is which does not
  // matter; the picture is the Flower from above, as the Pebble's are.
  {
    id: 'flower-pale-blue',
    name: 'Pale Blue',
    model: 'flower',
    pebbles: Object.freeze(['TP-BL-03', 'TP-BL-03', 'TP-BL-03', 'TP-BL-03', 'TP-BL-03']),
  },
  {
    id: 'flower-mid-blue',
    name: 'Mid Blue',
    model: 'flower',
    pebbles: Object.freeze(['TP-BL-01', 'TP-BL-01', 'TP-BL-01', 'TP-BL-01', 'TP-BL-01']),
  },
  // THE 2 FORMATION, after the Flower: "we will add another preset", its
  // picture labelled SR-NC-03 on the four outer wings and FB1_Green_6 on the
  // four inner, "the textures are in the same folder" — converted to WebP
  // first, as asked, and filed as the Olive Stripe collection. Then "use jpg
  // gb1 green 6 for the model we just put, i have deleted the webp for it":
  // FB1_Green_6 is built from its JPEG (its WebP was larger than it); the
  // print from its WebP. The print is cut B, the only one given (the very file
  // Woodland's is). Named for the two, as the picture gives no name;
  // FB1_Green_6 measures #a4a272.
  //
  // By the model's own numbers: 0, 3, 4 and 7 are the outer wings, 800 mm
  // from the middle, and 1, 2, 5 and 6 the inner, 468 mm.
  //
  // TURNED, as the picture has the print on each wing (`turns`, degrees, see
  // pebblePrintFit). Measured off it, the stripes run at 58° on the top and
  // bottom wings, the green edge to their upper left, and at -32° on the left
  // and right, the green to their upper right — a quarter turn apart, the
  // pairs opposite each other alike. The picture is the plan from above, as
  // the Pebble's and the Flower's are. Worked out from those: 122° on the top
  // and bottom wings, 212° on the left and right, the print's top edge at
  // v = 1 — and checked against the picture on a render from below, turned
  // over to its view: the stripes, the green wash and the dashed line where it
  // has them on all four. (Judged at the print's middle, 0.5, the green looked
  // to be on the far side — its bottom edge is greenish too — and the turn was
  // half a turn out until the row below showed which end is which.)
  //
  // AND MORE OF ITS TOP: each wing shows the green wash and the first two dark
  // bands, not the print's middle. Fitted to the picture across the stripes,
  // at the size the app lays a turned print (714 mm, pebblePrintReach), the
  // wings' middles sit on rows 0.28, 0.38, 0.26 and 0.34 of it from the top.
  // `printRow` 0.33, within those: at 0.3 a corner of the top and right wings
  // ran 18 mm off the print's top edge, where a print is clamped and smears;
  // at 0.33 every wing is on it (0.995 at the most).
  {
    id: 'olive-stripe',
    name: 'Olive Stripe',
    model: '2-formation',
    pebbles: Object.freeze([
      'SR-NC-03_B', //  0  outer, left
      'FB1_Green_6', // 1  inner
      'FB1_Green_6', // 2  inner
      'SR-NC-03_B', //  3  outer, bottom
      'SR-NC-03_B', //  4  outer, top
      'FB1_Green_6', // 5  inner
      'FB1_Green_6', // 6  inner
      'SR-NC-03_B', //  7  outer, right
    ]),
    turns: Object.freeze({ 0: 212, 3: 122, 4: 122, 7: 212 }),
    printRow: 0.33,
  },
  // THE 3 FORMATION, after Olive Stripe: "use the jpg files only, and put
  // textures as shown (or try to mimic)" — a picture of its twelve wings
  // labelled TP_GR-03 and WP-NC-03 - B, both from the helper folder as they
  // came, filed as the Sea Mist collection. Named for them; the picture gives
  // no name. Matched to the picture by place (within 23–57 mm, at its scale):
  // the outermost wing of each three, 0, 2, 9 and 11, is the pale TP-GR-03
  // (#d1dcd6); the other eight the panel.
  //
  // WP-NC-03 Panel B is not a cloth but a picture on a 1200 x 2800 mm panel:
  // sky, a green sea wash darkest a quarter of the way down, then a whale,
  // fish and coral. The picture's wings show the wash alone, each darkening
  // one way across it. So each is cut from the wash (`sheetAt`, see
  // pebbleSheetFit): its middle 34 % down and 32 % across the panel. Turned
  // as below, the eight reach from 21.5 % to 46.4 % down and 7 % to 55 %
  // across — below the sky's edge (21 %), above the whale's fins (47 %), left
  // of the fish (63 % across). And turned (`turns`) so it darkens the way the
  // picture's does,
  // measured off it by fitting each wing's shading: towards -20, -127, 8, 71,
  // -128, -152, 92 and -176° on 1, 3, 4, 5, 6, 7, 8 and 10 (the picture's
  // angles, y up). Where they are cut the panel darkens 11° left of straight
  // up the file (101°, fitted over a 300 mm disc), so a wing turned θ darkens
  // towards θ + 11° in the Pebble's plan, -(θ + 11°) in the picture's (seen
  // from above): θ is minus the picture's angle, less 11°. Measured back off
  // a render from below, turned over to the picture's view, each darkens
  // within a few degrees of the picture's (the light adds a little).
  {
    id: 'sea-mist',
    name: 'Sea Mist',
    model: '3-formation',
    pebbles: Object.freeze([
      'TP-GR-03', //        0  pale, outermost
      'WP-NC-03-PanelB', // 1
      'TP-GR-03', //        2  pale, outermost
      'WP-NC-03-PanelB', // 3
      'WP-NC-03-PanelB', // 4
      'WP-NC-03-PanelB', // 5
      'WP-NC-03-PanelB', // 6
      'WP-NC-03-PanelB', // 7
      'WP-NC-03-PanelB', // 8
      'TP-GR-03', //        9  pale, outermost
      'WP-NC-03-PanelB', // 10
      'TP-GR-03', //        11 pale, outermost
    ]),
    turns: Object.freeze({ 1: 9, 3: 116, 4: 341, 5: 278, 6: 117, 7: 141, 8: 257, 10: 165 }),
    sheetAt: Object.freeze({ row: 0.34, col: 0.32 }),
  },
  // RANDOM, after Sea Mist: "the model for this is random 1" — the FLY
  // folder's Direct Mount with Extensions Random (there is a Pebble one too,
  // of round pebbles; the picture's thirty-two angular pieces are the Fly's,
  // outline for outline). Four plain fabrics, labelled on the picture:
  // FB-PT-58 (the beige weave), FB-GR-08 (olive), TP_GR-03 (sage) and
  // FB1_Grey_1 (grey, #dadada; new, from the helper folder — the other three
  // the very files already built). Filed as the Sage Mosaic collection and
  // named for it; the picture gives no name.
  //
  // WHICH WING WEARS WHICH, read off the picture by place: each wing's middle,
  // set on the picture by the plan's own extent (the picture shows the plan
  // with its z running up it: so every middle falls on felt, where read the
  // other way five fall in the gaps), and the picture's colour there taken
  // as one of the
  // four — olive dark, sage green, the weave mid-grey, the grey pale and
  // neutral. 9 sage, 8 weave, 8 grey, 7 olive; checked by drawing every
  // outline over the picture.
  {
    id: 'sage-mosaic',
    name: 'Sage Mosaic',
    model: 'random',
    pebbles: Object.freeze([
      'FB-PT-58',    //  0  beige weave
      'FB-GR-08',    //  1  olive
      'FB-PT-58',    //  2  beige weave
      'TP-GR-03',    //  3  sage
      'FB1_Grey_1',  //  4  grey
      'FB-PT-58',    //  5  beige weave
      'FB1_Grey_1',  //  6  grey
      'FB-GR-08',    //  7  olive
      'TP-GR-03',    //  8  sage
      'TP-GR-03',    //  9  sage
      'FB-GR-08',    // 10  olive
      'FB1_Grey_1',  // 11  grey
      'TP-GR-03',    // 12  sage
      'FB-GR-08',    // 13  olive
      'TP-GR-03',    // 14  sage
      'FB1_Grey_1',  // 15  grey
      'FB-PT-58',    // 16  beige weave
      'TP-GR-03',    // 17  sage
      'TP-GR-03',    // 18  sage
      'FB1_Grey_1',  // 19  grey
      'FB-GR-08',    // 20  olive
      'FB-PT-58',    // 21  beige weave
      'FB1_Grey_1',  // 22  grey
      'TP-GR-03',    // 23  sage
      'FB-PT-58',    // 24  beige weave
      'FB-GR-08',    // 25  olive
      'TP-GR-03',    // 26  sage
      'FB-PT-58',    // 27  beige weave
      'FB-GR-08',    // 28  olive
      'FB1_Grey_1',  // 29  grey
      'FB-PT-58',    // 30  beige weave
      'FB1_Grey_1',  // 31  grey
    ]),
  },
  // LARGE ROUND, after Sage Mosaic: "now this … the name of this model is
  // large round" — the FLY folder's Spiral/Large Round.FBX (beside it, Small
  // Round). Two fabrics, labelled on the picture: FB3_Green_4 (#426e5f, new,
  // from the helper folder) and TP_GR-03 (sage, the very file already built).
  // Filed as the Evergreen collection and named for it.
  //
  // WHICH WING WEARS WHICH. The picture alternates them one by one round the
  // ring, nine of each (the list below is in the model's order, not the
  // ring's: taken round by angle it reads sage, green, sage, green …). The
  // ring's plan is nearly even all round, so by the wings' places alone a fit
  // one way and its mirror tie (mean miss 2.9 and 3.0 % of the radius) and
  // give the opposite colours — one wing along. The wings' SHAPES decide it:
  // drawn over the picture, the outlines of the mirrored fit cover its pieces
  // 67.6 %, the other 57.8 % — and mirrored is how every picture so far has
  // related to its model (the plan from above). Every mirrored fit (turned
  // 213.5, 333.5 or 133.5°) gives these same colours.
  {
    id: 'evergreen',
    name: 'Evergreen',
    model: 'large-round',
    pebbles: Object.freeze([
      'TP-GR-03',     //  0  sage
      'FB3_Green_4',  //  1  green
      'FB3_Green_4',  //  2  green
      'TP-GR-03',     //  3  sage
      'TP-GR-03',     //  4  sage
      'FB3_Green_4',  //  5  green
      'FB3_Green_4',  //  6  green
      'TP-GR-03',     //  7  sage
      'TP-GR-03',     //  8  sage
      'FB3_Green_4',  //  9  green
      'FB3_Green_4',  // 10  green
      'TP-GR-03',     // 11  sage
      'TP-GR-03',     // 12  sage
      'FB3_Green_4',  // 13  green
      'FB3_Green_4',  // 14  green
      'TP-GR-03',     // 15  sage
      'TP-GR-03',     // 16  sage
      'FB3_Green_4',  // 17  green
    ]),
  },
  // SMALL ROUND, after Evergreen: "do this now" — a picture of its fourteen
  // wings, labelled "Designer Textile Blue 02 FB2" (FB2_Blue_2, the navy) and
  // FB-PT-43 (the zigzag), both in the helper folder as cut B and the navy
  // sheet: the very files Deep Current is built from, filed again as the
  // Navy Zigzag collection and named for it.
  //
  // SEEN FROM ABOVE. Unlike the Fly pictures before it, this one is the plan
  // from above: a wing drawn in the app, seen from below and then mirrored,
  // lies on the picture's pieces 98 % (each within 2 %); unmirrored, 86 %.
  // (The ring as a whole could not tell: its fourteen wings are one wing
  // turned round it, within 5 mm, and the picture's one piece copied round.)
  //
  // WHICH WING WEARS WHICH. Both alternate one by one, so the two ways of
  // matching differ by one wing along and look the same; the fit from above
  // puts the zigzag on 0, 3, 4, 7, 8, 11 and 12 — round the ring by angle,
  // zigzag, navy, zigzag, navy ….
  //
  // TURNED (`turns`, see pebblePrintFit). The picture's zigzag turns with its
  // piece, a copy of one wing, so each zigzag wing is turned by its own turn
  // in plan from wing 0 plus one turn, 151.8°, so that all seven wear the
  // print alike. Read off the picture against each piece's outline (the
  // stripes of all seven agree within 14°), then set on the render: each
  // wing, mirrored to the picture's view and laid on a piece by its shape,
  // has its stripes within a few degrees of the piece's.
  {
    id: 'navy-zigzag',
    name: 'Navy Zigzag',
    model: 'small-round',
    pebbles: Object.freeze([
      'FB-PT-43_B',  //  0  zigzag, turned 152°
      'FB2_Blue_2',  //  1  navy
      'FB2_Blue_2',  //  2  navy
      'FB-PT-43_B',  //  3  zigzag, turned 101°
      'FB-PT-43_B',  //  4  zigzag, turned 202°
      'FB2_Blue_2',  //  5  navy
      'FB2_Blue_2',  //  6  navy
      'FB-PT-43_B',  //  7  zigzag, turned 49°
      'FB-PT-43_B',  //  8  zigzag, turned 254°
      'FB2_Blue_2',  //  9  navy
      'FB2_Blue_2',  // 10  navy
      'FB-PT-43_B',  // 11  zigzag, turned 357°
      'FB-PT-43_B',  // 12  zigzag, turned 307°
      'FB2_Blue_2',  // 13  navy
    ]),
    turns: Object.freeze({ 0: 152, 3: 101, 4: 202, 7: 49, 8: 254, 11: 357, 12: 307 }),
  },
  // FLOW WAVE FULL, after Navy Zigzag: "model = flow/wave full" — a picture
  // of its six wings, labelled "Designer Textile Blue FB5-2" (FB5_Blue_2, a
  // navy sheet #32516e, new from the helper folder), SR-NC-04 (the streaked
  // print, cut B) and FB-BL-17 (grey-blue): the last two the very files Dusk
  // Grain is built from. Filed as the Blue Streak collection and named for it.
  //
  // The model's wings run 0 to 5 along its rail; the picture reads navy,
  // print, grey, grey, print, navy along its own, the same from either end.
  // TURNED (`turns`, see pebblePrintFit): the print's dark streaks lie along
  // each print wing as the picture has them, the two a half turn apart.
  {
    id: 'blue-streak',
    name: 'Blue Streak',
    model: 'flow-wave-full',
    pebbles: Object.freeze([
      'FB5_Blue_2', // 0  navy, one end
      'SR-NC-04_B', // 1  the streaked print
      'FB-BL-17', //   2  grey-blue
      'FB-BL-17', //   3  grey-blue
      'SR-NC-04_B', // 4  the streaked print
      'FB5_Blue_2', // 5  navy, the other end
    ]),
    turns: Object.freeze({ 1: 65, 4: 245 }),
  },
  // FLOW WAVE HALF, after Blue Streak: "now this", then "model is flow/wave -
  // half" — a picture of its six wings in two groups of three, labelled
  // FB-BR-06 (the tan, Aged Ink's very file) and SR-NC-05 (a 1200 x 2800 mm
  // sheet of brown, grey and white stripes, new from the helper folder).
  // Filed as the Toffee Stripe collection and named for it.
  //
  // The wings run 0 to 5 along the rail, 0-2 on one piece and 3-5 on the
  // other; the picture has the stripe on the middle wing of each three.
  // TURNED (`turns`, see pebbleSheetFit), the stripes crossing each striped
  // wing as the picture's do, the two a half turn apart; cut from the
  // sheet's middle (`sheetAt`) — any spot shows the same stripes.
  {
    id: 'toffee-stripe',
    name: 'Toffee Stripe',
    model: 'flow-wave-half',
    pebbles: Object.freeze([
      'FB-BR-06', //  0  tan, an end
      'SR-NC-05', //  1  the stripe, middle of the first three
      'FB-BR-06', //  2  tan
      'FB-BR-06', //  3  tan
      'SR-NC-05', //  4  the stripe, middle of the other three
      'FB-BR-06', //  5  tan, the other end
    ]),
    turns: Object.freeze({ 1: 343, 4: 163 }),
    sheetAt: Object.freeze({ row: 0.5, col: 0.5 }),
  },
  // 2 RING ROUNDED, after Toffee Stripe: "model is 2 ring rounded fly" — a
  // picture of its fourteen wings in a ring, labelled WP-RD-01 (a red-brown
  // check: the full 1200 x 2800 mm sheet, new from the helper folder, not
  // Woven Check's four square cuts) and TP-GY-03 (a warm grey, Woven Check's
  // very file). Filed as the Russet Check collection and named for it.
  //
  // WHICH WING WEARS WHICH, decided by the rings, not by turning the picture:
  // the model's wings alternate between an inner rail (0.91–0.99 m from the
  // middle: 2, 3, 4, 7, 8, 10, 12) and an outer (1.05–1.14 m), and on the
  // picture every check piece is on the inner ring (radius 170–172 against
  // the grey's 202–204). So the check inside, the grey outside, either way up.
  // A repeating check needs no turn: both are laid as the cloth is.
  {
    id: 'russet-check',
    name: 'Russet Check',
    model: '2-ring-rounded',
    pebbles: Object.freeze([
      'TP-GY-03',  //  0  outer ring, the grey
      'TP-GY-03',  //  1  outer ring, the grey
      'WP-RD-01',  //  2  inner ring, the check
      'WP-RD-01',  //  3  inner ring, the check
      'WP-RD-01',  //  4  inner ring, the check
      'TP-GY-03',  //  5  outer ring, the grey
      'TP-GY-03',  //  6  outer ring, the grey
      'WP-RD-01',  //  7  inner ring, the check
      'WP-RD-01',  //  8  inner ring, the check
      'TP-GY-03',  //  9  outer ring, the grey
      'WP-RD-01',  // 10  inner ring, the check
      'TP-GY-03',  // 11  outer ring, the grey
      'WP-RD-01',  // 12  inner ring, the check
      'TP-GY-03',  // 13  outer ring, the grey
    ]),
  },
  // 2 RING - SMALL ROUNDED, after Russet Check: "model -2 Ring - Small
  // Rounded" — a picture of its twelve wings, labelled "FB5_Rust_1 2" (the
  // helper folder holds FB5_Rust_1, a deep rust, #853319) and "fb-pt-61"
  // (FB-PT-61, a dusty pink-beige, #9f7b6c): both new, filed as the Rust
  // Blush collection and named for it.
  //
  // WHICH WING WEARS WHICH, by the rings: the model's wings straight out along
  // its four axes (0, 5, 6, 11) are the furthest out, 1.05 m, each followed
  // round by one at 0.95 m and one at 0.98 m; the picture's four FB-PT-61
  // pieces are its furthest out (radius ~220 against 170–181), at the same
  // four angles, the same pattern following. So the blush on those four, the
  // rust on the eight between. Plain cloths: no turns.
  {
    id: 'rust-blush',
    name: 'Rust Blush',
    model: '2-ring-small-rounded',
    pebbles: Object.freeze([
      'FB-PT-61',    //  0  on an axis, furthest out: the blush
      'FB5_Rust_1',  //  1  rust
      'FB5_Rust_1',  //  2  rust
      'FB5_Rust_1',  //  3  rust
      'FB5_Rust_1',  //  4  rust
      'FB-PT-61',    //  5  on an axis, furthest out: the blush
      'FB-PT-61',    //  6  on an axis, furthest out: the blush
      'FB5_Rust_1',  //  7  rust
      'FB5_Rust_1',  //  8  rust
      'FB5_Rust_1',  //  9  rust
      'FB5_Rust_1',  // 10  rust
      'FB-PT-61',    // 11  on an axis, furthest out: the blush
    ]),
  },
  // WAY FLOW FULL, after Rust Blush: "lets do this now, try to match it" — a
  // picture of eight pebbles along a line, labelled TP_GR-03 (sage), WP-NC-03
  // - B (the sea-wash panel) and FB3_Green_3 (a dark green, #587e71, new
  // from the helper folder; the other two the very files Sea Mist is built
  // from). The model was not named: the helper Pebble folder's Way Flow -
  // Full, eight pebbles in a line, its middle two closest — as the
  // picture's are (Wavy Flow - Half's eight are two fours with a gap).
  // Filed as the Sea Glass collection and named for it.
  //
  // WHICH PEBBLE WEARS WHICH, by size: the model's pebbles are small
  // (0.148 m²) but for 2, 4 and 7 (0.197 m²), and read left to right the
  // picture's dark FB3_Green_3 pebbles are those three and its TP-GR-03 small
  // ones; read the other way they are not. The panel is cut from its wash
  // (`sheetAt`, Sea Mist's spot) and turned (`turns`) so each darkens as the
  // picture's does.
  {
    id: 'sea-glass',
    name: 'Sea Glass',
    model: 'way-flow-full',
    pebbles: Object.freeze([
      'TP-GR-03', //         0  sage
      'WP-NC-03-PanelB', //  1  the sea wash
      'FB3_Green_3', //      2  dark green
      'TP-GR-03', //         3  sage
      'FB3_Green_3', //      4  dark green
      'WP-NC-03-PanelB', //  5  the sea wash
      'TP-GR-03', //         6  sage
      'FB3_Green_3', //      7  dark green
    ]),
    turns: Object.freeze({ 1: 100, 5: 75 }),
    sheetAt: Object.freeze({ row: 0.215, col: 0.32 }),
  },
  // 2 MODULE CHANDELIER, after Sea Glass: "now this, model: 2 module
  // changelier(fly)" — a picture of its sixteen wings in four fours, labelled
  // AB-NC-12 (the grey print dark across a third: cut B, the only one given)
  // and "Designer Textile Grey FB3-2" (FB3_Grey_2): both Soft Slate's very
  // files. Filed as the Ash Fade collection and named for it.
  //
  // WHICH WING WEARS WHICH, by the model's own rings: its wings sit at two
  // distances, 1.11–1.12 m (0, 1, 4, 5, 10, 11, 14, 15) and 0.76–0.80 m, and
  // the picture's print pieces are all the outer (radius 238–249 against the
  // grey's 161–182) — at the same angles, the picture seen from above. TURNED
  // (`turns`, see pebblePrintFit) so each print's dark third lies the way the
  // picture's darkens — out from the middle, 7 to 34° off straight out, each
  // as drawn.
  {
    id: 'ash-fade',
    name: 'Ash Fade',
    model: '2-module-chandelier',
    pebbles: Object.freeze([
      'AB-NC-12_B',  //  0  outer, the print, turned 310°
      'AB-NC-12_B',  //  1  outer, the print, turned 57°
      'FB3_Grey_2',  //  2  inner, the grey
      'FB3_Grey_2',  //  3  inner, the grey
      'AB-NC-12_B',  //  4  outer, the print, turned 336°
      'AB-NC-12_B',  //  5  outer, the print, turned 49°
      'FB3_Grey_2',  //  6  inner, the grey
      'FB3_Grey_2',  //  7  inner, the grey
      'FB3_Grey_2',  //  8  inner, the grey
      'FB3_Grey_2',  //  9  inner, the grey
      'AB-NC-12_B',  // 10  outer, the print, turned 222°
      'AB-NC-12_B',  // 11  outer, the print, turned 141°
      'FB3_Grey_2',  // 12  inner, the grey
      'FB3_Grey_2',  // 13  inner, the grey
      'AB-NC-12_B',  // 14  outer, the print, turned 236°
      'AB-NC-12_B',  // 15  outer, the print, turned 138°
    ]),
    turns: Object.freeze({ 0: 310, 1: 57, 4: 336, 5: 49, 10: 222, 11: 141, 14: 236, 15: 138 }),
  },
  // SUNFLOWER, after Ash Fade: "ok now this", "the model is sunflower fly" — a
  // picture of its fourteen wings, labelled SR-NC-04 (the streaked print, cut
  // B) and FB-BL-17 (grey-blue): Dusk Grain's very files. Filed as the Steel
  // Bloom collection and named for it.
  //
  // WHICH WING WEARS WHICH, by the model's rings: seven wings make a star
  // 0.46–0.54 m from the middle (3, 4, 5, 6, 8, 9, 11), seven a ring at
  // 1.06–1.14 m; the picture's prints are the star, its grey-blue the ring.
  // The picture is the plan from above (a rendered outer wing, mirrored, lies
  // on its pieces 98 %; unmirrored, 86 %). TURNED (`turns`, see
  // pebblePrintFit) a seventh of a turn apart, one wing to the next, so the
  // star darkens as the picture's does: towards the middle and one side,
  // -113° from straight out on average there, -106° here. (Read wing by wing
  // the picture misleads: its star is drawn round a hole, the model's wings
  // overlap in the middle. So the whole star's darkening was matched.)
  {
    id: 'steel-bloom',
    name: 'Steel Bloom',
    model: 'sunflower',
    pebbles: Object.freeze([
      'FB-BL-17',    //  0  outer ring, grey-blue
      'FB-BL-17',    //  1  outer ring, grey-blue
      'FB-BL-17',    //  2  outer ring, grey-blue
      'SR-NC-04_B',  //  3  inner star, the streak, turned 320°
      'SR-NC-04_B',  //  4  inner star, the streak, turned 6°
      'SR-NC-04_B',  //  5  inner star, the streak, turned 274°
      'SR-NC-04_B',  //  6  inner star, the streak, turned 60°
      'FB-BL-17',    //  7  outer ring, grey-blue
      'SR-NC-04_B',  //  8  inner star, the streak, turned 230°
      'SR-NC-04_B',  //  9  inner star, the streak, turned 111°
      'FB-BL-17',    // 10  outer ring, grey-blue
      'SR-NC-04_B',  // 11  inner star, the streak, turned 164°
      'FB-BL-17',    // 12  outer ring, grey-blue
      'FB-BL-17',    // 13  outer ring, grey-blue
    ]),
    turns: Object.freeze({ 3: 320, 4: 6, 5: 274, 6: 60, 8: 230, 9: 111, 11: 164 }),
  },
])

/** A preset by id, or null — for a missing, empty or unknown id alike. */
export const pebblePresetFor = (id) => (id ? PEBBLE_PRESETS.find((p) => p.id === id) ?? null : null)

/**
 * A preset as a Pebble's finish: Statement Solution, the texture most of its
 * pebbles wear as the Pebble's own (the first of them on a tie), and every
 * other pebble's as its own — an override holds only what differs.
 */
export function presetFinish(preset) {
  const counts = new Map()
  for (const code of preset.pebbles) counts.set(code, (counts.get(code) ?? 0) + 1)
  let colour = preset.pebbles[0]
  for (const code of preset.pebbles) if (counts.get(code) > counts.get(colour)) colour = code
  const pebbleOverrides = {}
  preset.pebbles.forEach((code, i) => { if (code !== colour) pebbleOverrides[i] = { colour: code } })
  return { family: 'statement-solution', colour, pebbleOverrides }
}

/** The textures a preset uses, each once, in the order its pebbles first wear them. */
export const presetTextures = (preset) => [...new Set(preset?.pebbles ?? [])]
