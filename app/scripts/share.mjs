// npm run share — the configurator on a public https link, for people who are
// not on this machine.
//
// Asked for as "can u setup a reverse proxy, maybe ngrok". Decided with the
// user: a Cloudflare quick tunnel (no account, no visitor warning page, no
// small data cap — the models are ~750 MB), in front of a PRODUCTION BUILD
// rather than the dev server (one bundle instead of hundreds of modules over
// the tunnel, and the dev server stays private).
//
//   1. build the app (skip with --no-build);
//   2. the API: the one already running (npm run dev) if it answers, else one
//      started here;
//   3. vite preview on PREVIEW_PORT — it proxies /api and /assets as dev does;
//   4. cloudflared, and the link it gives, printed.
//
// Ctrl+C stops what this started, and only that: an API it found running is
// left running.
//
// The link changes every time — a quick tunnel's name is random. Anyone with
// it can sign up and use the configurator, as on any machine that can reach
// the app.

import { spawn } from 'node:child_process'
import path from 'node:path'
import { API_PORT, PREVIEW_PORT } from '../../server/ports.mjs'
import { cloudflaredArgs, cloudflaredCandidates, findCloudflared, shareLink, tunnelUrlFrom } from './share-lib.mjs'

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const app = path.resolve(here, '..')
const root = path.resolve(app, '..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const say = (s) => console.log(`  [share] ${s}`)

const kids = []
let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  for (const k of kids) { try { k.kill() } catch { /* already gone */ } }
  process.exit(code)
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

/**
 * `shell` only for npm, which is a .cmd on Windows — see dev-all.mjs. And then
 * as ONE command line: Node deprecates arguments handed to a shell separately
 * (DEP0190), since they are joined unescaped. These are fixed words, never
 * input, so joining them here says the same thing without the warning.
 */
const run = (cmd, args, opts) => (process.platform === 'win32' && !path.isAbsolute(cmd)
  ? spawn([cmd, ...args].join(' '), { ...opts, shell: true })
  : spawn(cmd, args, opts))

function start(name, cmd, args, cwd, { quiet = false, env = process.env } = {}) {
  const kid = run(cmd, args, { cwd, env, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit' })
  kid.on('exit', (code) => {
    if (stopping) return
    console.error(`  [${name}] stopped${code ? ` (exit ${code})` : ''} — stopping the share`)
    stop(1)
  })
  kids.push(kid)
  return kid
}

/** Does anything answer at this URL? Any status at all counts. */
async function answers(url) {
  try { await fetch(url, { signal: AbortSignal.timeout(1500) }); return true } catch { return false }
}

async function waitFor(url, what, seconds = 60) {
  for (let i = 0; i < seconds * 2; i++) {
    if (await answers(url)) return true
    await sleep(500)
  }
  console.error(`  [share] ${what} did not answer at ${url} within ${seconds} s`)
  stop(1)
}

// --- cloudflared, before anything is built ----------------------------------------
const cf = findCloudflared()
if (!cf) {
  // Every place looked, by name: "not found" alone sent the first person to
  // see it hunting for a file that was where it should be.
  const looked = cloudflaredCandidates()
  console.error('\n  [share] cloudflared not found. Looked in:')
  for (const p of looked.slice(0, 6)) console.error(`            ${p}`)
  if (looked.length > 6) console.error(`            ... and ${looked.length - 6} more folders on the PATH`)
  console.error('          Put cloudflared.exe in the first of those (github.com/cloudflare/cloudflared/releases),'
    + '\n          or point CLOUDFLARED at it:  $env:CLOUDFLARED = "C:\\path\\to\\cloudflared.exe"\n')
  process.exit(1)
}

// --- 1. the build -------------------------------------------------------------------
if (!process.argv.includes('--no-build')) {
  say('building...')
  const ok = await new Promise((resolve) => {
    const b = run('npm', ['run', 'build'], { cwd: app, stdio: 'inherit' })
    b.on('exit', (code) => resolve(code === 0))
  })
  if (!ok) { console.error('  [share] the build failed — see above'); process.exit(1) }
}

// --- 2. the API -----------------------------------------------------------------------
const api = `http://localhost:${API_PORT}/api/auth/me`
if (await answers(api)) {
  say(`using the API already running on ${API_PORT}`)
} else {
  say(`starting the API on ${API_PORT}`)
  start('api', process.execPath, ['--no-warnings', path.join(root, 'server', 'index.mjs')], root)
  await waitFor(api, 'The API')
}

// --- 3. the preview -----------------------------------------------------------------
const local = `http://localhost:${PREVIEW_PORT}/ceiling/`
if (await answers(local)) {
  console.error(`  [share] something is already on port ${PREVIEW_PORT} — stop it (an old npm run share?) and try again`)
  stop(1)
}
start('preview', 'npm', ['run', 'preview'], app)
await waitFor(local, 'The preview')
say(`the build is served on ${local}`)

// --- 4. the tunnel --------------------------------------------------------------------
say('opening the tunnel...')
const tunnel = start('cloudflared', cf, cloudflaredArgs(PREVIEW_PORT), app, { quiet: true })
let heard = ''
let told = false
const listen = (chunk) => {
  heard += chunk.toString()
  if (told) return
  const url = tunnelUrlFrom(heard)
  if (!url) return
  told = true
  const link = shareLink(url)
  // Plain ASCII: Windows PowerShell 5.1 shows box-drawing characters as junk.
  console.log(`\n  +${'-'.repeat(link.length + 4)}+`)
  console.log(`  |  ${link}  |`)
  console.log(`  +${'-'.repeat(link.length + 4)}+`)
  console.log('  Share that link. It can take a minute to start answering, and it changes')
  console.log('  every time this runs. Ctrl+C to stop sharing.\n')
}
tunnel.stdout.on('data', listen)
tunnel.stderr.on('data', listen)
setTimeout(() => {
  if (!told) console.error(`  [share] no link from cloudflared after 60 s. What it said:\n${heard.slice(-1500)}`)
}, 60000).unref()
