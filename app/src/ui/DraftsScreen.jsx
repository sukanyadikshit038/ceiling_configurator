// The drafts screen: the product screen's, with your drafts for cards.
//
// Asked for: "after clicking drafts the screen will change to as how the
// landing page product selector is, there will be photos (bottom view) of our
// drafts". So the same full-window screen over the configurator — the same
// lockup, the same cards three to a row lifting on hover — each card a draft's
// picture from below (lib/drafts.js), its name, what is on it and when it was
// saved. ProductLanding puts it up in its own place when `landing` is
// 'drafts', so App's rules for that screen — the configurator inert behind it,
// no shortcut reaching the ceiling — hold here unchanged.
//
// Unlike the product screen it can be left without choosing: Back, or Escape —
// to the ceiling, or to the product screen when it was opened from there.
// The account button is top right, as on the product screen and the bar.
//
// A card OPENS its draft: the whole ceiling put back, replacing the one on
// screen, as decided with the user. Asked first when the one on screen is not
// a draft already (isSaved), and either way Ctrl+Z brings it back.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useStore } from '../lib/store.js'
import { auth, subscribe as subscribeAuth, authVersion } from '../lib/auth.js'
import { Account } from './TopBar.jsx'
import { trackEvent } from '../lib/tracking.js'
import { groupedMm } from '../lib/units.js'
import {
  deleteDraft, draftsState, draftsVersion, fetchDraft, isSaved, loadDrafts, markOpened,
  productNames, renameDraft, subscribe, thumbUrl,
} from '../lib/drafts.js'

const savedAt = (iso) => new Date(iso).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

/** What is on it: the products, how many sets, and the ceiling's size. */
function detailOf(d) {
  const parts = [productNames(d.products).join(' + '), `${d.sets} set${d.sets === 1 ? '' : 's'}`]
  // In millimetres, as every length in the app is.
  if (d.width && d.length) parts.push(`${groupedMm(d.width)} × ${groupedMm(d.length)} mm`)
  return parts.filter(Boolean).join(' · ')
}

const small = 'h-7 rounded-md border px-2.5 text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'
const quiet = `${small} border-line bg-surface text-txt-2 hover:border-accent hover:text-accent`
const loud = `${small} border-accent bg-accent text-on-accent hover:opacity-90`

