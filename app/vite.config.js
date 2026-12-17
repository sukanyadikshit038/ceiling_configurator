import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// ONE DEFINITION OF BOTH PORTS, shared with the API — see server/ports.mjs.
import { API_PORT, WEB_PORT, PREVIEW_PORT } from '../server/ports.mjs'

// base '/ceiling/' mirrors production (BRIEF §4): the app is served from the
// S3 bucket behind CloudFront's /ceiling/* behavior. Running dev on the same
// base means a wrong asset path shows up here, not after the first deploy.

// THE MODEL MANIFEST IS NOT BUILT HERE ANY MORE. A plugin in this file used to
// rebuild it whenever a model changed, which made the catalogue a property of
// the dev server: production had whatever was baked in at the last frontend
// build, and a new texture needed a redeploy of an app that had not changed.
// The API builds it now and serves it at /api/catalog — see
// server/catalog.mjs, which also watches the folders this plugin did not.

/**
 * A proxy to the API, with an error that says what is wrong.
 *
 * A DEAD API USED TO PRINT A STACK TRACE AND NOTHING ELSE. Four lines of
 * `AggregateError [ECONNREFUSED]` and `internalConnectMultiple`, naming neither
 * the cause nor the cure, while the app showed "Could not reach the server."
 * So: one line that says both, and a JSON 503 the sign-in form can show
 * instead of a body it cannot parse.
 *
 * ONE definition for every prefix, and ONE "said it" shared between them: with
 * the assets behind the API too, a dead API fails a hundred texture requests a
 * second, and the message is worth reading exactly once.
 */
let saidDown = false
function toApi() {
  return {
    target: `http://localhost:${API_PORT}`,
    changeOrigin: false,
    configure: (proxy) => {
      proxy.on('error', (err, _req, res) => {
        const down = err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET'
        if (down && !saidDown) {
          saidDown = true
          console.log(
            `\n  [api] not running on ${API_PORT} — sign-in, the catalogue and every model`
            + '\n        and texture come from it. Start both with:  npm run dev\n',
          )
        }
        if (!down) console.error(`  [api] proxy: ${err.code ?? err.message}`)
        // `res` is a socket on a websocket upgrade, which has no writeHead.
        if (typeof res?.writeHead !== 'function' || res.headersSent) return
        res.writeHead(503, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          error: down
            ? 'The API is not running. Start it with: npm run dev'
            : 'The API could not be reached.',
        }))
      })
    },
  }
}

export default defineConfig({
  base: '/ceiling/',
  plugins: [react()],
  // three's loaders treat these as binary assets, not modules
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.fbx'],
  // host: true binds every interface, not just loopback, so the app is reachable
  // from a phone or another machine on the same network at http://<lan-ip>:5190/ceiling/
  server: {
    port: WEB_PORT,
    strictPort: true,
    host: true,
    // ANY HOST, as asked: "allow everyone to access it". A tunnel's address
    // (*.trycloudflare.com, a new one every time) was refused with "Blocked
    // request. This host is not allowed". The preview takes the same setting.
    allowedHosts: true,
    // See the note above defineConfig: same origin, or the session cookie is
    // neither stored nor sent.
    // SAME ORIGIN BY ARRANGEMENT — the session cookie is httpOnly and
    // SameSite=Lax, so the API has to look like part of this site. Vite does
    // it here; CloudFront does it in production.
    // Both go to the API: /api for accounts and the catalogue, /assets for the
    // model and texture files themselves until they move to their own bucket.
    // /ceiling/api is where the app calls the API (src/lib/api.js), here as in
    // production. /api is the same endpoint, kept for anything still calling it.
    proxy: { '/ceiling/api': toApi(), '/api': toApi(), '/assets': toApi() },
  },
  // A built bundle can be looked at without stopping the dev server, which is
  // the only way to check a change against production output while someone is
  // still working in the app.
  //
  // It proxies /api and /assets as the dev server does — preview.proxy is
  // server.proxy unless said otherwise — so a built bundle signs in and loads
  // models exactly as dev does. That is what `npm run share` relies on.
  preview: { port: PREVIEW_PORT, strictPort: true, host: true },
})
