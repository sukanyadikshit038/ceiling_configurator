// ANALYTICS, THE WALL APP'S WAY: "we also have to add the analytics like in
// wall configurator". A port of the wall app's src/lib/analytics.js (see its
// ANALYTICS_HANDOFF_FOR_CEILING.md), so the two apps feed ONE store, one
// dashboard and one Tag Manager container, as decided with the user:
//
//   - THE WALL'S STORE. Events go to the wall's POST /api/events on
//     api.univicoustic.com, which already takes requests from this domain.
//     Each carries `app: "ceiling"` — at the top, which their store keeps once
//     it has an `app` column (until then it is dropped without harm), and in
//     its properties, which it keeps now — and its address is under /ceiling/.
//   - SHARED NAMES. The consent choice, the visitor and the session are the
//     wall app's own localStorage keys, so one banner serves the whole domain
//     and a visitor using both apps is one visitor. The login is NOT shared.
//   - CEILING USER IDS ARE PREFIXED, "ceiling:<id>": the two apps have two
//     account databases, and the wall's store looks an id up in its own.
//   - THE SAME TAG MANAGER PUSH, { event, uv, _clear }, so the wall's GA4 and
//     Brevo tags can take ceiling events too once marketing adds triggers.
//
// Strict opt-in: events wait in memory until the banner is accepted, are sent
// then, and are thrown away on Decline. Analytics never breaks the app: every
// step is wrapped, and nothing waits on it.
//
// OFF UNLESS THE RELEASE BUILD TURNS IT ON. VITE_ANALYTICS=on is set by
// scripts/deploy-app.mjs and nothing else, so development, the test servers
// and `npm run share` never send anything to the live data. VITE_EVENTS_URL
// points it elsewhere (the browser tests' stand-in); VITE_GTM_ID loads Tag
// Manager, again set only by the release build.

export const APP = 'ceiling'
// `?? {}`: the checks (scripts/verify.mjs) import these modules in Node, which
// has no import.meta.env — there it is simply off.
const ENV = import.meta.env ?? {}
const ON = ENV.VITE_ANALYTICS === 'on'
const ENDPOINT = ENV.VITE_EVENTS_URL || 'https://api.univicoustic.com/api/events'
const GTM_ID = ENV.VITE_GTM_ID || ''

// The wall app's names: shared on purpose (see above).
const CONSENT_KEY = 'uv_analytics_consent' // 'granted' | 'denied'
const ANON_ID_KEY = 'uv_anon_id'
const SESSION_ID_KEY = 'uv_session_id'
const SESSION_TS_KEY = 'uv_session_ts'
const SESSION_IDLE_MS = 30 * 60 * 1000 // 30 minutes idle starts a new session

const FLUSH_INTERVAL_MS = 10_000
const FLUSH_BATCH_SIZE = 20
const MAX_BUFFER = 200 // the oldest go first past this
// What a request that outlives its page may carry: browsers hold 64 KB of
// them at once. Kept a little under.
export const KEEPALIVE_MAX = 60 * 1024

/** A ceiling account's id as the shared store sees it. */
export const userKey = (id) => `${APP}:${id}`

let initialized = false
let userId = null
let buffer = []

// ---- small things -----------------------------------------------------------

function uuid() {
  try { if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID() } catch { /* below */ }
  return 'x-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}
function safeGet(key) { try { return localStorage.getItem(key) } catch { return null } }
function safeSet(key, val) { try { localStorage.setItem(key, val) } catch { /* private mode */ } }
function safeRemove(key) { try { localStorage.removeItem(key) } catch { /* nothing to do */ } }

/**
 * The same event onto Tag Manager's dataLayer, as the wall app pushes it.
 * Pushed whatever the consent: the container's own triggers wait for
 * uv_analytics_consent === "granted". `_clear` resets GTM's data model first,
 * so one event's values never ride along on the next.
 */
function pushToDataLayer(eventName, props) {
  try {
    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ event: eventName, uv: props, _clear: true })
  } catch { /* never let analytics break the app */ }
}

function getAnonId() {
  let id = safeGet(ANON_ID_KEY)
  if (!id) { id = uuid(); safeSet(ANON_ID_KEY, id) }
  return id
}

function getSessionId() {
  const last = parseInt(safeGet(SESSION_TS_KEY) || '0', 10)
  const now = Date.now()
  let id = safeGet(SESSION_ID_KEY)
  if (!id || now - last > SESSION_IDLE_MS) { id = uuid(); safeSet(SESSION_ID_KEY, id) }
  safeSet(SESSION_TS_KEY, String(now))
  return id
}

// ---- consent ----------------------------------------------------------------

/** null (not chosen yet) | 'granted' | 'denied' */
export const getConsent = () => safeGet(CONSENT_KEY)
export const hasDecidedConsent = () => getConsent() !== null
export const hasGrantedConsent = () => getConsent() === 'granted'
/** Whether this build sends anything at all — the banner is shown only if so. */
export const analyticsOn = () => ON

/** The banner's answer: kept, and acted on at once. */
export function setConsent(granted) {
  safeSet(CONSENT_KEY, granted ? 'granted' : 'denied')
  if (granted && initialized) scheduleFlush()
  else if (!granted) buffer = [] // Decline: what was waiting is never sent
  // Tag Manager's tags start on THIS page; on later pages it reads the key.
  if (granted) {
    try { window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event: 'uv_consent_granted' }) } catch { /* as above */ }
  }
  try { window.dispatchEvent(new CustomEvent('uv-consent-changed')) } catch { /* no window */ }
}

