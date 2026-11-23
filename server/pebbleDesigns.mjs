// Pebble designs — a print on each pebble, saved under a name, as files.
//
// The Pebble print lab's save (app/pebble-lab.html). Asked for: "i have some
// prints for pebble, i will apply them manually, can u make a temporary
// configurator for me to put in different prints in 8-pebble individual
// pebbles and then give them a name and save". Decided with the user: saved
// INTO THE ASSET FOLDER, a folder per design, so a design is real files that
// work from any browser and that the configurator can offer later.
//
// The decisions, with no HTTP in them, for the reason auth.mjs gives: rules
// that need a running socket to check are rules nobody checks. Every function
// takes the folder the designs live in, so verify.mjs drives them against a
// temporary one. What a placement may say is the lab's own rule, read from the
// same file the page reads (app/src/lab/pebbleLab.js).
//
// ---------------------------------------------------------------------------
// ONE DESIGN, ON DISK
// ---------------------------------------------------------------------------
//
//   <assets>/textures/pebble/designs/<slug>/
//     design.json    its name, and for each pebble its print and how it sits
//     print-1.jpg …  the prints it uses, each once, however many pebbles wear it
//     preview.jpg    the Pebble from below, as it looked when saved
//
// Served like every other asset, at /assets/textures/pebble/designs/…, so
// opening one again is reading files, not asking the API. The API only LISTS
// them — a browser cannot read a folder — and writes them.
//
// WRITTEN WHOLE OR NOT AT ALL: into a dot-folder first (static.mjs never serves
// one), then renamed into place, and a design saved over another swaps the
// whole folder — so nobody ever opens a design with half its prints, and a
// print the new version no longer uses does not linger beside it.
//
// ONLY OFF PRODUCTION. It writes into the catalogue, and an open write into a
// public server's asset folder is not a temporary tool. labEnabled says when.

import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import {
  cleanDesignName, designSlug, isDesignSlug, cleanPlacement, cleanPlain,
} from '../app/src/lab/pebbleLab.js'

/** Where the designs live, under the asset folder. */
export const DESIGNS_SUBDIR = path.join('textures', 'pebble', 'designs')

/** Enough for any Pebble there is: eight pebbles today. */
export const MAX_PEBBLES = 16
/** One print per pebble at most is all a design can use. */
export const MAX_PRINTS = MAX_PEBBLES
/** A print's bytes. The page keeps prints at 2048 px, a megabyte or two. */
export const MAX_PRINT_BYTES = 6 * 1024 * 1024
export const MAX_PREVIEW_BYTES = 2 * 1024 * 1024
/** The most one save may send: the prints and the picture as base64, and slack. */
export const DESIGN_BODY = 48 * 1024 * 1024

/**
 * Whether the lab's routes answer at all. Off in production unless asked for
 * by name — PEBBLE_LAB=1 — because they write into the asset folder.
 */
export const labEnabled = (env = process.env) => env.NODE_ENV !== 'production' || env.PEBBLE_LAB === '1'

const fail = (status, error, extra = {}) => ({ ok: false, status, error, ...extra })

/** A JPEG from base64 or a data: URL, or null: the bytes have to SAY they are one. */
export function jpegBytes(data, max) {
  if (typeof data !== 'string' || !data) return null
  const b64 = data.startsWith('data:') ? data.slice(data.indexOf(',') + 1) : data
  // Refused before decoding: a string this long cannot be a picture this size.
  if (b64.length > Math.ceil((max * 4) / 3) + 4) return null
  const buf = Buffer.from(b64, 'base64')
  if (buf.length < 4 || buf.length > max) return null
  return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff ? buf : null
}

/** An original file name, kept to read back: one line, no path, not too long. */
const cleanFileName = (name) => String(name ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120)

/** design.json as it is in a folder, or null when it is not there or not JSON. */
function readDesignFile(folder) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(folder, 'design.json'), 'utf8'))
    return d && typeof d === 'object' && !Array.isArray(d) ? d : null
  } catch {
    return null
  }
}

/**
 * Every design in the folder, newest first. Skips what is not one: a
 * dot-folder (a save in progress, or one being swapped out), a folder name a
 * slug could not be, and a folder whose design.json is missing or broken.
 */
export function listDesigns(dir) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return [] }
  const out = []
  for (const e of entries) {
    if (!e.isDirectory() || !isDesignSlug(e.name)) continue
    const d = readDesignFile(path.join(dir, e.name))
    if (!d || !Array.isArray(d.pebbles) || !Array.isArray(d.prints)) continue
    // The FOLDER is the slug, whatever the file inside says: the folder is what
    // a URL to it is made of.
    out.push({ ...d, slug: e.name })
  }
  return out.sort((a, b) => String(b.savedAt ?? '').localeCompare(String(a.savedAt ?? '')))
}

