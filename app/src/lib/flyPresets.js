// Fly PRESETS: finished designs, a Statement Solution texture on each of a
// Fly's wings, chosen as a whole and never edited once placed — the Pebble's
// presets (lib/pebblePresets.js), for the Fly.
//
// Asked for: "now lets do it fly, we will start with sage and slate", each
// given as a picture of the Fly with its wings in their textures. Built as the
// Pebble's were decided with the user:
//   - picked in the Fly panel, as a series beside Designer Textiles and
//     Statement Solution, then placed as any Fly is;
//   - LOCKED: every wing's texture, by the editor, a group's edit or the
//     paint tool. Moving, turning, the hanging height, copying and removing
//     all still work;
//   - the parts list names it ("Fly 8 · Sage & Slate") and counts the
//     textures under it.
//
// A PRESET FLY IS A STATEMENT SOLUTION FLY with each wing's texture set
// (wingOverrides), a `preset` naming the design and the size the design is
// for. The lock is reconcileFly's — see "presets" in lib/fly.js.
//
// `wings` is indexed by the model's own wing number (wingIndex, numbered along
// x, then z — groupWings), read off the user's picture by POSITION. The
// picture's wings are drawn each at a slant of its own while the model's eight
// share one outline, so their shapes cannot say which is which; their places
// can — two columns of four, as the model's. The pictures are the Fly AS THE
// ROOM SEES IT, FROM BELOW — the user's answer, when shown both readings side
// by side — so they read as the editor's plan and these cards draw it
// (pebblePlanPoint: from below, the front of the room at the top). Top to
// bottom, the left column is wings 3, 1, 2, 0 and the right 7, 5, 6, 4.
// (The Pebble's pictures proved to be plans seen from above; the Fly's are not.)

