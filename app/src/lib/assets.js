// Where the frontend finds the product catalogue: the FILES, and the
// DOCUMENTS that describe them. One definition, read by every module that
// loads a model, a texture or a catalogue.
//
// It replaces eleven copies of `const BASE = import.meta.env.BASE_URL`, one per
// module. BASE_URL is the APP's own path ('/ceiling/'), and the assets lived
// under it only because they sat in app/public and were copied into every
// build. They do not any more — so the app's path and the assets' path are now
// different answers to different questions, and eleven modules each assuming
// they were the same would have been eleven places to change on the day they
// diverged. That day was this one.

import { API } from './api.js'

/**
 * The asset files' base URL, always ending in '/'.
 *
 * '/assets/' by default: the API serves them there, Vite proxies it in
 * development, and CloudFront will route it in production. When the files move
 * to their own S3 bucket, set VITE_ASSET_BASE at build time to the bucket's
 * URL — that, and a CORS rule on the bucket, is the whole of the change.
 *
 * The CORS rule is not optional once the origin differs: a texture handed to
 * WebGL, or an image drawn into the tile-thumbnail canvas, from another origin
 * without it is refused by the browser. Same-origin '/assets/' needs nothing.
 */
const configured = String(import.meta.env?.VITE_ASSET_BASE ?? '').trim()
export const ASSET_BASE = configured ? `${configured.replace(/\/+$/, '')}/` : '/assets/'

// Each SEGMENT encoded, never the slashes: model files are named things like
// "Vic Cloud VMT 3D_Circle_600mm.fbx", and a space in a URL is a 400 waiting
// to happen on any server stricter than Vite's.
const encodePath = (p) => String(p).split('/').map(encodeURIComponent).join('/')

/** A file in the asset folder, by its path relative to that folder. */
export const assetUrl = (rel) => ASSET_BASE + encodePath(rel)

/**
 * A model file, by the path the catalogue gives it — relative to models/.
 *
 * Five modules each had their own copy of this, and one of them (rooms) did
 * not encode, which only worked because the one room has no spaces in its name.
 */
export const modelUrl = (file) => assetUrl(`models/${file}`)

/**
 * A catalogue document, by NAME — see server/catalog.mjs for the eight there
 * are. Served by the API rather than as files beside the assets, because the
 * API is what builds them, and an S3 bucket will not be able to.
 */
export const catalogUrl = (name) => `${API}/catalog/${encodeURIComponent(name)}`
