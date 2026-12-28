// The accounts, on disk.
//
// ---------------------------------------------------------------------------
// WHY node:sqlite AND NOT A DEPENDENCY
// ---------------------------------------------------------------------------
//
// The app has six runtime dependencies and every one of them draws pixels.
// SQLite ships inside Node now, so a users table costs nothing to install and
// nothing to build — better-sqlite3 is a native module that compiles on every
// machine that checks this out, which is a toolchain requirement for a table
// with two columns in it.
//
// IT IS AN EXPERIMENTAL API and says so on every start. That is the real cost
// here, and it is why every statement lives in this one file: swapping to
// better-sqlite3 is a rewrite of this module and nothing else.
//
// ---------------------------------------------------------------------------
// WHAT IS STORED
// ---------------------------------------------------------------------------
//
// An email, a scrypt string, a role, and the sessions that are currently
// signed in. No password ever reaches this file in the clear — see
// passwords.mjs.
//
// And DRAFTS: ceilings an account saved to open again later — see drafts.mjs.
// On the server rather than in the browser, as decided with the user, so a
// draft follows its owner to any machine and survives clearing site data.
// Admins' saved layouts still live in the browser; they are a different thing
// (a layout dropped into whatever ceiling is open, not a ceiling put back).

import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Accounts that are admin whatever they signed up as.
 *
 * A LIST RATHER THAN A FLAG SOMEBODY SETS. The first admin has to come from
 * somewhere, and "whoever registers first" is a race anybody outside can win.
 * Applied on sign-up AND on every start, so the address is an admin whether it
 * registers tomorrow or registered before this list existed.
 */
export const ADMIN_EMAILS = ['varun.s@united-group.in']

export const ROLES = ['admin', 'user']

