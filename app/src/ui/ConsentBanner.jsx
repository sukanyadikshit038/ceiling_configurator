import { useEffect, useState } from 'react'
import { Button } from './bits.jsx'
import { analyticsOn, hasDecidedConsent, onConsentChange, setConsent } from '../lib/analytics.js'

// The wall app's privacy policy, which covers both configurators.
export const PRIVACY_POLICY_URL = 'https://apac-middleeast.univicoustic.com/privacy-policy'

/**
 * THE COOKIE BANNER — the wall app's, for the same choice: one key,
 * uv_analytics_consent, for the whole domain (lib/analytics), so somebody who
 * answered it on the wall configurator is not asked again here, and the
 * other way round.
 *
 *   - Up until it is answered, over everything, the sign-in box included — and
 *     not in the way: the app works with it up.
 *   - Accept all sends what was waiting and everything after; Decline, or the
 *     ×, sends nothing, ever.
 *   - The wording is the wall app's, which legal supplied.
 *   - Not drawn at all in a build without analytics: there is nothing to ask.
 */
export default function ConsentBanner() {
  const [visible, setVisible] = useState(() => analyticsOn() && !hasDecidedConsent())
  useEffect(() => onConsentChange(() => setVisible(analyticsOn() && !hasDecidedConsent())), [])
  if (!visible) return null
  return (
    <div
      data-consent-banner
      role="dialog"
      aria-label="Cookie consent"
      className="fixed bottom-4 left-1/2 z-[100] w-[min(92vw,640px)] -translate-x-1/2"
    >
      <div className="relative flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 pr-8 shadow-xl
                      sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1 text-[12px] leading-relaxed">
          <p className="font-medium text-txt">We use cookies for analytics.</p>
          <p className="mt-0.5 text-txt-2">
            We use cookies to improve the Configurator and, if you&apos;re signed in, to personalise our emails.{' '}
            <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-txt">Privacy Policy</a>
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" className="h-8 flex-1 px-3 sm:flex-none" data-consent-decline onClick={() => setConsent(false)}>
            Decline
          </Button>
          <Button variant="solid" className="h-8 flex-1 px-3 sm:flex-none" data-consent-accept onClick={() => setConsent(true)}>
            Accept all
          </Button>
        </div>
        {/* Closed without choosing is Decline: nothing is sent without a yes. */}
        <button type="button" data-consent-close aria-label="Close the cookie banner" onClick={() => setConsent(false)}
          className="absolute right-2 top-2 rounded p-1 text-txt-3 transition-colors hover:text-txt">
          <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
          </svg>
        </button>
      </div>
    </div>
  )
}
