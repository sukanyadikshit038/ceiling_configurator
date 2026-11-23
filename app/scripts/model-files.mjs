// Which paths feed the catalogue, in a module with NO dependencies.
//
// It lives on its own because it used to be imported by vite.config.js, and
// everything a Vite config imports — transitively, dynamic imports included —
// becomes a config dependency that RESTARTS THE DEV SERVER when it changes.
// Importing this from build-manifest.mjs instead pulled in src/lib/tiles.js,
// which the tile survey loads, so every edit to the tile module tore the server
// down and blanked the page mid-session.
//
// The API's watcher imports it now (server/catalog.mjs), and the reason it has
// no imports still holds: it is the cheapest thing in the repository to load,
// and it should stay that way.
//
// Nothing may be imported here. That is the whole point of the file.
//
// The patterns match a path RELATIVE to the asset folder — "models\baffles\…"
// is what fs.watch reports — or an absolute one, so (^|[\\/]) and not a
// leading separator. And never a parent folder's name: these used to require
// `public[\\/]models`, which stopped being true the day the assets left
// app/public.

/**
 * A model file the manifest is built from.
 *
 * EVERY folder the builder reads, which this did not used to be: it matched
 * rooms, baffles and ceiling_tiles, while build-manifest also catalogues Cloud
 * and Fly. So a new cloud or Fly model dropped into place never triggered a
 * rebuild — the same failure as the nesting bug below, in a different folder.
 *
 * Any depth under the folder, and both separators: the baffles are nested
 * <Type>/<Shape>.fbx, and a regex written for one path segment quietly stopped
 * matching them when that nesting arrived.
 */
export const isModelFile = (p) =>
  /(^|[\\/])models[\\/](rooms|baffles|ceiling_tiles|Cloud|Fly|pebble)[\\/].+\.(glb|gltf|fbx)$/i.test(p)

/**
 * A ceiling-tile texture the catalogue is built from: the wood-classic finishes
 * and every printed family (CT1 … CT7). build-manifest writes both of their
 * catalogue documents, but nothing used to rebuild them when one arrived — the
 * watcher only looked at models, so a new texture needed a restart to appear.
 */
export const isTileTexture = (p) =>
  /(^|[\\/])textures[\\/]ceiling-tiles[\\/].+\.(jpe?g|png|webp)$/i.test(p)

/** Anything whose arrival, change or removal changes what the catalogue says. */
export const isCatalogSource = (p) => isModelFile(p) || isTileTexture(p)