function Card({ draft, opening, onOpen }) {
  const [gone, setGone] = useState(false)
  const [naming, setNaming] = useState(null) // the name being typed, or null
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const rename = async () => {
    const name = naming?.trim()
    if (!name || name === draft.name) { setNaming(null); return }
    setBusy(true)
    const out = await renameDraft(draft.id, name)
    setBusy(false)
    if (out.ok) { setNaming(null); setError(null) } else setError(out.error)
  }
  const remove = async () => {
    setBusy(true)
    const out = await deleteDraft(draft.id)
    // Gone from the list on success, and this card with it.
    if (!out.ok) { setBusy(false); setDeleting(false); setError(out.error) }
  }

  return (
    <div
      data-draft-card-wrap
      // Lifts as a product card does: on hover, and while anything in it has
      // the keyboard's focus.
      className="group relative w-full transition-transform duration-300 ease-out
                 hover:-translate-y-2 focus-within:-translate-y-2
                 sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]"
    >
      <button
        type="button"
        data-draft-card={draft.id}
        onClick={onOpen}
        disabled={!!opening}
        title={`Open “${draft.name}”`}
        className="flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-sm
                   transition-[box-shadow,border-color] duration-300 ease-out
                   group-hover:border-accent/60 group-hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.35)]
                   focus-visible:border-accent focus-visible:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.35)] focus-visible:outline-none
                   disabled:cursor-wait"
      >
        {/* The ceiling from straight below, whole: contained, not cropped to
            the card, because the sets at its edges are part of the design. */}
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-fill">
          {draft.hasThumb && !gone ? (
            <img
              data-draft-shot
              src={thumbUrl(draft.id)}
              alt={`${draft.name}, from below`}
              loading="lazy"
              draggable={false}
              onError={() => setGone(true)}
              className="absolute inset-0 h-full w-full select-none object-contain transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center px-6 text-center text-[12px] text-txt-3">
              {productNames(draft.products).join(' + ') || 'No picture'}
            </span>
          )}
          {opening === draft.id && (
            <span className="absolute inset-0 flex items-center justify-center bg-surface/70 text-[12px] font-medium text-txt">
              Opening…
            </span>
          )}
        </div>
        <div className="flex items-end justify-between gap-2 px-4 pb-3.5 pt-3">
          <div className="min-w-0">
            <div data-draft-name-label className="truncate font-display text-[15px] font-semibold text-txt">{draft.name}</div>
            <div className="mt-0.5 truncate text-[11px] text-txt-3">{detailOf(draft)}</div>
            <div className="mt-0.5 truncate text-[11px] text-txt-3">Saved {savedAt(draft.savedAt)}</div>
          </div>
          <span aria-hidden="true" className="shrink-0 text-[15px] text-txt-3 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-accent">
            &rarr;
          </span>
        </div>
      </button>

      {/* Rename and delete, over the picture's corner — beside the card's
          button rather than in it, which a button inside a button cannot be. */}
      {!naming && !deleting && (
        <div className="absolute right-2.5 top-2.5 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <button type="button" data-draft-rename={draft.id} onClick={() => setNaming(draft.name)} className={quiet} title="Rename">
            Rename
          </button>
          <button
            type="button"
            data-draft-delete={draft.id}
            onClick={() => setDeleting(true)}
            className={`${small} border-line bg-surface text-txt-2 hover:border-danger hover:text-danger`}
            title="Delete"
          >
            Delete
          </button>
        </div>
      )}

      {deleting && (
        <div
          role="alertdialog"
          aria-label={`Delete “${draft.name}”?`}
          // Inside the card's border, over its picture.
          className="absolute inset-x-px top-px flex aspect-[16/9] flex-col items-center justify-center gap-3 rounded-t-[15px] bg-surface/95 px-6 text-center"
        >
          <div className="text-[13px] text-txt">Delete “{draft.name}”? This cannot be undone.</div>
          <div className="flex gap-2">
            <button type="button" autoFocus className={quiet} disabled={busy} onClick={() => setDeleting(false)}>Keep it</button>
            <button
              type="button"
              data-draft-delete-yes={draft.id}
              disabled={busy}
              onClick={remove}
              className={`${small} border-danger bg-danger/10 text-danger hover:bg-danger/20`}
            >
              {busy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      )}

      {naming !== null && (
        <form
          data-draft-rename-form
          onSubmit={(e) => { e.preventDefault(); rename() }}
          className="absolute inset-x-px bottom-px flex items-center gap-1.5 rounded-b-[15px] border-t border-line-soft bg-surface px-3 py-3"
        >
          <input
            autoFocus
            aria-label="Draft name"
            data-draft-rename-input
            value={naming}
            maxLength={80}
            disabled={busy}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null) } }}
            className="h-7 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2 text-[12px] text-txt outline-none focus:border-accent/60"
          />
          <button type="button" className={quiet} disabled={busy} onClick={() => setNaming(null)}>Cancel</button>
          <button type="submit" className={loud} disabled={busy || !naming.trim()}>Save</button>
        </form>
      )}

      {error && (
        <div role="alert" className="absolute inset-x-3 top-3 rounded-md bg-surface/95 px-2 py-1 text-[11px] text-danger shadow-sm">
          {error}
        </div>
      )}
    </div>
  )
}

