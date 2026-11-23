// Sign up, sign in, sign out — the decisions, with no HTTP in them.
//
// Split from the server for the same reason lib/ is split from three/ on the
// front end: these are the rules, and rules that need a running socket to
// check are rules nobody checks. Every function here takes the database and
// returns a plain result, so verify.mjs drives them directly.

import { randomBytes } from 'node:crypto'
import { hashPassword, verifyPassword, burnTime, MIN_PASSWORD } from './passwords.mjs'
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

export async function signUp(db, { email, password }) {
  const addr = normaliseEmail(email)
  if (!validEmail(addr)) return fail('That does not look like an email address.')
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    return fail(`Password must be at least ${MIN_PASSWORD} characters.`)
  }
  // SAYS SO PLAINLY. Hiding it is the advice for a login, where the point is
  // not to confirm who has an account — but a sign-up form cannot hide it: the
  // address either gets an account or it does not, and "something went wrong"
  // for a colleague who already registered is a support call, not security.
  if (findUserByEmail(db, addr)) return fail('That email already has an account.')

  const user = createUser(db, { email: addr, password: await hashPassword(password) })
  const token = newToken()
  createSession(db, user.id, token)
  return { ok: true, user: publicUser(user), token }
}

/**
 * ONE ANSWER FOR BOTH FAILURES, and the same work done either way.
 *
 * A different message for "no such account" hands over a list of who has one.
 * The same message with a faster answer hands over the same list to anybody
 * holding a stopwatch — which is what burnTime is for.
 */
export async function logIn(db, { email, password }) {
  const wrong = fail('Email or password is wrong.')
  const addr = normaliseEmail(email)
  const user = findUserByEmail(db, addr)
  if (!user) {
    await burnTime(typeof password === 'string' ? password : '')
    return wrong
  }
  if (!(await verifyPassword(password, user.password))) return wrong

  const token = newToken()
  createSession(db, user.id, token)
  return { ok: true, user: publicUser(user), token }
}

/** Ends THIS session, not every session the account has. */
export function logOut(db, token) {
  return { ok: true, ended: token ? deleteSession(db, token) > 0 : false }
}

/** Who a token is, as the browser is allowed to see them. */
export const whoAmI = (db, token) => publicUser(userForToken(db, token))
