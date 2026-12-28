// THE CEILING'S EVENTS, on top of lib/analytics (the wall app's pipeline).
//
// Named as the wall app names them wherever the meaning is the same, so a
// funnel reads the same across both apps (the hand-off's decision F):
// configurator_loaded, preview_rendered, save_clicked, download_clicked,
// tech_specs_viewed, reset_clicked, saved_list_opened,
// configuration_abandoned and the user_* events. The ceiling's own are named
// in the same style: product_selected, product_dwell, preset_applied,
// draft_opened, link_copied, view_toggled, walkthrough_started, tips_toggled.
//
// THE SNAPSHOT — the ceiling's version of the wall's configuration snapshot —
// goes on every outcome event (save, download, technical sheet, reset,
// preview_rendered, abandoned), so a report can be cut by product, size or
// finish later. See snapshot().
//
// Everything here is wrapped: analytics never breaks the app. And all of it is
// a no-op in a build without analytics (lib/analytics `analyticsOn`).

import { useStore } from './store.js'
import { bomSummary } from './bom.js'
import { PRODUCT_TYPES } from './catalog.js'
import { encodeConfig, linkFor, URL_BUDGET } from './share.js'
import { draftsState, subscribe as subscribeDrafts } from './drafts.js'
import { auth, subscribe as subscribeAuth } from './auth.js'
import { analyticsOn, flushNow, track } from './analytics.js'

// At most this many lines and codes in a snapshot: enough for any real
// ceiling's order, and a bound on one event's size.
export const SNAPSHOT_CAP = 20
// A visit to a product shorter than this is somebody clicking past it, not a
// visit (the wall app's rule for its categories).
export const DWELL_MIN_MS = 1000

const mm = (m) => (Number.isFinite(m) ? Math.round(m * 1000) : null)
const productName = (type) => PRODUCT_TYPES[type]?.label ?? null

/**
 * What is on the ceiling, as a report can slice it:
 *   product, product_name — the product being placed (the Product list's)
 *   products              — every product on the ceiling
 *   sets, units           — sets placed; units as the materials list counts them
 *   room, ceiling_*_mm    — the room and the ceiling zone, in millimetres
 *   coverage_pct, run_m   — how much of the zone is covered; baffles' run
 *   codes                 — the finish codes, as they would be ordered
 *   lines                 — the materials list: item, finish, code, quantity
 */
export function snapshot(s = useStore.getState()) {
  try {
    const items = s.items ?? []
    const room = s.room()
    const c = room?.ceiling
    const sum = bomSummary(items, room)
    const rows = sum.rows ?? []
    return {
      product: s.brush?.type ?? null,
      product_name: productName(s.brush?.type),
      products: [...new Set(items.map((i) => i.type))],
      sets: items.length,
      units: sum.units,
      room: s.roomId ?? null,
      ceiling_w_mm: c ? mm(c.maxX - c.minX) : null,
      ceiling_l_mm: c ? mm(c.maxZ - c.minZ) : null,
      ceiling_h_mm: c ? mm(c.y) : null,
      coverage_pct: Math.round(sum.coveredPct),
      run_m: sum.hasBaffles ? Math.round(sum.runM * 10) / 10 : null,
      codes: [...new Set(rows.map((r) => r.code).filter(Boolean))].slice(0, SNAPSHOT_CAP),
      lines: rows.slice(0, SNAPSHOT_CAP).map((r) => ({
        item: r.name ?? null, finish: r.finishLabel ?? null, code: r.code ?? null, qty: r.qty,
      })),
    }
  } catch { return {} }
}

/**
 * The link that reopens this ceiling — the wall's `config_url`, for the
 * follow-up emails. None past the link budget (lib/share): a link that long
 * is the kind an email cuts in half.
 */
export async function configUrl() {
  try {
    const url = linkFor(await encodeConfig(useStore.getState().toJSON()))
    return url.length <= URL_BUDGET ? url : null
  } catch { return null }
}

/** An event with the snapshot on it. */
export function trackWithSnapshot(name, props = {}) {
  if (!analyticsOn()) return
  track(name, { ...snapshot(), ...props })
}