export default function DraftsScreen() {
  const theme = useStore((s) => s.theme)
  // Back where it came from — see openDrafts.
  const leave = useStore((s) => s.closeDrafts)
  const back = useStore((s) => s.draftsBack)
  useSyncExternalStore(subscribeAuth, authVersion, authVersion)
  const me = auth().user
  useSyncExternalStore(subscribe, draftsVersion, draftsVersion)
  const { status, list, error } = draftsState()
  // The draft waiting on "replace the ceiling on screen?", the one being
  // fetched, and anything that went wrong opening one.
  const [ask, setAsk] = useState(null)
  const [opening, setOpening] = useState(null)
  const [problem, setProblem] = useState(null)
  const askRef = useRef(null)
  askRef.current = ask

  // Asked again every time the screen comes up: a draft saved on another
  // machine since is on the list.
  useEffect(() => { loadDrafts() }, [])

  // Escape goes back — or, with the question up, takes the question away.
  // Heard here because App's own shortcuts stand down while this is up.
  useEffect(() => {
    const key = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (askRef.current) setAsk(null)
      else leave()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [leave])

  const open = async (draft, sure = false) => {
    setProblem(null)
    if (!sure && !(await isSaved(useStore.getState().toJSON()))) { setAsk(draft); return }
    setAsk(null)
    setOpening(draft.id)
    const out = await fetchDraft(draft.id)
    if (!out.ok) {
      setOpening(null)
      setProblem(`Could not open “${draft.name}”: ${out.error}`)
      return
    }
    try {
      const { loaded, dropped } = useStore.getState().openDraft(out.draft)
      markOpened(useStore.getState().toJSON())
      trackEvent('draft_opened', { sets: loaded, dropped })
      useStore.getState().sayInBar(dropped
        ? `Opened “${draft.name}”: ${loaded} set(s); ${dropped} no longer fit this ceiling · Ctrl+Z goes back`
        : `Opened “${draft.name}” · Ctrl+Z goes back`)
    } catch (err) {
      // A draft this build cannot read: fromJSON says why, and the ceiling on
      // screen is left as it was.
      setOpening(null)
      setProblem(`Could not open “${draft.name}”: ${err.message}`)
    }
  }

  return (
    <div
      data-drafts-screen
      role="dialog"
      aria-modal="true"
      aria-labelledby="drafts-title"
      className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-bg"
    >
      <header className="flex h-14 shrink-0 items-center border-b border-line-soft px-4">
        {/* The same lockup as the product screen's, and the bar's. */}
        <div className="flex flex-col justify-center gap-[3px]">
          <img
            src={`${import.meta.env.BASE_URL}brand/wordmark${theme === 'dark' ? '-reversed' : ''}.png`}
            alt="UniVicoustic"
            className="h-[16px] w-auto select-none"
            draggable={false}
          />
          <span className="whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.15em] text-txt-3">
            Ceiling Configurator
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          <button type="button" data-drafts-back onClick={leave} className={quiet}>
            &larr; {back ? 'Back to the products' : 'Back to the ceiling'}
          </button>
          {me && <Account me={me} />}
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center px-6 py-10">
        <h1 id="drafts-title" className="text-center font-display text-[26px] font-semibold text-txt">Your drafts</h1>
        <p className="mt-1.5 max-w-[560px] text-center text-[13px] text-txt-3">
          Open one to carry on where you left off. It replaces the ceiling you are on, and Ctrl+Z brings that back.
          Save a new one with Save draft in the top bar.
        </p>

        {problem && <div role="alert" data-drafts-problem className="mt-5 text-[12px] text-danger">{problem}</div>}

        {status === 'error' ? (
          <div data-drafts-error className="mt-12 flex flex-col items-center gap-3 text-center">
            <div className="text-[13px] text-txt-2">Could not load your drafts. {error}</div>
            <button type="button" className={quiet} onClick={() => loadDrafts()}>Try again</button>
          </div>
        ) : !list.length && status !== 'ready' ? (
          <div data-drafts-loading className="mt-12 text-[13px] text-txt-3">Loading your drafts…</div>
        ) : !list.length ? (
          <div data-drafts-empty className="mt-12 flex max-w-[420px] flex-col items-center gap-2 text-center">
            <div className="font-display text-[16px] font-semibold text-txt">No drafts yet</div>
            <div className="text-[13px] text-txt-3">
              Lay out a ceiling, then press Save draft in the top bar. It will be here, on any computer you sign in on.
            </div>
            <button type="button" className={`${quiet} mt-2`} onClick={leave}>{back ? 'Back to the products' : 'Back to the ceiling'}</button>
          </div>
        ) : (
          // Three to a row, as the product cards are.
          <div data-drafts-cards className="mt-9 flex w-full max-w-[1180px] flex-wrap justify-center gap-5">
            {list.map((d) => <Card key={d.id} draft={d} opening={opening} onOpen={() => open(d)} />)}
          </div>
        )}
      </main>

      {ask && (
        <div className="fixed inset-0 z-[61] flex items-center justify-center bg-bg/70 px-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setAsk(null) }}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="draft-ask-title"
            data-draft-ask
            className="w-full max-w-[400px] rounded-xl border border-line bg-surface-2 p-5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.6)]"
          >
            <div id="draft-ask-title" className="font-display text-[15px] font-semibold text-txt">Open “{ask.name}”?</div>
            <p className="mt-2 text-[13px] text-txt-2">
              The ceiling you are working on is not saved as a draft. Opening this one replaces it — Ctrl+Z brings it back.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={quiet} onClick={() => setAsk(null)}>Cancel</button>
              <button type="button" autoFocus data-draft-ask-yes className={loud} onClick={() => open(ask, true)}>Open draft</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
