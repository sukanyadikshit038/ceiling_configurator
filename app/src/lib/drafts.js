// Drafts — ceilings saved to your account, to open again later.
//
// Asked for: "people can save design, and then apply it again. The drafts
// button will be under the same container when you click your profile and a
// menu opens. After clicking drafts the screen will change to as how the
// landing page product selector is; there will be photos (bottom view) of our
// drafts." Decided with the user:
//   - ON THE SERVER, per account (server/drafts.mjs), so a draft follows its
//     owner to any machine and survives clearing the browser;
//   - saved from the PROFILE MENU only — no button in the bar, no shortcut;
//   - every save is a NEW draft — opening one and saving again keeps both;
//   - opening one REPLACES the whole ceiling — room, zone, obstructions and
//     every set — asking first if what is on screen is not saved, and Ctrl+Z
//     brings it back (fromJSON pushes the undo step).
//
// ---------------------------------------------------------------------------
// NOT THE ADMINS' SAVED LAYOUTS (lib/layouts.js)
// ---------------------------------------------------------------------------
//
// Those are sets dropped into whatever ceiling is open, kept in the browser,
// for admins. A draft is a ceiling put back as it was, for everybody.
//
// The picture is the preset carousel's kind — the sets alone, from straight
// below, shot through the live renderer (lib/presetShots.js) — taken as the
// draft is saved, and bigger, for a card on the drafts screen.

import { PRODUCT_TYPES } from './catalog.js'
import { shownType } from './pebblePresets.js'
import { auth, subscribe as subscribeAuth } from './auth.js'
import { shootOnce } from './presetShots.js'
import { API } from './api.js'

/** A draft's picture along its longer side: a card's, at twice its size. */
export const DRAFT_PX = 640
/**
 * When it is taken. The sets are on screen already, so their models and
 * textures are loaded and the first take is the finished picture; the second
 * is there for one placed a moment before saving, still loading.
 */
export const DRAFT_TIMES = [0, 700]
/** Longer than any take; past it the draft saves without a picture. */
const PICTURE_WAIT_MS = 6000

let state = {
  status: 'idle', // 'idle' — not asked yet | 'loading' | 'ready' | 'error'
  list: [],       // newest first, as the server keeps them
  error: null,
  user: null,     // whose list it is
}
let version = 0
const listeners = new Set()

export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
/** A counter, not the object — see lib/auth.js. */
export const draftsVersion = () => version
export const draftsState = () => state

function set(next) {
  state = { ...state, ...next }
  version += 1
  for (const fn of listeners) fn()
}

// The ceiling as it was last saved or opened here, as JSON. See isSaved.
let base = null

// Somebody else signed in on this tab: their list, not the last one's.
subscribeAuth(() => {
  const id = auth().user?.id ?? null
  if (id === state.user) return
  base = null
  set({ status: 'idle', list: [], error: null, user: id })
})

/** Through here so the cookie is sent and a failure is a message — as lib/auth.js. */
async function call(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${API}/drafts${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    return { ok: false, error: 'Could not reach the server.' }
  }
  let data = {}
  try { data = await res.json() } catch { /* an empty or broken body */ }
  return res.ok ? { ok: true, ...data } : { ok: false, error: data.error ?? `The server said ${res.status}.` }
}

/** The picture a card shows. Kept by the browser for good: a draft never changes. */
export const thumbUrl = (id) => `${API}/drafts/${encodeURIComponent(id)}/thumb`

export async function loadDrafts() {
  set({ status: 'loading', error: null, user: auth().user?.id ?? null })
  const out = await call('')
  if (out.ok) set({ status: 'ready', list: out.drafts ?? [] })
  else set({ status: 'error', error: out.error })
  return out
}

/**
 * The picture for a draft of these sets, or null.
 *
 * Null rather than a failed save when it cannot be taken — no WebGL, a lost
 * context, a canvas that is not there: the ceiling is what is being saved,
 * and a card without its picture still opens it.
 */
export function draftPicture(items, room) {
  return Promise.race([
    shootOnce({ items, room, px: DRAFT_PX, times: DRAFT_TIMES }),
    new Promise((done) => setTimeout(() => done(null), PICTURE_WAIT_MS)),
  ])
}

/** Save a new draft. `ceiling` is { doc, brush, background }, as the session keeps them. */
export async function saveDraft(name, { doc, brush, background }, thumb = null) {
  const out = await call('', {
    method: 'POST',
    body: {
      name,
      doc,
      brush: brush ? { type: brush.type, params: brush.params } : null,
      background: background ?? null,
      thumb,
    },
  })
  if (out.ok) {
    base = JSON.stringify(doc)
    // At the front, where the server lists it. Only into a list already
    // loaded: an unloaded one is fetched whole when the screen opens.
    if (state.status === 'ready') set({ list: [out.draft, ...state.list] })
  }
  return out
}

/** One draft in full — { ...summary, doc, brush, background } — to open. */
export async function fetchDraft(id) {
  return call(`/${encodeURIComponent(id)}`)
}

export async function renameDraft(id, name) {
  const out = await call(`/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } })
  if (out.ok) set({ list: state.list.map((d) => (d.id === id ? out.draft : d)) })
  return out
}

export async function deleteDraft(id) {
  const out = await call(`/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (out.ok) set({ list: state.list.filter((d) => d.id !== id) })
  return out
}

/** What is on screen now is this ceiling, as opened — so it is not unsaved work. */
export const markOpened = (doc) => { base = JSON.stringify(doc) }

/**
 * Whether the ceiling on screen would be lost by opening a draft over it.
 *
 * Saved when it is empty; when it is exactly what was last saved or opened
 * here; or when it is exactly one of the drafts — by its hash, which the
 * server keeps (server/drafts.mjs, docHash), so that holds after a reload too.
 */
export async function isSaved(doc) {
  if (!doc.items?.length) return true
  const text = JSON.stringify(doc)
  if (text === base) return true
  const hash = await sha256(text)
  return !!hash && state.list.some((d) => d.hash === hash)
}

async function sha256(text) {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return null // no SubtleCrypto outside a secure context: asked, to be safe
  }
}

/** The products a draft holds, by name, in the order they were placed. */
export const productNames = (products = []) =>
  products.map((p) => PRODUCT_TYPES[p]?.label ?? p)

/**
 * A name to start from: what is on it and the day — "Clouds + Baffles, 27 Oct"
 * — with a number after it if one is already called that.
 */
export function defaultName(doc, list = state.list, now = new Date()) {
  const types = []
  // As shown: a Fly design is a Fly (shownType).
  for (const it of doc.items ?? []) if (!types.includes(shownType(it))) types.push(shownType(it))
  const names = productNames(types)
  const what = names.length > 2 ? `${names.slice(0, 2).join(' + ')} + ${names.length - 2} more` : names.join(' + ')
  const day = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const want = `${what || 'Ceiling'}, ${day}`
  const taken = new Set(list.map((d) => d.name))
  if (!taken.has(want)) return want
  let n = 2
  while (taken.has(`${want} (${n})`)) n += 1
  return `${want} (${n})`
}
