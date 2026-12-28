// Sign up, sign in, sign out — the decisions, with no HTTP in them.
//
// Split from the server for the same reason lib/ is split from three/ on the
// front end: these are the rules, and rules that need a running socket to
// check are rules nobody checks. Every function here takes the database and
// returns a plain result, so verify.mjs drives them directly.
//
// NO PASSWORD (21 December 2026): "remove the password from login signup". An
// account is its email address, as on the wall configurator's sign-in: typing
// the address signs in as it. NOTHING PROVES THE ADDRESS IS THE VISITOR'S —
// no mail is sent from here — so anybody who knows an address can open that
// account and its drafts. An emailed code is the way to close that, and needs
// a mail service this server does not have. Passwords set before stay in the
// table, unread (passwords.mjs is kept for them); an account made now stores
// none ('').

import { randomBytes } from 'node:crypto'
import {
  createSession, createUser, deleteSession, findUserByEmail,
  normaliseEmail, publicUser, userForToken,
} from './db.mjs'

/**
 * Enough of an address to be worth storing.
 *
 * DELIBERATELY LOOSE. The only test that means anything is whether mail
 * arrives, and there is no mail here yet — a regex that rejects a real address
 * because it has a + in it is a support call, while one that lets a typo
 * through costs nothing we are not already paying.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const validEmail = (email) => EMAIL_RE.test(normaliseEmail(email))

/** 32 bytes of randomness. Not derived from anything about the account. */
export const newToken = () => randomBytes(32).toString('base64url')

const fail = (error) => ({ ok: false, error })

/**
 * An account from an address. `created` says whether it is new: a new one has
 * the walkthrough due (the app marks it).
 *
 * AN ADDRESS THAT HAS ONE ALREADY IS SIGNED IN, not refused. Both forms ask
 * for the same one thing now, and "that email already has an account" would
 * only send them to the other form to type it again.
 */
//
// `signup_source` is where the browser first came from (db.mjs, cleanSource):
// kept on a NEW account only — an address that has one keeps its own.
export async function signUp(db, { email, signup_source: source = null }) {
  const addr = normaliseEmail(email)
  if (!validEmail(addr)) return fail('That does not look like an email address.')
  const had = findUserByEmail(db, addr)
  return start(db, had ?? createUser(db, { email: addr, password: '', source }), !had)
}

/**
 * Signed in as the address, if it has an account.
 *
 * SAID PLAINLY when it has none. With a password, one answer for "no account"
 * and "wrong password" kept the list of accounts private; with only an
 * address, typing it already shows whether it has one (it gets in), so a
 * vaguer message would hide nothing and only confuse.
 */
export async function logIn(db, { email }) {
  const addr = normaliseEmail(email)
  if (!validEmail(addr)) return fail('That does not look like an email address.')
  const user = findUserByEmail(db, addr)
  if (!user) return fail('No account with that email. Create one instead.')
  return start(db, user, false)
}

function start(db, user, created) {
  const token = newToken()
  createSession(db, user.id, token)
  return { ok: true, user: publicUser(user), token, created }
}

/** Ends THIS session, not every session the account has. */
export function logOut(db, token) {
  return { ok: true, ended: token ? deleteSession(db, token) > 0 : false }
}

/** Who a token is, as the browser is allowed to see them. */
export const whoAmI = (db, token) => publicUser(userForToken(db, token))
