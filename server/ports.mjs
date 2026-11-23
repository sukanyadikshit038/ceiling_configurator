// The two port numbers, defined once.
//
// WHAT THIS IS FOR. The API listened on `PORT ?? 5180` and Vite proxied to
// `API_PORT ?? 5180` — two names for one number. A shell with `PORT=5190` in it
// (5190 being Vite's own port) made the API take the web server's port while
// the proxy went on pointing at 5180, and the browser opened the app's URL and
// got `{"error":"no such endpoint"}` from the API. Nothing logged a complaint,
// because from each half's point of view it had done as it was told.
//
// So neither half reads the environment any more. They read this.
//
// `PORT` IS NOT READ, DELIBERATELY. It is the generic name — hosting platforms
// set it, task runners set it, other projects set it, and it survives in a
// shell long after whoever typed it has forgotten. The machine this broke on
// had `PORT=5190` sitting in the environment for something else entirely, and
// there is no reason a ceiling configurator should care. `API_PORT` names this
// server and nothing else, so only someone talking about this server can move
// it. Deployment sets API_PORT; see DEPLOY notes in the README.
export const API_PORT = Number(process.env.API_PORT ?? 5180)

// The dev server's. It lives here rather than only in vite.config.js so that
// one place knows both numbers and can say when they have collided — which is
// the failure above, and which is otherwise diagnosed by reading two configs
// and an environment variable.
export const WEB_PORT = Number(process.env.WEB_PORT ?? 5190)

// The built bundle's preview — `vite preview`, and what `npm run share` puts
// behind a public tunnel (app/scripts/share.mjs). Here for the same reason as
// the other two: one place that knows every port.
export const PREVIEW_PORT = Number(process.env.PREVIEW_PORT ?? 5191)

/** Null when the two can coexist, or a sentence saying why they cannot. */
export function portClash(api = API_PORT, web = WEB_PORT) {
  if (api !== web) return null
  return `The API and the dev server are both set to port ${api}.\n`
    + '        One of them would silently lose, and the app would answer with API JSON.\n'
    + `        Something in this shell is probably setting PORT=${api} — unset it, or\n`
    + '        set API_PORT to something else.'
}
