// `npm run share`'s decisions, with nothing started — see share.mjs. Split
// out so verify.mjs drives them, as server/auth.mjs is split from the server.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const EXE = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared'

/**
 * Where cloudflared may be, in the order looked:
 *   CLOUDFLARED, if set;
 *   the standalone exe in %LOCALAPPDATA%\cloudflared — where it was put for
 *     this project, no install and no admin prompt. Worked out from the home
 *     folder when LOCALAPPDATA is not in the environment, which a shell
 *     started some other way can lack: the first `npm run share` someone ran
 *     outside these terminals said "not found" for a file that was there;
 *   where its installer puts it;
 *   every folder on the PATH, last.
 * Each place once, so the list a failure prints is the list that was looked at.
 */
export function cloudflaredCandidates(env = process.env, home = os.homedir()) {
  const out = []
  if (env.CLOUDFLARED) out.push(env.CLOUDFLARED)
  const local = env.LOCALAPPDATA || (home ? path.join(home, 'AppData', 'Local') : null)
  if (local) out.push(path.join(local, 'cloudflared', 'cloudflared.exe'))
  for (const pf of [env['ProgramFiles(x86)'], env.ProgramFiles]) {
    if (pf) out.push(path.join(pf, 'cloudflared', 'cloudflared.exe'))
  }
  for (const dir of String(env.PATH ?? env.Path ?? '').split(path.delimiter)) {
    if (dir.trim()) out.push(path.join(dir.trim(), EXE))
  }
  return [...new Set(out)]
}

/** The first candidate that is there, or null. */
export const findCloudflared = (env = process.env, exists = fs.existsSync, home = os.homedir()) =>
  cloudflaredCandidates(env, home).find((p) => exists(p)) ?? null

/**
 * A quick tunnel to the preview: no account, a random trycloudflare.com
 * address. HOST REWRITTEN to localhost: Vite answers only hosts it knows
 * (allowedHosts), and a random tunnel name is not one — rewriting it at the
 * tunnel means no tunnel's name has to be written into vite.config. No
 * auto-update: a tool that replaces itself mid-share is not a quiet one.
 */
export const cloudflaredArgs = (port) => [
  'tunnel', '--no-autoupdate',
  '--url', `http://localhost:${port}`,
  '--http-host-header', `localhost:${port}`,
]

/**
 * The public address in cloudflared's output, or null until it has said it.
 *
 * NOT api.trycloudflare.com: that is the service a quick tunnel is asked for,
 * and cloudflared names it when the asking fails ("failed to request quick
 * Tunnel: Post https://api.trycloudflare.com/tunnel …") — which, taken for the
 * address, would hand out a link to Cloudflare's API instead of an error.
 */
export function tunnelUrlFrom(text) {
  for (const m of String(text ?? '').matchAll(/https:\/\/([a-z0-9-]+)\.trycloudflare\.com/gi)) {
    if (m[1].toLowerCase() !== 'api') return m[0].toLowerCase()
  }
  return null
}

/** The link to hand out: the app is served under /ceiling/, not at the root. */
export const shareLink = (url) => `${String(url).replace(/\/+$/, '')}/ceiling/`