/**
 * Save a design. `body` is what the page sends:
 *   { name, model, plain, replace,
 *     pebbles: [ null | { print: <index into prints>, fit, size, turn, x, y, flip } ],
 *     prints:  [ { name, data: <JPEG, base64 or data: URL> } ],
 *     preview: <JPEG, base64 or data: URL> }
 * Returns { ok, design } or { ok: false, status, error } — and `exists` when
 * the name is taken and `replace` was not said.
 */
export function saveDesign(dir, body, { now = new Date() } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'Bad request.')

  const name = cleanDesignName(body.name)
  if (!name) return fail(400, 'Give the design a name.')
  const slug = designSlug(name)
  if (!slug) return fail(400, 'The name needs at least one letter or number in it.')

  const pebbles = body.pebbles
  if (!Array.isArray(pebbles) || !pebbles.length || pebbles.length > MAX_PEBBLES) {
    return fail(400, 'A design is a print, or none, for each pebble.')
  }
  const prints = Array.isArray(body.prints) ? body.prints : []
  if (prints.length > MAX_PRINTS) return fail(400, `No more than ${MAX_PRINTS} prints in one design.`)

  // Each pebble's print, by number — and which prints are worn at all.
  const placed = []
  const used = new Set()
  for (let i = 0; i < pebbles.length; i++) {
    const p = cleanPlacement(pebbles[i])
    if (!p) { placed.push(null); continue }
    if (!Number.isInteger(p.print) || p.print < 0 || p.print >= prints.length) {
      return fail(400, `Pebble ${i + 1} names a print that was not sent.`)
    }
    used.add(p.print)
    placed.push(p)
  }
  if (!used.size) return fail(400, 'Put a print on at least one pebble first.')

  // Only the prints a pebble wears are kept, numbered in the order sent: a
  // print tried and taken off again is not a file in the design.
  const kept = [...used].sort((a, b) => a - b)
  const renumber = new Map(kept.map((from, to) => [from, to]))
  const files = []
  for (const from of kept) {
    const bytes = jpegBytes(prints[from]?.data, MAX_PRINT_BYTES)
    if (!bytes) return fail(400, `Print ${from + 1} is not a JPEG picture, or is over ${MAX_PRINT_BYTES / 1024 / 1024} MB.`)
    files.push({ file: `print-${files.length + 1}.jpg`, name: cleanFileName(prints[from]?.name), bytes })
  }
  // The picture is a nicety: a bad one is left out, not a reason to refuse.
  const preview = jpegBytes(body.preview, MAX_PREVIEW_BYTES)

  const target = path.join(dir, slug)
  const existing = readDesignFile(target)
  const there = existing || fs.existsSync(target)
  if (there && body.replace !== true) {
    return fail(409, `There is already a design called “${existing?.name ?? slug}”.`, { exists: true, slug })
  }

  const design = {
    version: 1,
    name,
    slug,
    model: /^[a-z0-9-]{1,40}$/.test(String(body.model ?? '')) ? body.model : 'pebble',
    savedAt: now.toISOString(),
    plain: cleanPlain(body.plain),
    prints: files.map(({ file, name: original, bytes }) => ({ file, name: original, bytes: bytes.length })),
    pebbles: placed.map((p) => (p ? { ...p, print: renumber.get(p.print) } : null)),
    preview: preview ? 'preview.jpg' : null,
  }

  fs.mkdirSync(dir, { recursive: true })
  const stage = path.join(dir, `.stage-${randomBytes(6).toString('hex')}`)
  let old = null
  try {
    fs.mkdirSync(stage)
    for (const f of files) fs.writeFileSync(path.join(stage, f.file), f.bytes)
    if (preview) fs.writeFileSync(path.join(stage, 'preview.jpg'), preview)
    fs.writeFileSync(path.join(stage, 'design.json'), `${JSON.stringify(design, null, 2)}\n`)
    if (there) {
      old = path.join(dir, `.old-${randomBytes(6).toString('hex')}`)
      fs.renameSync(target, old)
    }
    fs.renameSync(stage, target)
  } catch (e) {
    // Put back what was there, and leave nothing half-made behind.
    if (old && !fs.existsSync(target)) { try { fs.renameSync(old, target); old = null } catch { /* reported below */ } }
    fs.rmSync(stage, { recursive: true, force: true })
    console.error(`  [pebble-lab] saving ${slug}: ${e.message}`)
    return fail(503, 'The design could not be written — is a file in its folder open somewhere? Try again.')
  }
  if (old) fs.rmSync(old, { recursive: true, force: true })
  return { ok: true, design }
}
