// The API and the dev server, together.
//
// Two processes rather than one: Vite owns the page and the API owns the
// accounts, and running them in one process would mean a change to either
// restarting both. This only starts them and forwards their output, so Ctrl+C
// stops the pair — the thing that is actually annoying to do by hand.

import { spawn } from 'node:child_process'
import path from 'node:path'
import { API_PORT, WEB_PORT, portClash } from '../../server/ports.mjs'

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const app = path.resolve(here, '..')
const root = path.resolve(app, '..')

// SAY IT RATHER THAN LET ONE HALF LOSE. Both halves now read one definition,
// so they agree about where the API is — but they can still be pointed at the
// SAME port, and then whichever binds first wins and the other dies or, worse,
// the browser opens the app's URL and gets API JSON. That is the failure this
// whole file is named after; it should not be diagnosed twice.
const clash = portClash()
if (clash) {
  console.error(`\n  [dev] ${clash}\n`)
  process.exit(1)
}

const kids = []

/**
 * `shell: true` ONLY WHERE IT IS NEEDED, which is npm.
 *
 * On Windows npm is a .cmd and cannot be spawned without a shell. node can, and
 * must not be: with a shell the command string is split on spaces, and
 * `process.execPath` is `C:\Program Files\nodejs\node.exe`. Measured, the
 * whole of what this printed was:
 *
 *   'C:\Program' is not recognized as an internal or external command
 *   [api] exited with 1
 *
 * — so the API never started and the pair went straight back down. An absolute
 * path is an executable we can run directly; a bare name like `npm` is one the
 * shell has to resolve.
 */
const start = (name, cmd, args, cwd) => {
  const shell = process.platform === 'win32' && !path.isAbsolute(cmd)
  const kid = spawn(cmd, args, { cwd, shell, stdio: 'inherit' })
  kid.on('exit', (code) => {
    // If either one falls over the other is useless, so the pair goes down
    // together rather than leaving a dev server talking to nothing.
    if (code !== 0 && code !== null) console.error(`  [${name}] exited with ${code}`)
    stop()
  })
  kids.push(kid)
  return kid
}

let stopping = false
function stop() {
  if (stopping) return
  stopping = true
  for (const k of kids) { try { k.kill() } catch { /* already gone */ } }
  process.exit(0)
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

start('api', process.execPath, ['--no-warnings', path.join(root, 'server', 'index.mjs')], root)
// `dev:web`, NOT `dev` — `dev` is this script now, and calling it here would
// fork bomb a laptop rather than start a dev server.
start('vite', 'npm', ['run', 'dev:web'], app)