/** Download, in one of the menu's formats: png, jpeg, dxf, fbx, skp. */
export function trackDownload(format) {
  if (!analyticsOn()) return
  const shot = snapshot()
  configUrl().then((config_url) => track('download_clicked', { ...shot, format, config_url }))
}

/** The share link, copied. */
export function trackLinkCopied(url) {
  if (!analyticsOn()) return
  track('link_copied', { sets: useStore.getState().items.length, length: url.length, config_url: url.length <= URL_BUDGET ? url : null })
}

/** Anything else, by name. */
export const trackEvent = (name, props) => { if (analyticsOn()) track(name, props) }

// ---- what the store and the page say by themselves ---------------------------

let started = false

/**
 * Once, at boot, after the ceiling is restored and before the first paint.
 * `openedFrom` is how this page started: 'link', 'session' or null.
 */
export function startTracking({ openedFrom = null } = {}) {
  if (started || !analyticsOn()) return
  started = true
  try {
    track('configurator_loaded', { opened_from: openedFrom })

    // PRODUCT DWELL — the wall's category_dwell, for a product: how long the
    // configurator was in front of somebody with this product chosen. The
    // clock runs only while it IS in front: the tab visible, signed in, no
    // product screen over it. Visits under DWELL_MIN_MS are not sent.
    let prev = useStore.getState()
    let product = prev.brush?.type ?? null
    let acc = 0
    let since = null
    const active = () => {
      const s = useStore.getState()
      return document.visibilityState === 'visible' && auth().status === 'in' && !s.landing
    }
    const tick = () => {
      const now = Date.now()
      if (active()) { if (since == null) since = now }
      else if (since != null) { acc += now - since; since = null }
    }
    const endDwell = () => {
      tick()
      const total = acc + (since != null ? Date.now() - since : 0)
      if (product && total >= DWELL_MIN_MS) {
        track('product_dwell', {
          product, product_name: productName(product),
          duration_ms: total, duration_seconds: Math.round(total / 100) / 10,
        })
      }
      acc = 0
      since = active() ? Date.now() : null
    }
    tick()

    useStore.subscribe((s) => {
      try {
        const was = prev
        prev = s
        const to = s.brush?.type ?? null
        if (to !== product) {
          endDwell()
          track('product_selected', { from: product, to, product_name: productName(to) })
          product = to
        }
        // THE CONFIGURATION IS COMPLETE — the wall's preview_rendered: the
        // ceiling goes from nothing on it to something. Once per such change,
        // not on every edit after.
        if (!was.items?.length && s.items?.length) track('preview_rendered', snapshot(s))
        // The drafts screen, with how many drafts were on it — counted once
        // the list has come, since the screen asks for it as it opens.
        if (s.landing === 'drafts' && was.landing !== 'drafts') {
          const told = () => {
            const d = draftsState()
            if (d.status !== 'ready' && d.status !== 'error') return false
            track('saved_list_opened', { count: d.status === 'ready' ? d.list.length : null })
            return true
          }
          if (!told()) { const stop = subscribeDrafts(() => { if (told()) stop() }) }
        }
        if (s.landing !== was.landing) tick()
      } catch { /* never let analytics break the app */ }
    })
    subscribeAuth(tick)
    document.addEventListener('visibilitychange', tick)

    // LEAVING: the last dwell, and — for somebody who reached the
    // configurator — configuration_abandoned with what was on the ceiling.
    // beforeunload where there is one, pagehide where there is not (phones);
    // once either way, then sent at once (lib/analytics flushNow).
    let left = false
    const leave = () => {
      if (left) return
      left = true
      try {
        endDwell()
        if (auth().status === 'in') {
          const shot = snapshot()
          track('configuration_abandoned', { ...shot, config_complete: shot.sets > 0 })
        }
      } catch { /* as above */ }
      flushNow()
    }
    window.addEventListener('beforeunload', leave)
    window.addEventListener('pagehide', leave)
    // Back from the browser's page cache: the same page, carrying on.
    window.addEventListener('pageshow', (e) => { if (e.persisted) { left = false; acc = 0; since = null; tick() } })
  } catch { /* never let analytics break the app */ }
}
