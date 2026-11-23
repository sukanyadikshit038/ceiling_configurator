// Which part of a Fly model is a WING (felt) and which is hardware.
//
// Pure, so verify checks the rule without loading a model — and where the
// fixed presets' models are found and where their lighter copies go, which
// needs only fs and path. Used by build-helper-fly.mjs and build-pebble-helper.mjs.
//
// The Fly-4 and Fly-8 that build-fly.mjs makes lighter name their felt "Blue
// felt". The models supplied later (now in assets/fixed_presets/models/FLY) do not: their
// felt is "Material_2" (FLY 2's is "Material_23"), and in Random.fbx the same
// "Material_2" is also on 34 threaded studs, 6 x 6 x 20 mm. So a material name
// cannot say which is which. Size can, in every one of the seven files:
//
//   a wing spans 500 - 634 mm two ways (each wing is six felt pieces, every
//   one of them that wide);
//   no hardware spans 300 mm two ways — the longest part is a 2,100 mm rail,
//   13 x 20 mm across.
//
// And a part finished "Metal" is hardware however big it is, so a frame that
// spans two ways is never mistaken for felt.
//
// NOR ONE TOO BIG TO BE A WING. The Spiral folder's Large Round hangs its
// wings from a swept rail, "Sweep1", 2,876 x 2,876 x 460 mm, in a material
// that is not called Metal — spanning 300 mm two ways, so taken for felt and
// kept as it came: 2,563,816 triangles, a 104 MB build. A wing is never more
// than about 0.7 m along; anything longer than WING_MAX_MM is hardware.
//
// 800 mm, not the 1.2 m first set: the Pebble folder's Large and Small Pebble
// Flowers hang their pebbles in a ring channel, "Sweep1", 1,028 x 1,028 x
// 20 mm, again in the felt's material — under 1.2 m, so kept as felt, 1.89 M
// triangles untouched, and the Large Pebble Flower's build came out BIGGER
// than its FBX (53 -> 73 MB). Measured over all eleven helper files: the
// longest felt piece is 634 mm, the shortest channel or rail 1,028 mm (then
// 1,531, 1,842, 1,985, 2,876). Material cannot tell them apart, and nor can
// how hollow a part is: a wing's felt rim is a ring too.

import fs from 'node:fs'
import path from 'node:path'

/** A wing is at least this wide, in millimetres, along two of its three sides. */
export const WING_MIN_MM = 300
/** And no longer than this along any — the longest wing piece, in all eleven files, is 634 mm (Random's); the shortest channel 1,028 mm. */
export const WING_MAX_MM = 800

/**
 * Is this part a wing? `size` is its world box's size {x, y, z} in millimetres;
 * `material` its material's name.
 */
export function isFlyWing(size, material) {
  if (/metal/i.test(material ?? '')) return false
  const d = [size.x, size.y, size.z].sort((a, b) => b - a)
  return d[1] >= WING_MIN_MM && d[0] <= WING_MAX_MM
}

/** The folder a lighter copy goes in, beside the file it was made from. */
export const OUT_DIR = 'simplified'

/**
 * WHERE THE FIXED PRESETS' MODELS LIVE, under the asset folder: `FLY` and
 * `Pebble` in assets/fixed_presets/models/. They came in assets/helper/models/
 * and were moved by the user ("i have moved those folders into fixed_presets
 * folder i made in assets, please change the path in the code"). Defined once,
 * here, so the builds and the probes cannot disagree about it.
 *
 * Only the BUILDS read it. The app never does: it loads the finished models
 * in assets/models/pebble/simplified/, made from these by build-pebble-helper.mjs.
 */
export const PRESET_SOURCES = ['fixed_presets', 'models']
export const presetSourceDir = (assetDir, folder) => path.join(assetDir, ...PRESET_SOURCES, folder)

/** Every .fbx under `dir`, at any depth — never one in a simplified/ folder. */
export function helperFlyFiles(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return e.name === OUT_DIR ? [] : helperFlyFiles(p)
    return /\.fbx$/i.test(e.name) ? [p] : []
  }).sort()
}

/**
 * Where a supplied file's lighter copy goes: simplified/ beside it, as .glb —
 * "Module Sets/FLY 4 Modules Set.FBX" to "Module Sets/simplified/FLY 4 Modules
 * Set.glb". Never the file itself.
 */
export const outFileOf = (file) =>
  path.join(path.dirname(file), OUT_DIR, `${path.basename(file, path.extname(file))}.glb`)
