// npm run deploy — a release of the app to S3 (DEPLOY-CEILING.md, 7.1).
//
//   npm run deploy           build, then a dry run of the uploads
//   npm run deploy -- --go   build, upload, and clear CloudFront's copy of
//                            index.html so the release shows at once
//
// The build looks for the models and textures at /ceiling/files
// (VITE_ASSET_BASE), where npm run upload-files puts them. Three uploads,
// each with its own cache:
//   ceiling/assets/      the hashed JavaScript and CSS: a year, immutable —
//                        a name never changes contents
//   ceiling/ (the rest)  the logo, favicon and so on: a day
//   ceiling/index.html   no-cache, so a release reaches everybody at once
//   home/                the chooser at the domain's root (repo home/), no-cache
//
// NEVER --delete: the models live under ceiling/files/ in the same bucket, so
// a sync of ceiling/ with --delete would remove every one of them. And a tab
// opened before a release still asks for that release's JavaScript files.
//
// CEILING_BUCKET (univicoustic-ceiling by default) and CEILING_DISTRIBUTION_ID
// (the existing distribution; without it the cache is not cleared, and
// index.html is picked up within a second anyway, CloudFront's minimum).
// AWS credentials are the AWS CLI's own; AWS_PROFILE picks a profile.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Its own folder, not dist/: npm run share serves dist/ for local
// development, and a release build looks for the files somewhere else.
const dist = path.join(app, 'dist-release')
const BUCKET = process.env.CEILING_BUCKET || 'univicoustic-ceiling'
const DISTRIBUTION = process.env.CEILING_DISTRIBUTION_ID || ''
const ASSET_BASE = '/ceiling/files'
// ANALYTICS, in the release build and nowhere else (src/lib/analytics): the
// wall app's events store. Development, the test servers and `npm run share`
// build without it, so they never send to the live data.
//
// TAG MANAGER OFF FOR NOW — "events only", decided with the user and the wall
// side (28 December 2026). The ceiling's events share the wall's names, so the
// wall's existing GTM tags would fire for them from day one: wall-worded Brevo
// follow-ups to ceiling users, ceiling emails into Brevo. Once marketing has
// added a "uv.app is not ceiling" condition to the wall-only tags, set GTM_ID
// to the wall's container, 'GTM-MKPS77QV' (public: it is in every page that
// loads it), and deploy.
const GTM_ID = ''
const ANALYTICS = { VITE_ANALYTICS: 'on', ...(GTM_ID ? { VITE_GTM_ID: GTM_ID } : {}) }
const go = process.argv.includes('--go')
const say = (s) => console.log(`  [deploy] ${s}`)

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.error) throw new Error(cmd === 'aws' ? 'the AWS CLI is not installed, or not on the PATH' : r.error.message)
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 2).join(' ')} failed (exit ${r.status})`)
}
const aws = (...args) => run('aws', go ? args : [...args, '--dryrun'])

try {
  // Vite's own script, run by this node: no shell, so nothing to quote.
  say(`building with VITE_ASSET_BASE=${ASSET_BASE}, analytics on, Tag Manager ${GTM_ID || 'off'}`)
  run(process.execPath, [path.join(app, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], {
    cwd: app,
    env: { ...process.env, VITE_ASSET_BASE: ASSET_BASE, ...ANALYTICS },
  })
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('the build wrote no index.html')

  const to = `s3://${BUCKET}/ceiling`
  say(go ? `uploading to ${to}` : `dry run — nothing is uploaded. Upload with: npm run deploy -- --go`)
  aws('s3', 'sync', path.join(dist, 'assets'), `${to}/assets`,
    '--cache-control', 'public, max-age=31536000, immutable')
  aws('s3', 'sync', dist, to,
    '--exclude', 'assets/*', '--exclude', 'index.html', '--exclude', 'files/*',
    '--cache-control', 'public, max-age=86400')
  aws('s3', 'cp', path.join(dist, 'index.html'), `${to}/index.html`,
    '--cache-control', 'no-cache', '--content-type', 'text/html; charset=utf-8')

  // THE CHOOSER at the domain's root (home/: DEPLOY-CEILING.md, 14), with the
  // robots.txt, sitemap and Google verification it serves there. A few small
  // files, never cached, so a change shows at once. Not the build scripts.
  aws('s3', 'sync', path.join(app, '..', 'home'), `s3://${BUCKET}/home`,
    '--exclude', '*.mjs', '--cache-control', 'no-cache')

  if (!DISTRIBUTION) say('CEILING_DISTRIBUTION_ID is not set: CloudFront\'s cache is not cleared')
  else if (!go) say(`would clear /ceiling/ and /ceiling/index.html on ${DISTRIBUTION}`)
  else run('aws', ['cloudfront', 'create-invalidation', '--distribution-id', DISTRIBUTION,
    '--paths', '/ceiling/', '/ceiling/index.html', '--output', 'text', '--query', 'Invalidation.Id'])
  say(go ? 'released.' : 'dry run done.')
} catch (e) {
  console.error(`  [deploy] ${e.message}`)
  process.exit(1)
}
