// Where things live on disk, defined once.
//
// Resolved from this file's own location rather than the current directory:
// the API is started from the repo root by `npm run dev`, from server/ by hand,
// and from wherever a process manager likes in production, and a path that
// depends on which of those happened is a path that is wrong in one of them.

import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

export const ROOT = path.resolve(here, '..')
export const APP_DIR = path.join(ROOT, 'app')

/**
 * The product catalogue — models, textures, and the documents describing them.
 *
 * NOT app/public. It used to be, which meant every frontend build copied all
 * 769 MB of it into dist/ to ship a 1.5 MB app, and the frontend and the assets
 * could only ever be deployed together. It is its own folder now, served by
 * the API until it moves to its own S3 bucket.
 *
 * ASSET_DIR moves it — on a server the assets will not be sitting inside a
 * checkout. A specific name on purpose: see ports.mjs for what a generic one
 * cost.
 */
export const ASSET_DIR = path.resolve(process.env.ASSET_DIR ?? path.join(ROOT, 'assets'))
