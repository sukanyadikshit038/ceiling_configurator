// The API behind CloudFront, on a domain it shares with the wall configurator.
//
// In production the ceiling app lives at configurator.univicoustic.com/ceiling/
// (DEPLOY-CEILING.md, section 1). Three things follow for the API, and they
// are here, apart from index.mjs, so they can be tested without starting a
// server.
//
// ---------------------------------------------------------------------------
// 1. ITS PATH IS /ceiling/api
// ---------------------------------------------------------------------------
//
// On a shared domain a root /api belongs to the whole site, wall app included,
// so the ceiling's API is under /ceiling/ with everything else of the
// ceiling's. CloudFront forwards the path as it is. /api/* stays the same
// endpoint, for anything local still calling it there.
//
// ---------------------------------------------------------------------------
// 2. ONLY CLOUDFRONT GETS IN
// ---------------------------------------------------------------------------
//
// The API server has an address of its own, and anybody who found it could
// talk to the API without passing CloudFront. CloudFront adds X-Origin-Verify
// with a secret only it and this process know (ORIGIN_SECRET); with the
// secret set, a request without it is refused. Unset — local, the test server
// — and nothing is asked.
//
// ---------------------------------------------------------------------------
// 3. WHO IS ON THE OTHER END
// ---------------------------------------------------------------------------
//
// Behind CloudFront every connection comes from one of CloudFront's own
// addresses, so the login throttle would take every visitor for the same one:
// one person guessing passwords would lock out everybody else on that edge.
// CloudFront names the visitor in CloudFront-Viewer-Address, "ip:port". Anybody
// can SEND that header, though, so it is believed only when the secret is set
// — which, by 2, means only when the request came through CloudFront.

import { createHash, timingSafeEqual } from 'node:crypto'

/** The app's path on the shared domain. */
export const PREFIX = '/ceiling'

/** Where the session cookie is sent: the ceiling's pages and API, not the wall app's. */
export const COOKIE_PATH = PREFIX

/** /ceiling/api/x is /api/x. Anything else is left as it is. */
export function apiPath(pathname) {
  return pathname === `${PREFIX}/api` || pathname.startsWith(`${PREFIX}/api/`)
    ? pathname.slice(PREFIX.length)
    : pathname
}

// Hashed first so the two are the same length, which timingSafeEqual needs —
// and so a wrong secret takes as long to refuse as a nearly right one.
const digest = (s) => createHash('sha256').update(String(s)).digest()

/** Whether a request may in: always without a secret, otherwise only with it. */
export function fromCloudFront(headers, secret) {
  if (!secret) return true
  const got = headers['x-origin-verify']
  if (typeof got !== 'string' || !got) return false
  return timingSafeEqual(digest(got), digest(secret))
}

/**
 * The visitor's address, for the login throttle.
 *
 * CloudFront's word for it only with the secret set (see 3 above); the
 * connection's own address otherwise. The port comes off the LAST colon, so
 * an IPv6 address — all colons — keeps its own.
 */
export function clientIp(req, secret) {
  const viewer = secret ? req.headers?.['cloudfront-viewer-address'] : null
  if (typeof viewer === 'string' && viewer) {
    const i = viewer.lastIndexOf(':')
    return i > 0 ? viewer.slice(0, i) : viewer
  }
  return req.socket?.remoteAddress ?? 'unknown'
}
