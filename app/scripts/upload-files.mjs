// npm run upload-files — the models and textures the app loads, to S3.
//
//   npm run upload-files           a dry run: what would go up, checked
//                                  against what should, and what is there
//   npm run upload-files -- --go   upload (aws s3 sync: safe to run again,
//                                  only what changed goes up)
//
// Exactly the files the app loads (DEPLOY-CEILING.md, 7.2) — not the 2.4 GB
// asset folder:
//   models/      the model files the catalogue (models/manifest.json) lists,
//                except rooms/ — the GLB room cannot be picked any more
//   textures/    all of it but textures/pebble/statement_solution/ (sources)
//   previews/, landing_selectors/web/, and the two Colour Core lists
// Left behind: fixed_presets/, helper/, inspiration/, the landing pictures as
// supplied, and the FBX originals beside the GLBs the app loads.
//
// Into s3://<bucket>/ceiling/files/, with a day's cache. The bucket is
// CEILING_BUCKET (univicoustic-ceiling by default), the asset folder the
// API's own (ASSET_DIR). AWS credentials are the AWS CLI's own — a profile
// is picked with AWS_PROFILE; nothing here reads or stores a key.
//
// The catalogue is not uploaded: the API builds it (DEPLOY-CEILING.md, 6.6).

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { ASSET_DIR } from '../../server/paths.mjs'
import { FIGURE_MODEL } from '../src/lib/scaleFigure.js'

export const BUCKET = process.env.CEILING_BUCKET || 'univicoustic-ceiling'
export const PREFIX = 'ceiling/files'
/** A day: the names are not hashed, so a replaced texture reaches everybody by tomorrow. */
export const CACHE = 'public, max-age=86400'

const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
const junk = (r) => /(^|\/)(Thumbs\.db|desktop\.ini)$/i.test(r) || r.endsWith('.md')

/** Every `file` the catalogue names, relative to models/. */
export function catalogueFiles(root = ASSET_DIR) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'models/manifest.json'), 'utf8'))
  const files = new Set()
  JSON.stringify(manifest, (k, v) => { if (k === 'file' && typeof v === 'string') files.add(v); return v })
  return files
}

/** The files to upload, relative to the asset folder, '/'-separated. */
export function wantedFiles(root = ASSET_DIR) {
  const rel = (p) => path.relative(root, p).split(path.sep).join('/')
  const want = new Set()
  for (const f of catalogueFiles(root)) if (!f.startsWith('rooms/')) want.add(`models/${f}`)
  for (const p of walk(path.join(root, 'textures'))) {
    const r = rel(p)
    if (!r.startsWith('textures/pebble/statement_solution/') && !junk(r)) want.add(r)
  }
  for (const dir of ['previews', 'landing_selectors/web']) {
    if (!fs.existsSync(path.join(root, dir))) continue
    for (const p of walk(path.join(root, dir))) { const r = rel(p); if (!junk(r)) want.add(r) }
  }
  for (const f of ['colour-core-textures.json', 'flat-colour-core-ombre-textures.json']) {
    if (fs.existsSync(path.join(root, f))) want.add(f)
  }
  // The person on the floor, for scale (lib/scaleFigure.js): a model the app
  // loads that the catalogue does not list.
  if (fs.existsSync(path.join(root, FIGURE_MODEL))) want.add(FIGURE_MODEL)
  return want
}

/** The sync's filters, in order — in aws s3 sync the later filter wins. */
export function syncFilters(root = ASSET_DIR, want = wantedFiles(root)) {
  const rel = (p) => path.relative(root, p).split(path.sep).join('/')
  // Model files the catalogue does not list (and the catalogue itself): they
  // cannot be told apart by pattern, since many the app loads are FBX too.
  const unlisted = walk(path.join(root, 'models')).map(rel).filter((r) => !want.has(r) && !r.startsWith('models/rooms/'))
  const glob = (s) => s.replace(/[[\]*?]/g, (c) => `[${c}]`)
  return [
    ['--exclude', 'fixed_presets/*'], ['--exclude', 'helper/*'], ['--exclude', 'inspiration/*'],
    ['--exclude', 'models/rooms/*'],
    ['--exclude', 'landing_selectors/*'], ['--include', 'landing_selectors/web/*'],
    ['--exclude', 'textures/pebble/statement_solution/*'],
    ...unlisted.map((r) => ['--exclude', glob(r)]),
    ['--exclude', '*Thumbs.db'], ['--exclude', '*desktop.ini'], ['--exclude', '*.md'],
  ].flat()
}

