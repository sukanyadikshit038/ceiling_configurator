// Who is signed in, as far as the browser is concerned.
//
// ---------------------------------------------------------------------------
// THE BROWSER DOES NOT DECIDE THIS
// ---------------------------------------------------------------------------
//
// There is no token here and no role written anywhere a script can set. The
// session is an httpOnly cookie the server sets and this code cannot read;
// what this module holds is a COPY of what the server last said, kept so the
// panels have something to render without asking again on every frame.
//
// That distinction is the whole reason the API exists. A role kept in
// localStorage is a role anybody can grant themselves in devtools, so when
// something is finally put behind `admin`, the check that matters will be the
// one on the server — this copy only decides what is worth drawing.
//
// SIGNING IN IS FOR SAVING. The configurator opens for anybody — designing,
// downloading and Copy link need no account — and an account is asked for
// only to keep a draft (lib/drafts.js), when Save draft or Sign in is pressed
// (ui/SignIn.jsx). It was a door in front of the whole app; asked for as "lets
// go with no password login for now", decided with the user as "open, sign in
// to save".

import { API } from './api.js'

const listeners = new Set()

let state = {
  status: 'unknown',   // 'unknown' | 'out' | 'in' — unknown until /me answers
  user: null,          // { id, email, role }
}

let version = 0

/**
 * The snapshot React watches — a counter, not the object.
 *
 * Same reason lib/layouts.js keeps one: useSyncExternalStore compares with
 * Object.is, and a getter that builds a fresh object every call re-renders
 * forever while one that mutates in place never re-renders at all.
 */
export const authVersion = () => version

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const auth = () => state

export const isAdmin = () => state.user?.role === 'admin'

function set(next) {
  state = { ...state, ...next }
  version += 1
  for (const fn of listeners) fn()
}

/**
 * Every call goes through here, so the session cookie is always sent.
 *
 * `credentials: 'same-origin'` is the default for same-origin requests, but it
 * is written out because the API is only same-origin by arrangement — Vite
 * proxies /ceiling/api in development and CloudFront does it in production.
 * The day somebody points this at another host, this line is where the
 * failure is explained rather than where it hides.
 */
async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}/auth/${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  let data = {}
  try { data = await res.json() } catch { /* an empty or broken body is not an account */ }
  return { ok: res.ok, status: res.status, ...data }
}

/**
 * Ask the server who this is. Called once at startup.
 *
 * A 401 is not an error — it is the answer "nobody", and the commonest one.
 * A network failure IS different: the server is not there, and telling
 * somebody they are signed out when the API is simply down sends them to a
 * login form that cannot work either.
 */
export async function loadSession() {
  try {
    const out = await call('me')
    set(out.ok && out.user ? { status: 'in', user: out.user } : { status: 'out', user: null })
    return state.user
  } catch {
    set({ status: 'out', user: null, offline: true })
    return null
  }
}

// `created`: the account is new (server/auth.mjs), so the walkthrough is due.
const enter = (out) => {
  if (out.ok && out.user) { set({ status: 'in', user: out.user }); return { ok: true, created: out.created === true } }
  return { ok: false, error: out.error ?? 'Could not reach the server.' }
}

// THE ADDRESS ALONE: "remove the password from login signup" (server/auth.mjs).
export async function signUp(email) {
  try { return enter(await call('signup', { method: 'POST', body: { email } })) }
  catch { return { ok: false, error: 'Could not reach the server.' } }
}

export async function logIn(email) {
  try { return enter(await call('login', { method: 'POST', body: { email } })) }
  catch { return { ok: false, error: 'Could not reach the server.' } }
}

export async function logOut() {
  try { await call('logout', { method: 'POST' }) } catch { /* going anyway */ }
  // Cleared whatever the server said: a logout that leaves somebody looking at
  // their own email because the request failed is worse than one that is
  // optimistic.
  set({ status: 'out', user: null })
}
