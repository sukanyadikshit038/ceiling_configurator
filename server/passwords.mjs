// Turning a password into something safe to store.
//
// NOT USED SINCE 21 DECEMBER 2026: sign-in takes an email alone ("remove the
// password from login signup", auth.mjs). Kept for the hashes already in the
// users table, should passwords come back.
//
// ---------------------------------------------------------------------------
// WHY SCRYPT AND NOT A HASH
// ---------------------------------------------------------------------------
//
// SHA-256 of a password is not a password hash. A GPU does billions of those a
// second, so a stolen table is a stolen list of passwords — the hashing buys
// hours, not years. scrypt is a KEY DERIVATION FUNCTION: deliberately slow and
// deliberately memory-hungry, so the attacker's parallelism is the thing that
// costs, not the arithmetic.
//
// It is in node:crypto, so there is nothing to install and nothing here is
// invented. The rule this file exists to keep is that NOTHING about the
// hashing is written by hand — this is parameters and encoding around a
// primitive somebody else got right.
//
// ---------------------------------------------------------------------------
// THE PARAMETERS
// ---------------------------------------------------------------------------
//
// N = 2^15, r = 8, p = 1 is about 32 MB and ~100 ms per hash on this machine.
// That is slow enough to make a stolen table expensive and fast enough that a
// login does not feel like one. They are STORED WITH THE HASH rather than
// assumed, so raising them later does not invalidate every existing password:
// an old hash still verifies under the parameters it was made with.

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)

const N = 2 ** 15
const R = 8
const P = 1
const KEY_LEN = 64
const SALT_LEN = 16

// scrypt refuses to run when N * r * 128 exceeds maxmem, and the default is
// 32 MB — exactly what these parameters need, so it sits on the line. Asking
// for room rather than discovering the limit in production.
const MAX_MEM = 64 * 1024 * 1024

/** The shortest password this accepts. Length is what actually helps. */
export const MIN_PASSWORD = 8

const b64 = (buf) => buf.toString('base64')
const unb64 = (s) => Buffer.from(s, 'base64')

/**
 * A string safe to put in a database: the parameters, the salt and the hash.
 *
 * `scrypt$N$r$p$salt$hash`, which is self-describing — verify reads what it
 * needs out of it rather than being told separately and getting it wrong.
 */
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw new Error(`password must be at least ${MIN_PASSWORD} characters`)
  }
  const salt = randomBytes(SALT_LEN)
  const key = await derive(password, salt, KEY_LEN, { N, r: R, p: P, maxmem: MAX_MEM })
  return `scrypt$${N}$${R}$${P}$${b64(salt)}$${b64(key)}`
}

/**
 * Does this password make that stored string?
 *
 * TIMING-SAFE, and false rather than throwing for anything malformed: a row
 * whose hash has been corrupted is a login that fails, not a server that
 * stops. Comparing with === would leak how much of the hash matched, one byte
 * at a time, which is a real attack and a free thing to avoid.
 */
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [, n, r, p, salt, hash] = parts
  try {
    const want = unb64(hash)
    const got = await derive(password, unb64(salt), want.length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: MAX_MEM,
    })
    return got.length === want.length && timingSafeEqual(got, want)
  } catch {
    return false
  }
}

/**
 * Work done on a login for an email that does not exist.
 *
 * WITHOUT THIS, THE SERVER ANSWERS FASTER FOR AN UNKNOWN EMAIL than for a real
 * one with the wrong password — which is a way to enumerate who has an account
 * without ever logging in. Saying "email or password is wrong" both times only
 * hides it from somebody who is not holding a stopwatch.
 */
const DUMMY = 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$'
  + 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  + 'AAAAAAAAAAAAAAAAAAAAAAAA'

export const burnTime = (password) => verifyPassword(password, DUMMY)
