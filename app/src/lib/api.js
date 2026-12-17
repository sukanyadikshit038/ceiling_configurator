// Where the API is: /ceiling/api, under the app's own path.
//
// In production the ceiling app shares configurator.univicoustic.com with the
// wall configurator, and a root /api there belongs to the whole site. So the
// ceiling's API is under /ceiling/ with everything else of the ceiling's
// (DEPLOY-CEILING.md, section 1). Locally Vite proxies the same path to the
// API (vite.config.js), so development and production call one address.
//
// BASE_URL is the app's path, vite.config.js's `base` — '/ceiling/'. Read
// carefully: outside Vite (scripts/verify.mjs imports these modules in Node)
// there is no import.meta.env, and the app's path is still the answer.
const base = String(import.meta.env?.BASE_URL ?? '/ceiling/')

/** The API's base URL, no slash at the end: `${API}/auth/me`. */
export const API = `${base.replace(/\/+$/, '')}/api`