/** The finished designs, in the order the panel offers them. */
export const FLY_PRESETS = Object.freeze([
  {
    id: 'sage-slate',
    name: 'Sage & Slate',
    size: 8,
    // The Pebble's Sage & Slate textures. By the picture's columns, top to
    // bottom — left: FB-PT-58, navy, print, olive; right: print, olive,
    // FB-PT-58, navy. The print on the right's first wing is cut B, near
    // exact (0.91 against A's 0.40); the other matches neither well (A 0.22,
    // B 0.28) and is A by eye — as the Pebble's, one of each.
    wings: Object.freeze([
      'FB-GR-08', //   0  left, 4th
      'FB2_Blue_2', // 1  left, 2nd
      'WP-YL-01_A', // 2  left, 3rd
      'FB-PT-58', //   3  left, 1st
      'FB2_Blue_2', // 4  right, 4th
      'FB-GR-08', //   5  right, 2nd
      'FB-PT-58', //   6  right, 3rd
      'WP-YL-01_B', // 7  right, 1st
    ]),
  },
  {
    id: 'earthbound',
    name: 'Earthbound',
    size: 8,
    // The Pebble's Earthbound textures, by the picture's columns, top to
    // bottom — left: cream, rust, leaf, rust; right: leaf, cream, rust,
    // cream. Cream #ecdec7 is TP-NE-14 (#e9dbc4), rust #974b27 FB5_Rust_5
    // (#984b27). The leaf print's two cuts are one artwork turned about 130°
    // (see the Pebble's), so the cut is chosen for how the app draws it:
    // measured on a render from below, A's stems lie at 174° and B's at 41°;
    // the picture's two lean at 51° and 39°, so B (9° and 3° off), A leaning
    // the other way (57° and 45°).
    wings: Object.freeze([
      'FB5_Rust_5', // 0  left, 4th
      'FB5_Rust_5', // 1  left, 2nd
      'WP-OR-02_B', // 2  left, 3rd
      'TP-NE-14', //   3  left, 1st
      'TP-NE-14', //   4  right, 4th
      'TP-NE-14', //   5  right, 2nd
      'FB5_Rust_5', // 6  right, 3rd
      'WP-OR-02_B', // 7  right, 1st
    ]),
  },
  {
    id: 'earth-form',
    name: 'Earth & Form',
    size: 8,
    // The Pebble's Earth & Form textures, by the picture's columns, top to
    // bottom — left: cream, pink, cream, print; right: print, rust, print,
    // rust. Cream #e2d9cc is FB-NE-06 (#e2dbd0), pink #ae7063 TP-PK-01
    // (#b5786c), rust #80311a FB3_Rust_1 (#813219). The AB-NC-15 print's
    // cuts are different parts of the artwork, matched by content: A on the
    // right's first (0.91, near exact), B on its third (0.75 against A's
    // 0.71 — that part is in both), C on the left's fourth (0.87) — one
    // each, as the Pebble's.
    wings: Object.freeze([
      'AB-NC-15_C', // 0  left, 4th
      'TP-PK-01', //   1  left, 2nd
      'FB-NE-06', //   2  left, 3rd
      'FB-NE-06', //   3  left, 1st
      'FB3_Rust_1', // 4  right, 4th
      'FB3_Rust_1', // 5  right, 2nd
      'AB-NC-15_B', // 6  right, 3rd
      'AB-NC-15_A', // 7  right, 1st
    ]),
  },
  {
    id: 'woven-check',
    name: 'Woven Check',
    size: 8,
    // The Pebble's Woven Check textures, by the picture's columns, top to
    // bottom — left: check, grey, check, taupe; right: taupe, check, grey,
    // check. Taupe #94887a is FB-BR-04 (#9a8c81), grey #ccc6c1 TP-GY-03
    // (#ccc7c0). The WP-RD-01 check's four cuts are one check turned four
    // ways, so each wing takes the cut the app draws nearest the picture's
    // angle — the Fly from below draws a print as its image lies (measured
    // on the leaf print): the picture's 53° and 53° are B (8° off), 63° A
    // (7°), and the square-on 89° C (11°; D 13°).
    wings: Object.freeze([
      'FB-BR-04', //   0  left, 4th
      'TP-GY-03', //   1  left, 2nd
      'WP-RD-01_B', // 2  left, 3rd
      'WP-RD-01_B', // 3  left, 1st
      'WP-RD-01_C', // 4  right, 4th
      'WP-RD-01_A', // 5  right, 2nd
      'TP-GY-03', //   6  right, 3rd
      'FB-BR-04', //   7  right, 1st
    ]),
  },
  {
    id: 'soft-slate',
    name: 'Soft Slate',
    size: 8,
    // The Pebble's Soft Slate textures, by the picture's columns, top to
    // bottom — left: print, brown, cream, print; right: brown, cream, print,
    // brown. Brown #726960 is TP-GY-01 (#736960), cream #dad6cd FB3_Grey_2
    // (#cfccc3, the collection's only light fabric, as on the Pebble's). The
    // AB-NC-12 print's three cuts are one image with the dark band a little
    // wider or narrower (see the Pebble's), so one each, in wing order.
    wings: Object.freeze([
      'AB-NC-12_A', // 0  left, 4th
      'TP-GY-01', //   1  left, 2nd
      'FB3_Grey_2', // 2  left, 3rd
      'AB-NC-12_B', // 3  left, 1st
      'TP-GY-01', //   4  right, 4th
      'FB3_Grey_2', // 5  right, 2nd
      'AB-NC-12_C', // 6  right, 3rd
      'TP-GY-01', //   7  right, 1st
    ]),
  },
  {
    id: 'garnet-check',
    name: 'Garnet Check',
    size: 8,
    // The Pebble's Garnet Check textures (its folder spelt "Granet Check"),
    // by the picture's columns, top to bottom — left: check, rust, cream,
    // check; right: cream, check, pink, rust. Rust #7f3119 is FB3_Rust_1
    // (#813219), cream #e7d8c0 TP-NE-14 (#e9dbc4), pink #b37569 TP-PK-01
    // (#b5786c). The WP-RD-02 check's three cuts are one checkerboard turned
    // three ways, so each wing takes the cut drawn nearest the picture's
    // angle (the Fly from below draws a print as its image lies): 45° is A
    // (5° off), 22° B (12°; C 13°), 29° C (6°) — one of each.
    wings: Object.freeze([
      'WP-RD-02_A', // 0  left, 4th
      'FB3_Rust_1', // 1  left, 2nd
      'TP-NE-14', //   2  left, 3rd
      'WP-RD-02_B', // 3  left, 1st
      'FB3_Rust_1', // 4  right, 4th
      'WP-RD-02_C', // 5  right, 2nd
      'TP-PK-01', //   6  right, 3rd
      'TP-NE-14', //   7  right, 1st
    ]),
  },
  {
    id: 'deep-current',
    name: 'Deep Current',
    size: 8,
    // The Pebble's Deep Current textures, by the picture's columns, top to
    // bottom — left: grey, navy, grey, zigzag; right: navy, zigzag, navy,
    // grey. Navy #344a62 is FB2_Blue_2 (#364a61), grey #cfd1d2 FB-GY-07
    // (#c9c9c9). The FB-PT-43 zigzag's two cuts are one zigzag at two
    // slants; the Fly from below draws a print as its image lies, A running
    // at 24° and B at 9°. The picture turns both its zigzags to run up the
    // wing (90° and 69°), which no cut does — A is the nearer on both (66°
    // and 45° off, B 81° and 60°).
    wings: Object.freeze([
      'FB-PT-43_A', // 0  left, 4th
      'FB2_Blue_2', // 1  left, 2nd
      'FB-GY-07', //   2  left, 3rd
      'FB-GY-07', //   3  left, 1st
      'FB-GY-07', //   4  right, 4th
      'FB-PT-43_A', // 5  right, 2nd
      'FB2_Blue_2', // 6  right, 3rd
      'FB2_Blue_2', // 7  right, 1st
    ]),
  },
  {
    id: 'woodland',
    name: 'Woodland',
    size: 8,
    // The Pebble's Woodland textures, by the picture's columns, top to
    // bottom — left: teal, stripes, sage, teal; right: stripes, sage, teal,
    // stripes. Teal #294344 is AB-BL-01 (#30494b), sage #9caf81 FB-GR-16
    // (#a5b787). The SR-NC-03 stripes' cuts are different parts of the
    // artwork, matched by content (the other wings whitened first, so none
    // leaks into a box): B on the right's first (0.91 against C's 0.87), C on
    // the left's second (0.93) and the right's fourth (0.94) — A fits none,
    // as on the Pebble's.
    wings: Object.freeze([
      'AB-BL-01', //   0  left, 4th
      'SR-NC-03_C', // 1  left, 2nd
      'FB-GR-16', //   2  left, 3rd
      'AB-BL-01', //   3  left, 1st
      'SR-NC-03_C', // 4  right, 4th
      'FB-GR-16', //   5  right, 2nd
      'AB-BL-01', //   6  right, 3rd
      'SR-NC-03_B', // 7  right, 1st
    ]),
  },
  {
    id: 'aged-ink',
    name: 'Aged Ink',
    size: 8,
    // The Pebble's Aged Ink textures, by the picture's columns, top to
    // bottom — left: brown, ink, brown, mustard; right: ink, mustard, ink,
    // brown. Brown #75695f is TP-GY-01 (#736960), mustard #a0804b FB-BR-06
    // (#a2875b). The SR-NC-06 ink bands repeat, so content tells its cuts
    // apart only narrowly, as on the Pebble's: the right's first is B or C
    // (0.83 each; B, for one of each it can), the left's second C (0.80
    // against B's 0.78), the right's third C (0.83 against 0.75); A is the
    // weakest on all three.
    wings: Object.freeze([
      'FB-BR-06', //   0  left, 4th
      'SR-NC-06_C', // 1  left, 2nd
      'TP-GY-01', //   2  left, 3rd
      'TP-GY-01', //   3  left, 1st
      'TP-GY-01', //   4  right, 4th
      'FB-BR-06', //   5  right, 2nd
      'SR-NC-06_C', // 6  right, 3rd
      'SR-NC-06_B', // 7  right, 1st
    ]),
  },
  {
    id: 'botanical-rhythm',
    name: 'Botanical Rhythm',
    size: 8,
    // The Pebble's Botanical Rhythm textures (its folder spelt "Botanical
    // Rythmn"), by the picture's columns, top to bottom — left: rings, olive,
    // grey-green, rings; right: olive, grey-green, rings, grey-green. Olive
    // #86874e is FB1_Green_7 (#939355), grey-green #7b7c60 FB-GR-08
    // (#837f66). The AB-GR-03 rings matched by content, blurred (the ring
    // centres kept, the dashes dropped), as the Pebble's were: C on the
    // right's third (0.73 against at most 0.51) and the left's fourth (0.64
    // against 0.48). The left's first shows one ring centre and no cut
    // stands out (0.38–0.41), so C there too — C on all three, as on the
    // Pebble's.
    wings: Object.freeze([
      'AB-GR-03_C', // 0  left, 4th
      'FB1_Green_7', // 1 left, 2nd
      'FB-GR-08', //   2  left, 3rd
      'AB-GR-03_C', // 3  left, 1st
      'FB-GR-08', //   4  right, 4th
      'FB-GR-08', //   5  right, 2nd
      'AB-GR-03_C', // 6  right, 3rd
      'FB1_Green_7', // 7 right, 1st
    ]),
  },
  {
    id: 'circular-rhythm',
    name: 'Circular Rhythm',
    size: 8,
    // The Pebble's Circular Rhythm textures (its folder spelt "Circular
    // Rythmn"), by the picture's columns, top to bottom — left: blue rings,
    // grey, navy, grey rings; right: navy, grey rings, grey, blue rings. By
    // each wing's mean colour: blue rings #8695a6 (AB-BL-03 #8193a6), grey
    // rings #c0c0c3 (AB-GY-03 #c2c1c4), grey #adb3b7 FB1_Grey_7 (#adb2b6),
    // navy #374d65 FB3_Blue_2 (#344a62). Rings look alike at any angle and
    // the picture is small, so — as on the Pebble's — each colourway's two
    // cuts go on in wing order: A then B.
    wings: Object.freeze([
      'AB-GY-03_A', // 0  left, 4th
      'FB1_Grey_7', // 1  left, 2nd
      'FB3_Blue_2', // 2  left, 3rd
      'AB-BL-03_A', // 3  left, 1st
      'AB-BL-03_B', // 4  right, 4th
      'AB-GY-03_B', // 5  right, 2nd
      'FB1_Grey_7', // 6  right, 3rd
      'FB3_Blue_2', // 7  right, 1st
    ]),
  },
  {
    id: 'sandstone-ripple',
    name: 'Sandstone Ripple',
    size: 8,
    // The Pebble's Sandstone Ripple textures, by the picture's columns, top
    // to bottom — left: ripple, light cream, mottled cream, light cream;
    // right: light cream, mottled cream, ripple, mottled cream. By each
    // wing's mean colour: light cream #eae4ce FB-NE-18 (#eee7d2), mottled
    // #e9d8bf TP-NE-14 (#e9dbc4), ripple #85755b AB-NC-11 (#81735a). The
    // ripple's two cuts are one ring layout shifted 6 % (see the Pebble's),
    // so they go on in wing order: A then B.
    wings: Object.freeze([
      'FB-NE-18', //   0  left, 4th
      'FB-NE-18', //   1  left, 2nd
      'TP-NE-14', //   2  left, 3rd
      'AB-NC-11_A', // 3  left, 1st
      'TP-NE-14', //   4  right, 4th
      'TP-NE-14', //   5  right, 2nd
      'AB-NC-11_B', // 6  right, 3rd
      'FB-NE-18', //   7  right, 1st
    ]),
  },
  {
    id: 'sunwashed',
    name: 'Sunwashed',
    size: 8,
    // Sunwashed's textures, by the picture's columns, top to bottom — left:
    // rust, line print, rust, straw; right: line print, straw, line print,
    // rust. Straw #f2cf94 is TP-NE-14_Straw (#f7d599). The rust #954c2b is
    // nearer Earthbound's FB5_Rust_5 (#984b27) than Sunwashed's own
    // FB5_Rust_3 (#965a31, 14 apart), but a preset keeps to its own
    // collection — the user's rule — so FB5_Rust_3. The WP-OR-01 line print's
    // three cuts are different parts of the artwork (none alike, turned or
    // not), matched by content on the print wings alone: the fine lines need
    // a fine search (2°, finer scales), and then C is the best on all three —
    // 0.64 against A's 0.57 on the right's first, 0.54 against B's 0.46 on
    // the left's second, 0.56 against B's 0.48 on the right's third.
    wings: Object.freeze([
      'TP-NE-14_Straw', // 0  left, 4th
      'WP-OR-01_C', // 1  left, 2nd
      'FB5_Rust_3', // 2  left, 3rd
      'FB5_Rust_3', // 3  left, 1st
      'FB5_Rust_3', // 4  right, 4th
      'TP-NE-14_Straw', // 5  right, 2nd
      'WP-OR-01_C', // 6  right, 3rd
      'WP-OR-01_C', // 7  right, 1st
    ]),
  },
  {
    id: 'dusk-grain',
    name: 'Dusk Grain',
    size: 8,
    // The Pebble's Dusk Grain textures, by the picture's columns, top to
    // bottom — left: streaks, grey-blue, dark, grey-blue; right: grey-blue,
    // dark, streaks, dark. Grey-blue #85919d is FB-BL-17 (#8a919e). The dark
    // wings are the petrol blue of the Pebble's picture (#2f5676), bluer than
    // the collection's only dark plain, FB-PT-75 (#343f47); kept, as on the
    // Pebble's. The SR-NC-04 streaks matched by content on the print wings
    // alone: A on the left's first, near exact (0.94 against B's 0.81); B on
    // the right's third (0.90; A's 0.86 there only by a seam where the cut
    // repeats).
    wings: Object.freeze([
      'FB-BL-17', //   0  left, 4th
      'FB-BL-17', //   1  left, 2nd
      'FB-PT-75', //   2  left, 3rd
      'SR-NC-04_A', // 3  left, 1st
      'FB-PT-75', //   4  right, 4th
      'FB-PT-75', //   5  right, 2nd
      'SR-NC-04_B', // 6  right, 3rd
      'FB-BL-17', //   7  right, 1st
    ]),
  },
])

/** A preset by id, or null — for a missing, empty or unknown id alike. */
export const flyPresetFor = (id) => (id ? FLY_PRESETS.find((p) => p.id === id) ?? null : null)

/**
 * A preset as a Fly's finish: its size, Statement Solution, the texture most
 * of its wings wear as the Fly's own (the first of them on a tie), and every
 * other wing's as its own — an override holds only what differs.
 */
export function flyPresetFinish(preset) {
  const counts = new Map()
  for (const code of preset.wings) counts.set(code, (counts.get(code) ?? 0) + 1)
  let colour = preset.wings[0]
  for (const code of preset.wings) if (counts.get(code) > counts.get(colour)) colour = code
  const wingOverrides = {}
  preset.wings.forEach((code, i) => { if (code !== colour) wingOverrides[i] = { colour: code } })
  return { size: preset.size, family: 'statement-solution', colour, wingOverrides }
}

/** The textures a preset uses, each once, in the order its wings first wear them. */
export const flyPresetTextures = (preset) => [...new Set(preset?.wings ?? [])]
