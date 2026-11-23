// Drafts — a ceiling saved to the account, to be opened again later.
//
// Asked for: "people can save design, and then apply it again". Decided with
// the user:
//   - ON THE SERVER, per account — so a draft follows its owner to any machine;
//   - every save is a NEW draft, never an overwrite of an old one;
//   - opening one puts back the whole ceiling — room, zone, obstructions and
//     every set — which is the client's business (lib/drafts.js).
//
// The decisions, with no HTTP in them, for the reason auth.mjs gives: rules
// that need a running socket to check are rules nobody checks. Every function
// takes the database and the signed-in user and returns a plain result, which
// verify.mjs drives directly.
//
// ---------------------------------------------------------------------------
// WHAT ONE IS
// ---------------------------------------------------------------------------
//
// The document toJSON() writes — the same one a share link carries and the
// browser's session keeps — with the brush and the background beside it, as
// the session keeps them: a ceiling restored under a blank panel of fields, or
// against a different background, is not the ceiling that was saved. And a
// picture of it from below, shot as it was saved.
//
// The document is checked for SHAPE here and no further. Opening it goes
// through fromJSON, which already refuses what it cannot read and says why;
// a second, server-side copy of those rules would sooner or later disagree.

import { createHash } from 'node:crypto'
import {
  countDrafts, deleteDraftRow, draftThumb, insertDraft, listDrafts,
  readDraft, renameDraftRow,
} from './db.mjs'

/** Enough for anybody's working set; a ceiling past it is a runaway loop. */
export const MAX_DRAFTS = 200
export const MAX_NAME = 80
/** A thousand sets are a few hundred kilobytes; this is several times that. */
export const MAX_DOC = 2 * 1024 * 1024
/** The picture's bytes. A card's is tens of kilobytes. */
export const MAX_THUMB = 600 * 1024
/** The most a save may send: the document, the picture as base64, and slack. */
export const DRAFT_BODY = MAX_DOC + Math.ceil((MAX_THUMB * 4) / 3) + 64 * 1024

const fail = (status, error) => ({ ok: false, status, error })
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

/** One line, trimmed, and not longer than a card can show. */
export const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)

/**
 * What the browser compares a ceiling against to tell whether it is saved.
 *
 * Of the document as JSON.stringify writes it. The browser hashes its own
 * toJSON() the same way, and a document parsed and written again comes out the
 * same string, so a ceiling that is exactly a draft is recognised as one —
 * after a reload, or on another machine.
 */
export const docHash = (doc) => createHash('sha256').update(JSON.stringify(doc)).digest('hex')

/**
 * The picture, as bytes: a JPEG, as a data URL. Null for none — a draft saved
 * where the picture could not be taken still saves. Undefined for something
 * that is not a JPEG, which is refused rather than stored and served back as
 * one.
 */
export function thumbBytes(url) {
  if (url == null) return null
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(url))
  if (!m) return undefined
  const bytes = Buffer.from(m[1], 'base64')
  if (bytes.length > MAX_THUMB || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return undefined
  return bytes
}

/** What a card says about a draft without opening it. */
export function metaOf(doc) {
  const products = []
  for (const it of doc.items) {
    const t = typeof it?.type === 'string' ? it.type.slice(0, 24) : null
    if (t && !products.includes(t)) products.push(t)
  }
  const num = (v) => (Number.isFinite(v) ? v : null)
  return {
    sets: doc.items.length,
    products,
    sceneId: String(doc.sceneId).slice(0, 80),
    width: num(doc.ceiling?.width),
    length: num(doc.ceiling?.length),
  }
}

export function saveDraft(db, user, body) {
  const { doc } = body ?? {}
  if (!plain(doc) || !Array.isArray(doc.items) || typeof doc.sceneId !== 'string') {
    return fail(400, 'That is not a ceiling.')
  }
  if (!doc.items.length) return fail(400, 'There is nothing on the ceiling to save.')
  const text = JSON.stringify(doc)
  if (text.length > MAX_DOC) return fail(413, 'That ceiling is too big to save as a draft.')
  const thumb = thumbBytes(body.thumb)
  if (thumb === undefined) return fail(400, 'The picture is not a JPEG.')
  if (countDrafts(db, user.id) >= MAX_DRAFTS) {
    return fail(409, `You have ${MAX_DRAFTS} drafts — delete some to save more.`)
  }

  // The brush and the background are the session's, and kept to its shapes.
  const brush = plain(body.brush) && typeof body.brush.type === 'string' && plain(body.brush.params)
    ? JSON.stringify({ type: body.brush.type.slice(0, 24), params: body.brush.params })
    : null
  const background = /^#[0-9a-f]{6}$/i.test(String(body.background ?? '')) ? body.background : null

  const id = insertDraft(db, user.id, {
    name: cleanName(body.name) || 'Untitled draft',
    doc: text,
    brush,
    background,
    meta: JSON.stringify(metaOf(doc)),
    hash: docHash(doc),
    thumb,
  })
  return { ok: true, draft: listDrafts(db, user.id).find((d) => d.id === id) }
}

/** Newest first. */
export const draftsOf = (db, user) => listDrafts(db, user.id)

export function openDraft(db, user, id) {
  const draft = readDraft(db, user.id, id)
  return draft ? { ok: true, draft } : fail(404, 'No such draft.')
}

export function renameDraft(db, user, id, name) {
  const clean = cleanName(name)
  if (!clean) return fail(400, 'A draft needs a name.')
  if (!renameDraftRow(db, user.id, id, clean)) return fail(404, 'No such draft.')
  return { ok: true, draft: listDrafts(db, user.id).find((d) => d.id === id) }
}

export function deleteDraft(db, user, id) {
  return deleteDraftRow(db, user.id, id) ? { ok: true } : fail(404, 'No such draft.')
}

export const thumbOf = (db, user, id) => draftThumb(db, user.id, id)
