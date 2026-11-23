// The door.
//
// One form that does both jobs, because sign up and log in ask for exactly the
// same two things and a person arriving does not yet know which one they are.
// A link swaps the verb; nothing else about the form changes.
//
// It is deliberately plain. This is not a landing page — it is what stands
// between somebody and the work, so the useful properties are that it says
// what went wrong, does not lose what was typed, and cannot be submitted twice
// by an impatient second click.

import { useState } from 'react'
import { useStore } from '../lib/store.js'
import { logIn, signUp } from '../lib/auth.js'
import { Button, Note } from './bits.jsx'

const MIN_PASSWORD = 8

export default function SignIn() {
  // THE SAME TWO ASSETS THE BAR PICKS BETWEEN. The logo is two colours, one of
  // them a near black that vanishes on the dark theme, so public/brand/ carries
  // a reversed variant with only the dark ink lifted and the brand orange left
  // bit-for-bit. Read from the store rather than assumed light: the theme is
  // not persisted, so a reload does arrive here on the house theme — but
  // signing out without reloading does not, and that door would have had an
  // invisible logo on it.
  const theme = useStore((s) => s.theme)
  const [mode, setMode] = useState('in')      // 'in' | 'up'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const joining = mode === 'up'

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
    // On success App re-renders on the session change and this component goes
    // away — and the product screen comes up over the configurator. Here, and
    // only here: a reload while signed in restores the session through /me and
    // never passes this door, so it goes straight to the configurator, as the
    // user decided ("right after signing in").
    if (!out.ok) setError(out.error)
    else useStore.getState().openLanding('signin')
  }

  const field = 'h-9 w-full rounded-md border border-line bg-surface-2 px-2.5 text-[13px] '
    + 'text-txt outline-none focus:border-accent/60'

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <form onSubmit={submit} className="w-full max-w-[320px] space-y-3.5">
        {/* THE REAL WORDMARK, the one in the top left, rather than the name
            typeset in the app's own font — this is the first thing anybody
            sees of the product and it should be the brand, not an
            approximation of it.

            Bigger than the bar's 16px because there is room and nothing to
            compete with, and stacked over the product name the same way, so
            the door and the bar behind it are recognisably one lockup. Left
            aligned with the fields under it: a centred logo over a
            left-aligned form is two decisions where one will do. */}
        <div className="space-y-2">
          <div className="flex flex-col justify-center gap-[4px]">
            <img
              src={`${import.meta.env.BASE_URL}brand/wordmark${theme === 'dark' ? '-reversed' : ''}.png`}
              alt="UniVicoustic"
              className="h-[22px] w-auto shrink-0 select-none self-start"
              draggable={false}
            />
            <span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.15em] text-txt-3">
              Ceiling Configurator
            </span>
          </div>
          <div className="text-[11px] text-txt-3">
            {joining ? 'Create an account to start laying out ceilings.' : 'Sign in to continue.'}
          </div>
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