/** One way in for an address, so a stray capital cannot make a second account. */
export const normaliseEmail = (email) => String(email ?? '').trim().toLowerCase()

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY,
    email      TEXT NOT NULL UNIQUE,
    password   TEXT NOT NULL,
    role       TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    -- where the account came from: see SIGNUP_FIELDS
    signup_source TEXT, signup_medium TEXT, signup_campaign TEXT, signup_content TEXT,
    signup_landing_url TEXT, signup_referrer TEXT, signup_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

  -- doc, brush and meta are JSON; thumb is the JPEG's own bytes.
  CREATE TABLE IF NOT EXISTS drafts (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    doc        TEXT NOT NULL,
    brush      TEXT,
    background TEXT,
    meta       TEXT NOT NULL,
    hash       TEXT NOT NULL,
    thumb      BLOB,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS drafts_user ON drafts(user_id, created_at);
`

export function openDb(file = path.join('server', 'data', 'univ.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(SCHEMA)
  addSignupColumns(db)
  promoteAdmins(db)
  return db
}

// ---------------------------------------------------------------------------
// where an account came from
// ---------------------------------------------------------------------------
//
// THE WALL APP'S FIRST-TOUCH RECORD, kept on the account as the wall app keeps
// it (its auth.py): the campaign or referrer that brought this browser first
// (app/src/lib/attribution), sent with the sign-up. On the ACCOUNT so it is
// right on every device after, and set ONCE: a returning address keeps the
// source it was created with. The same column names as the wall's users table,
// so the two read alike in a report.

/** The record's keys, and the column each is kept in. */
export const SIGNUP_FIELDS = Object.freeze({
  source: 'signup_source',
  medium: 'signup_medium',
  campaign: 'signup_campaign',
  content: 'signup_content',
  landing: 'signup_landing_url',
  referrer: 'signup_referrer',
  at: 'signup_at',
})
/** The wall app's limit for one value. */
export const SIGNUP_MAX = 500

/**
 * Only the record's own keys, each trimmed and cut to SIGNUP_MAX; anything
 * else in it is dropped. Every column present, null where there was nothing.
 */
export function cleanSource(raw) {
  const out = Object.fromEntries(Object.values(SIGNUP_FIELDS).map((col) => [col, null]))
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [key, col] of Object.entries(SIGNUP_FIELDS)) {
    const v = raw[key]
    if (v == null || typeof v === 'object') continue
    const s = String(v).trim()
    out[col] = s ? s.slice(0, SIGNUP_MAX) : null
  }
  return out
}

/**
 * The columns, on a database from before them (a new one has them from
 * SCHEMA): ADD COLUMN is cheap in SQLite (the rows are not rewritten), and an
 * older account simply has none.
 */
function addSignupColumns(db) {
  const have = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name))
  for (const col of Object.values(SIGNUP_FIELDS)) {
    if (!have.has(col)) db.exec(`ALTER TABLE users ADD COLUMN ${col} TEXT`)
  }
}

/**
 * Make the named addresses admin, every start.
 *
 * Idempotent on purpose: it is also the repair for an account that signed up
 * before the list named it, and for a role somebody changed by hand.
 */
export function promoteAdmins(db) {
  const stmt = db.prepare("UPDATE users SET role = 'admin' WHERE email = ? AND role != 'admin'")
  let n = 0
  for (const email of ADMIN_EMAILS) n += stmt.run(normaliseEmail(email)).changes
  return n
}

/** The role an address gets when it registers. */
export const roleFor = (email) =>
  (ADMIN_EMAILS.map(normaliseEmail).includes(normaliseEmail(email)) ? 'admin' : 'user')

// ---------------------------------------------------------------------------
// users
// ---------------------------------------------------------------------------

export function findUserByEmail(db, email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(normaliseEmail(email)) ?? null
}

export function findUserById(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(String(id)) ?? null
}

export function createUser(db, { email, password, source = null }) {
  const row = {
    id: randomUUID(),
    email: normaliseEmail(email),
    password,
    role: roleFor(email),
    created_at: new Date().toISOString(),
    ...cleanSource(source),
  }
  const cols = Object.values(SIGNUP_FIELDS)
  db.prepare(
    `INSERT INTO users (id, email, password, role, created_at, ${cols.join(', ')}) VALUES (?, ?, ?, ?, ?, ${cols.map(() => '?').join(', ')})`,
  ).run(row.id, row.email, row.password, row.role, row.created_at, ...cols.map((c) => row[c]))
  return row
}

export const countUsers = (db) => db.prepare('SELECT COUNT(*) AS n FROM users').get().n

// ---------------------------------------------------------------------------
// sessions
// ---------------------------------------------------------------------------

/** A week. Long enough not to be a nuisance, short enough to expire. */
export const SESSION_DAYS = 7

export function createSession(db, userId, token, days = SESSION_DAYS) {
  const now = new Date()
  const expires = new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
  db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(token, userId, now.toISOString(), expires.toISOString())
  return { token, expires }
}

/**
 * The account a token belongs to, or null.
 *
 * EXPIRY IS CHECKED HERE, not left to a sweep: a row that has run out is not a
 * session, whether or not anything has got round to deleting it. The sweep is
 * housekeeping; this is the answer.
 */
export function userForToken(db, token) {
  if (!token) return null
  const row = db.prepare(
    `SELECT u.*, s.expires_at FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token = ?`,
  ).get(String(token))
  if (!row) return null
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    deleteSession(db, token)
    return null
  }
  return row
}

export function deleteSession(db, token) {
  return db.prepare('DELETE FROM sessions WHERE token = ?').run(String(token)).changes
}

/** Drop what has run out. Cheap, and keeps the table from being a log. */
export function sweepSessions(db) {
  return db.prepare('DELETE FROM sessions WHERE expires_at <= ?')
    .run(new Date().toISOString()).changes
}

/** What the browser is allowed to know about an account. Never the password. */
// With where the account came from — its own, so nothing new to its owner —
// for the browser's analytics to name (app/src/lib/auth.js), as the wall's
// user object does.
export const publicUser = (row) =>
  (row ? {
    id: row.id, email: row.email, role: row.role,
    signup_source: row.signup_source ?? null, signup_campaign: row.signup_campaign ?? null,
  } : null)

// ---------------------------------------------------------------------------
// drafts — the rules are in drafts.mjs; these are only the statements
// ---------------------------------------------------------------------------
//
// EVERY ONE IS SCOPED TO ITS OWNER. An id alone never reaches a row: a draft
// somebody else saved is "no such draft", the same answer as one that never
// existed, so guessing ids finds nothing and learns nothing.

/** The list as the drafts screen shows it — never the document or the picture. */
export function listDrafts(db, userId) {
  return db.prepare(
    `SELECT id, name, meta, hash, created_at, thumb IS NOT NULL AS has_thumb
       FROM drafts WHERE user_id = ?
      ORDER BY created_at DESC, rowid DESC`,
  ).all(String(userId)).map(draftSummary)
}

export const countDrafts = (db, userId) =>
  db.prepare('SELECT COUNT(*) AS n FROM drafts WHERE user_id = ?').get(String(userId)).n

export function insertDraft(db, userId, { name, doc, brush, background, meta, hash, thumb }) {
  const row = { id: randomUUID(), created_at: new Date().toISOString() }
  db.prepare(
    `INSERT INTO drafts (id, user_id, name, doc, brush, background, meta, hash, thumb, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(row.id, String(userId), name, doc, brush, background, meta, hash, thumb, row.created_at)
  return row.id
}

/** One draft in full, or null. */
export function readDraft(db, userId, id) {
  const r = db.prepare(
    `SELECT id, name, doc, brush, background, meta, hash, created_at, thumb IS NOT NULL AS has_thumb
       FROM drafts WHERE id = ? AND user_id = ?`,
  ).get(String(id), String(userId))
  if (!r) return null
  return {
    ...draftSummary(r),
    doc: JSON.parse(r.doc),
    brush: r.brush ? JSON.parse(r.brush) : null,
    background: r.background ?? null,
  }
}

/** A draft's picture, as bytes, or null. */
export function draftThumb(db, userId, id) {
  const r = db.prepare('SELECT thumb FROM drafts WHERE id = ? AND user_id = ?')
    .get(String(id), String(userId))
  return r?.thumb ? Buffer.from(r.thumb) : null
}

export function renameDraftRow(db, userId, id, name) {
  return db.prepare('UPDATE drafts SET name = ? WHERE id = ? AND user_id = ?')
    .run(name, String(id), String(userId)).changes
}

export function deleteDraftRow(db, userId, id) {
  return db.prepare('DELETE FROM drafts WHERE id = ? AND user_id = ?')
    .run(String(id), String(userId)).changes
}

const draftSummary = (r) => ({
  id: r.id,
  name: r.name,
  savedAt: r.created_at,
  hash: r.hash,
  hasThumb: !!r.has_thumb,
  ...JSON.parse(r.meta),
})