/** Told of every change of consent, here or (through storage) in another tab. */
export function onConsentChange(handler) {
  const here = () => handler(getConsent())
  const there = (e) => { if (e.key === CONSENT_KEY) handler(getConsent()) }
  window.addEventListener('uv-consent-changed', here)
  window.addEventListener('storage', there)
  return () => { window.removeEventListener('uv-consent-changed', here); window.removeEventListener('storage', there) }
}

// ---- start --------------------------------------------------------------------

/** Once, before the app renders. Safe to call again. */
export function initAnalytics() {
  if (initialized || !ON) return
  initialized = true
  getAnonId()
  getSessionId()
  setInterval(scheduleFlush, FLUSH_INTERVAL_MS)
  // A tab hidden or closed: what is waiting goes at once, in a request that
  // outlives the page (flush, `leaving`).
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow() })
  window.addEventListener('pagehide', flushNow)
}

/**
 * The wall app's Tag Manager container, the standard snippet's way, when the
 * release build names one. Inert until the banner is accepted: its triggers
 * wait for the consent key.
 */
export function loadTagManager(id = GTM_ID) {
  if (!ON || !id || !/^GTM-[A-Z0-9]+$/.test(id)) return false
  try {
    if (document.querySelector(`script[data-gtm="${id}"]`)) return true
    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    const s = document.createElement('script')
    s.async = true
    s.src = `https://www.googletagmanager.com/gtm.js?id=${id}`
    s.dataset.gtm = id
    document.head.appendChild(s)
    return true
  } catch { return false }
}

// ---- tracking -----------------------------------------------------------------

/**
 * The one way an event is recorded. Safe before consent: it waits in memory
 * until the banner is answered.
 */
export function track(eventName, properties = {}) {
  if (!initialized || !eventName) return
  try {
    const props = { app: APP, ...(properties || {}) }
    pushToDataLayer(eventName, props)
    if (buffer.length >= MAX_BUFFER) buffer.shift()
    buffer.push({
      event_name: eventName,
      app: APP,
      anon_id: getAnonId(),
      session_id: getSessionId(),
      user_id: userId || undefined,
      properties: props,
      url: window.location.href,
      client_ts: Date.now(),
    })
    if (buffer.length >= FLUSH_BATCH_SIZE) scheduleFlush()
  } catch { /* never let analytics break the app */ }
}

/**
 * Who this is, once signed in: every later event carries the (prefixed) id,
 * and one `user_identified` gives the store the email, as the wall app's does.
 * Once per page load for the same id and traits.
 */
let lastIdentified = null
export function identify(id, traits = {}) {
  if (!initialized || !id) return
  const key = userKey(id)
  userId = key
  const sig = [key, traits.email, traits.signup_source, traits.signup_campaign].join('|')
  if (lastIdentified === sig) return
  lastIdentified = sig
  track('user_identified', {
    email: traits.email || null,
    user_id: key,
    signup_source: traits.signup_source ?? undefined,
    signup_campaign: traits.signup_campaign ?? undefined,
  })
}

/** Signed out: later events are anonymous, in a new session. */
export function resetAnalytics() {
  userId = null
  lastIdentified = null
  safeRemove(SESSION_ID_KEY)
  safeRemove(SESSION_TS_KEY)
}

// ---- sending ------------------------------------------------------------------

let flushScheduled = false
function scheduleFlush() {
  if (flushScheduled) return
  flushScheduled = true
  // A tick, so events from one moment go in one request.
  Promise.resolve().then(() => { flushScheduled = false; flush() })
}

/** Now: the page is going away. */
export function flushNow() { flush({ leaving: true }) }

const bytes = (s) => { try { return new TextEncoder().encode(s).length } catch { return s.length * 3 } }

/**
 * NO BEACON, unlike the wall app: measured, a page leaving for another site
 * lost its last batch that way. The store is on another host, so a JSON post
 * needs the browser's CORS preflight first, and a beacon carries cookies while
 * these requests carry none — the browser caches the two kinds of preflight
 * apart, so the batches before never warmed the one a beacon needs, and a
 * preflight cannot be waited on by a page that is gone. The last batch is
 * the same fetch as every other — keepalive, no cookies — and so goes
 * straight out on the preflight the earlier ones left (the store allows it
 * ten minutes).
 *
 * keepalive is what lets it outlive the page; browsers hold 64 KB of such
 * requests. A batch bigger than that is rare: a page that is staying sends it
 * as an ordinary request, one that is going sends the newest that fit.
 */
function flush({ leaving = false } = {}) {
  if (!initialized || !hasGrantedConsent() || !buffer.length) return
  let events = buffer
  buffer = []
  let payload = JSON.stringify({ events })
  let keepalive = true
  if (bytes(payload) > KEEPALIVE_MAX) {
    if (!leaving) keepalive = false
    else {
      while (events.length > 1 && bytes(payload) > KEEPALIVE_MAX) {
        events = events.slice(Math.ceil(events.length / 4))
        payload = JSON.stringify({ events })
      }
    }
  }
  try {
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive,
      credentials: 'omit',
    }).then((res) => {
      // The store answers 204 whatever it made of them; anything else (a
      // proxy's error page) is tried again with the next batch.
      if (!res.ok) buffer = events.concat(buffer).slice(-MAX_BUFFER)
    }, () => { buffer = events.concat(buffer).slice(-MAX_BUFFER) })
  } catch { buffer = events.concat(buffer).slice(-MAX_BUFFER) }
}
