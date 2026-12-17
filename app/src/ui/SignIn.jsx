// Signing in — THE DOOR to the configurator, and a box over it for saving.
//
// THE DOOR AGAIN: "make it like u HAVE to sign in / sign up to access the
// configurator". Signed out, this is in front of everything (App, `required`):
// no ×, no Escape, no click beside it — the configurator opens once there is
// an account. An account made here marks the walkthrough due, so a new user
// is shown round (lib/walkthrough, markTourDue). What follows is how it was
// before, and is still how it behaves when asked for by Save draft:
//
// It was the door: a page in front of the whole app, which nobody got past
// without an account. Asked for as "lets go with no password login for now"
// and decided with the user as OPEN, SIGN IN TO SAVE: the configurator opens
// for anybody, and this comes up only when an account is needed — Save draft
// pressed while signed out, or Sign in in the bar (store.askSignIn). Signed
// in, it goes away and what asked for it carries on: Save draft opens its
// form as if pressed again.
//
// One form that does both jobs, because sign up and log in ask for exactly the
// same two things and a person arriving does not yet know which one they are.
// A link swaps the verb; nothing else about the form changes.
//
// It is deliberately plain. The useful properties are that it says what went
// wrong, does not lose what was typed, and cannot be submitted twice by an
// impatient second click. Escape, the ×, or a click beside it closes it, and
// the ceiling behind is exactly as it was.

import { useEffect, useState } from 'react'
import { useStore } from '../lib/store.js'
import { logIn, signUp, auth } from '../lib/auth.js'
import { markTourDue } from '../lib/walkthrough.js'
import { Button, Note } from './bits.jsx'

const MIN_PASSWORD = 8

/** `required`: the door — nothing closes it but signing in. */
export default function SignIn({ required = false }) {
  // THE SAME TWO ASSETS THE BAR PICKS BETWEEN. The logo is two colours, one of
  // them a near black that vanishes on the dark theme, so public/brand/ carries
  // a reversed variant with only the dark ink lifted and the brand orange left
  // bit-for-bit. Read from the store rather than assumed light: the theme can
  // be switched before this is opened.
  const theme = useStore((s) => s.theme)
  const ask = useStore((s) => s.signIn)
  const closeBox = useStore((s) => s.closeSignIn)
  // the door does not close: signing in is the only way past it
  const close = required ? () => {} : closeBox
  const [mode, setMode] = useState('in')      // 'in' | 'up'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const joining = mode === 'up'

  // Escape closes — spent here, so nothing behind hears it as well. Not while
  // a request is out: its answer would land in a box that is gone.
  useEffect(() => {
    const key = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (!busy) close()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [busy, close])

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setError(null)
    // Checked here as well as on the server — not INSTEAD of: this one saves a
    // round trip and can point at the field, the server's is the one that
    // decides. See server/auth.mjs.
    if (joining && password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`)
      return
    }
    setBusy(true)
    const out = joining ? await signUp(email, password) : await logIn(email, password)
    setBusy(false)
    if (!out.ok) { setError(out.error); return }
    // A new account: the walkthrough is due, and starts by itself once the
    // configurator is in front of them (App).
    if (joining) markTourDue(auth().user?.id)
    // Signed in: the box goes (the door with it, signed in), and what asked
    // for it carries on.
    const then = ask?.then
    if (ask) closeBox()
    then?.()
  }

  const field = 'h-9 w-full rounded-md border border-line bg-surface-2 px-2.5 text-[13px] '
    + 'text-txt outline-none focus:border-accent/60'

  const why = required
    ? (joining
      ? 'Create an account to use the Ceiling Configurator. Your ceilings are kept in it, to open again later.'
      : 'Sign in to use the Ceiling Configurator.')
    : joining
    ? 'Create an account to save your ceilings and open them again later.'
    : ask?.why === 'save'
      ? 'Sign in to save this ceiling to your drafts.'
      : 'Sign in to save your ceilings and open them again later.'

  return (
    <div
      data-signin-backdrop
      data-signin-door={required ? '' : undefined}
      className={`fixed inset-0 z-[80] flex items-center justify-center px-4 ${required ? 'bg-scrim/60 backdrop-blur-sm' : 'bg-scrim/40'}`}
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) close() }}
    >
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="signin-title"
        data-signin
        className="relative w-full max-w-[340px] space-y-3.5 rounded-xl border border-line bg-surface p-5 shadow-2xl"
      >
        {!required && <button
          type="button"
          onClick={close}
          disabled={busy}
          aria-label="Close"
          title="Close (Esc)"
          className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-md text-[16px]
                     text-txt-3 transition-colors hover:bg-fill hover:text-txt disabled:opacity-40"
        >
          &times;
        </button>}

        {/* THE REAL WORDMARK, the one in the top left, stacked over the product
            name the same way, so the box and the bar behind it are
            recognisably one lockup. */}
        <div className="space-y-2">
          <div className="flex flex-col justify-center gap-[4px]">
            <img
              src={`${import.meta.env.BASE_URL}brand/wordmark${theme === 'dark' ? '-reversed' : ''}.png`}
              alt="UniVicoustic"
              className="h-[20px] w-auto shrink-0 select-none self-start"
              draggable={false}
            />
            <span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.15em] text-txt-3">
              Ceiling Configurator
            </span>
          </div>
          <div id="signin-title" data-signin-why className="text-[12px] text-txt-2">{why}</div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[11px] font-medium text-txt-2">Email</span>
          <input
            type="email" autoComplete="email" required autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)}
            className={field}
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[11px] font-medium text-txt-2">Password</span>
          <input
            type="password"
            // NEW-PASSWORD ON SIGN-UP, so a password manager offers to make one
            // rather than filling in the password for some other site.
            autoComplete={joining ? 'new-password' : 'current-password'}
            required minLength={joining ? MIN_PASSWORD : undefined}
            value={password} onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
          {joining && (
            <span className="mt-1 block text-[11px] text-txt-3">
              At least {MIN_PASSWORD} characters.
            </span>
          )}
        </label>

        {error && <Note tone="warn">{error}</Note>}
        {required && !error && auth().offline && (
          <Note tone="warn">The configurator&apos;s server can&apos;t be reached just now. Try again in a moment.</Note>
        )}

        <Button type="submit" variant="solid" className="h-9 w-full" disabled={busy}>
          {busy ? 'Just a moment…' : joining ? 'Create account' : 'Sign in'}
        </Button>

        {/* The password survives the swap. Somebody who typed one and then
            realised they are new should not have to type it again. */}
        <button
          type="button"
          onClick={() => { setMode(joining ? 'in' : 'up'); setError(null) }}
          className="w-full text-[11px] text-txt-3 hover:text-accent"
        >
          {joining ? 'I already have an account' : 'Create an account'}
        </button>
      </form>
    </div>
  )
}