const mb = (b) => `${(b / 1e6).toFixed(1)} MB`
const env = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }

function inBucket() {
  const r = spawnSync('aws', ['s3api', 'list-objects-v2', '--bucket', BUCKET, '--prefix', `${PREFIX}/`,
    '--query', 'Contents[].[Key,Size]', '--output', 'json'], { encoding: 'utf8', env, maxBuffer: 64 << 20 })
  if (r.error) throw new Error('the AWS CLI is not installed, or not on the PATH')
  if (r.status !== 0) throw new Error(r.stderr.trim())
  return new Map((JSON.parse(r.stdout || 'null') ?? []).map(([k, s]) => [k.slice(PREFIX.length + 1), s]))
}

async function main() {
  const go = process.argv.includes('--go')
  const root = ASSET_DIR
  if (!fs.existsSync(path.join(root, 'models/manifest.json'))) {
    throw new Error(`no catalogue at ${root}/models/manifest.json — is the asset folder there? Start the API once to build it.`)
  }
  const want = wantedFiles(root)
  const size = (r) => fs.statSync(path.join(root, r)).size
  const dest = `s3://${BUCKET}/${PREFIX}`
  const args = ['s3', 'sync', root, dest, ...syncFilters(root, want), '--no-progress', '--cache-control', CACHE]
  console.log(`  ${want.size} files, ${mb([...want].reduce((a, r) => a + size(r), 0))}, to ${dest}`)

  if (!go) {
    const r = spawnSync('aws', [...args, '--dryrun'], { encoding: 'utf8', env, maxBuffer: 64 << 20 })
    if (r.error) throw new Error('the AWS CLI is not installed, or not on the PATH')
    if (r.status !== 0) throw new Error(r.stderr.trim())
    const planned = new Set(r.stdout.split(/\r?\n/).filter((l) => l.startsWith('(dryrun) upload:'))
      .map((l) => l.slice(l.indexOf(`${dest}/`) + dest.length + 1)))
    const there = inBucket()
    const covered = new Set([...planned, ...there.keys()])
    const missing = [...want].filter((r) => !covered.has(r))
    const extra = [...covered].filter((r) => !want.has(r))
    const wrong = [...there].filter(([k, s]) => want.has(k) && size(k) !== s).map(([k]) => k)
    console.log(`  would upload: ${planned.size} files, ${mb([...planned].reduce((a, k) => a + size(k), 0))}; in the bucket already: ${there.size}`)
    const list = (name, xs) => console.log(`  ${name}: ${xs.length}${xs.length ? `\n    ${xs.slice(0, 20).join('\n    ')}` : ''}`)
    list('wanted but neither planned nor there', missing)
    list('planned or there but not wanted', extra)
    list('there at the wrong size', wrong)
    if (missing.length || extra.length || wrong.length) process.exitCode = 1
    else console.log(planned.size ? '  looks right. Upload with: npm run upload-files -- --go' : '  the bucket matches.')
    return
  }

  const t0 = Date.now()
  let n = 0
  await new Promise((done, fail) => {
    const p = spawn('aws', args, { env })
    p.on('error', () => fail(new Error('the AWS CLI is not installed, or not on the PATH')))
    p.stdout.on('data', (d) => {
      for (const line of String(d).split(/\r?\n/)) if (line.startsWith('upload:')) {
        n += 1
        if (n % 25 === 0) console.log(`  ${n} uploaded, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
      }
    })
    p.stderr.on('data', (d) => process.stderr.write(d))
    p.on('close', (code) => (code === 0 ? done() : fail(new Error(`aws exited ${code}`))))
  })
  console.log(`  done: ${n} uploaded in ${((Date.now() - t0) / 1000).toFixed(0)} s. Check with: npm run upload-files`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => { console.error(`  [upload-files] ${e.message}`); process.exit(1) })
}
