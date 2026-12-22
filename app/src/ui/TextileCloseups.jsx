// Puts the Designer Textile close-ups on their swatches — see lib/textileClose.
//
// One for the whole app, mounted once (App), as the hover pop is: a swatch
// says what it is with `data-textile-close={key}` and the style
// textileSwatchStyle gives it, and this does the rest. It watches for such
// swatches appearing, being given another fabric (a picker's shade buttons
// change fabric in place), and coming into and out of view; a swatch on
// screen asks for its close-up, and is given it, as the CSS variable
// --textile-close, when it is ready. Off screen asks for nothing: a View in
// detail of 275 fabrics fetches only what is scrolled to.

import { useEffect } from 'react'
import { closeupOf, wantCloseup, unwantCloseup, subscribeCloseups } from '../lib/textileClose.js'

const ATTR = 'data-textile-close'

/** Wear the close-up for its key, if there is one; else the thumbnail beneath. */
function dress(el) {
  const url = closeupOf(el.getAttribute(ATTR))
  if (url) el.style.setProperty('--textile-close', `url("${url}")`)
  else el.style.removeProperty('--textile-close')
}

export default function TextileCloseups() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') return undefined
    // what each watched element is asking for now, while it is on screen
    const asking = new Map()
    const stopAsking = (el) => {
      const key = asking.get(el)
      if (key != null) { unwantCloseup(key); asking.delete(el) }
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = e.target
        if (e.isIntersecting && el.isConnected) {
          const key = el.getAttribute(ATTR)
          if (asking.get(el) === key) continue
          stopAsking(el)
          if (key) { asking.set(el, key); wantCloseup(key) }
          dress(el)
        } else {
          stopAsking(el)
        }
      }
    }, { rootMargin: '120px' })

    const watched = new Set()
    const watch = (el) => {
      if (watched.has(el)) return
      watched.add(el)
      dress(el)
      io.observe(el)
    }
    const unwatch = (el) => {
      if (!watched.delete(el)) return
      io.unobserve(el)
      stopAsking(el)
    }
    const scan = (root) => {
      if (root.nodeType !== 1) return
      if (root.hasAttribute(ATTR)) watch(root)
      root.querySelectorAll?.(`[${ATTR}]`).forEach(watch)
    }
    const drop = (root) => {
      if (root.nodeType !== 1) return
      if (watched.has(root)) unwatch(root)
      root.querySelectorAll?.(`[${ATTR}]`).forEach(unwatch)
    }

    const mo = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes') {
          // the same swatch, another fabric: wear the right one, ask again
          const el = r.target
          if (!el.hasAttribute(ATTR)) { unwatch(el); el.style.removeProperty('--textile-close'); continue }
          watch(el)
          stopAsking(el)
          dress(el)
          io.unobserve(el)
          io.observe(el)
          continue
        }
        r.removedNodes.forEach(drop)
        r.addedNodes.forEach(scan)
      }
    })
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [ATTR] })
    scan(document.body)

    // a close-up ready: on every swatch of its fabric now on the page
    const off = subscribeCloseups((key) => {
      document.querySelectorAll(`[${ATTR}="${CSS.escape(key)}"]`).forEach(dress)
    })

    return () => {
      off()
      mo.disconnect()
      io.disconnect()
      for (const el of [...watched]) unwatch(el)
    }
  }, [])
  return null
}
