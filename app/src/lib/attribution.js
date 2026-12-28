// WHERE A VISITOR FIRST CAME FROM — the wall app's src/lib/attribution.js,
// with the same key, `uv_src`, shared across the domain as decided: the first
// touch on either app (or on the chooser at /, which records it the same way)
// counts for both. Sent with a sign-up and kept on the account (server/
// auth.mjs), so it is right on every device after that.
//
//   - A campaign link (utm_source or utm_campaign) ALWAYS wins, even over
//     something stored: it is what marketing needs a sign-up credited to.
//   - Otherwise only the first visit is recorded, from the referrer: none or
//     this site → direct; any *.univicoustic.com → website; else referral.
//
// Read before the app renders. Stored only in this browser; nothing is sent
// until somebody signs up.

const SRC_KEY = 'uv_src'

function safeGet(key) { try { return localStorage.getItem(key) } catch { return null } }
function safeSet(key, val) { try { localStorage.setItem(key, val) } catch { /* private mode */ } }

export function captureSource() {
  try {
    const q = new URLSearchParams(window.location.search)
    const hasCampaign = q.get('utm_source') || q.get('utm_campaign')
    if (!hasCampaign && safeGet(SRC_KEY)) return
    let payload
    if (hasCampaign) {
      payload = {
        source: q.get('utm_source') || '',
        medium: q.get('utm_medium') || '',
        campaign: q.get('utm_campaign') || '',
        content: q.get('utm_content') || '',
      }
    } else {
      const ref = document.referrer || ''
      let host = ''
      try { host = ref ? new URL(ref).hostname : '' } catch { host = '' }
      const own = !host || host === window.location.hostname
      payload = {
        source: own ? 'direct' : /univicoustic\.com$/.test(host) ? 'website' : 'referral',
        medium: own ? 'none' : 'referral',
        campaign: '',
        content: '',
      }
    }
    safeSet(SRC_KEY, JSON.stringify({
      ...payload,
      // The page, without its fragment: here a fragment is a whole shared
      // ceiling (lib/share), not where anybody came from.
      landing: window.location.href.split('#')[0],
      referrer: document.referrer || '',
      at: new Date().toISOString(),
    }))
  } catch { /* attribution never breaks the app */ }
}

// The account keeps at most this much of each value (server/db.mjs,
// SIGNUP_MAX); cut here too, so a long address can never make a sign-up too
// big for the API to take.
const MAX = 500

/** The stored first touch, or null. */
export function getSource() {
  try {
    const raw = safeGet(SRC_KEY)
    const src = raw ? JSON.parse(raw) : null
    if (!src || typeof src !== 'object') return null
    return Object.fromEntries(Object.entries(src).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, MAX) : v]))
  } catch { return null }
}
