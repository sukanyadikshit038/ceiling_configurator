// A DOWNLOAD BUTTON for texture files: one saved as it is, several as a zip
// (lib/download.js). It says what it is doing while it does it — the files
// are full size, and a range's worth is tens of megabytes — and what went
// wrong if it did. Two looks: `bar`, beside a viewer's close button, for what
// is chosen; `small`, by a sub-category's title, for all of it.

import { useEffect, useRef, useState } from 'react'
import { downloadFiles, sizeText } from '../lib/download.js'

function Icon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 12.5h10" />
    </svg>
  )
}

export default function DownloadButton({ files, zipName, label, what, look = 'small', className = '', ...rest }) {
  // null | { done, total } while fetching | 'saved' | { error }
  const [state, setState] = useState(null)
  const timer = useRef(null)
  const live = useRef(true)
  // set on mount as well as cleared on unmount: React's development double
  // mount runs the cleanup once in between
  useEffect(() => {
    live.current = true
    return () => { live.current = false; clearTimeout(timer.current) }
  }, [])
  const busy = state && typeof state === 'object' && 'total' in state
  const n = files?.length ?? 0
  if (!n) return null

  const settle = (s, ms) => {
    if (!live.current) return
    setState(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => live.current && setState(null), ms)
  }
  const run = async (e) => {
    // a viewer's backdrop closes it on a click, and the form behind reads one
    e.stopPropagation()
    if (busy) return
    setState({ done: 0, total: n })
    try {
      await downloadFiles(files, zipName, { onProgress: (done, total) => live.current && setState({ done, total }) })
      settle('saved', 2500)
    } catch (err) {
      settle({ error: err?.message ?? 'Download failed' }, 6000)
    }
  }

  const weight = sizeText(files)
  const title = state?.error
    ? `Download failed: ${state.error}. Click to try again.`
    : `${what ?? (n === 1 ? 'Download the full-size texture' : `Download ${n} full-size textures as a zip`)}${weight ? ` (${weight})` : ''}`
  const text = busy
    ? (n === 1 ? 'Downloading…' : `Zipping ${state.done} / ${state.total}…`)
    : state === 'saved' ? 'Saved' : state?.error ? 'Failed — retry' : label

  const looks = {
    bar: 'h-8 gap-1.5 rounded-md border border-line px-3 text-[12px] font-medium text-txt-2 hover:border-accent hover:text-accent',
    small: 'h-6 gap-1 rounded px-2 text-[10px] font-medium bg-fill text-txt-2 hover:bg-fill-2 hover:text-txt',
  }
  return (
    <button
      type="button"
      onClick={run}
      aria-busy={busy || undefined}
      title={title}
      aria-label={busy ? text : title}
      data-download-state={busy ? 'busy' : state === 'saved' ? 'saved' : state?.error ? 'failed' : 'idle'}
      className={`flex shrink-0 items-center whitespace-nowrap tabular-nums transition-colors ${looks[look]} ${
        busy ? 'cursor-progress' : ''} ${state?.error ? 'text-danger' : ''} ${className}`}
      {...rest}
    >
      <Icon />
      <span aria-live="polite">{text}</span>
    </button>
  )
}
