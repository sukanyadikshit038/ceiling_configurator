// DOWNLOADING TEXTURES — one file as it is, several as a zip.
//
// Asked for as: "in the pattern view for different textures, have a download
// functionality for single or multiple textures ... every sub category should
// have a download all button which downloads the zip". Used by the two
// viewers, the tiles' (TileRangeViewer) and the Cloud Series' (CloudSeriesViewer).
//
// THE FILES ARE THE FULL-SIZE TEXTURES the 3D view is drawn from, fetched from
// the asset folder (assetUrl), not the viewer's 480 px previews.
//
// THE ZIP IS MADE HERE, in the browser, and STORED, not compressed: the files
// are JPEGs, which do not compress further, so the zip is a wrapper of the
// files as they are and costs no time to make. No library: a stored zip is a
// header before each file and a directory at the end (PKWARE APPNOTE 4.3), a
// few dozen lines. No server either — when the assets move to their own bucket
// (see lib/assets.js) the same fetches work against it, CORS being already
// required for the textures themselves. Names are UTF-8 (flag bit 11); no
// ZIP64, so a zip is held to 4 GB and 65,535 files, far past any range here.

/** CRC-32 (the zip's, IEEE 802.3), table-driven. */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** A date as the zip keeps it: DOS time and date, to two seconds, from 1980. */
function dosStamp(d) {
  const year = Math.max(1980, d.getFullYear())
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

/**
 * A stored zip of `entries` — [{ name, data: Uint8Array }] — as the parts of a
 * Blob, in order: each file's local header then its bytes, then the central
 * directory, then its end record. Names are made unique (a second "a.jpg" is
 * "a (2).jpg"), since an archive with two of a name unpacks as one.
 */
export function zipParts(entries, when = new Date()) {
  const enc = new TextEncoder()
  const { time, date } = dosStamp(when)
  const parts = []
  const central = []
  const seen = new Map()
  let offset = 0
  for (const e of entries) {
    let name = String(e.name)
    const n = (seen.get(name.toLowerCase()) ?? 0) + 1
    seen.set(name.toLowerCase(), n)
    if (n > 1) name = name.replace(/(\.[^.]*)?$/, (ext) => ` (${n})${ext ?? ''}`)
    const nameBytes = enc.encode(name)
    const data = e.data
    const crc = crc32(data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true) // local file header
    local.setUint16(4, 20, true)         // version needed: 2.0
    local.setUint16(6, 0x0800, true)     // the name is UTF-8
    local.setUint16(8, 0, true)          // stored
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, data.length, true)
    local.setUint16(26, nameBytes.length, true)
    local.setUint16(28, 0, true)         // no extra field
    parts.push(local.buffer, nameBytes, data)

    const dir = new DataView(new ArrayBuffer(46))
    dir.setUint32(0, 0x02014b50, true)   // central directory header
    dir.setUint16(4, 20, true)           // made by: 2.0
    dir.setUint16(6, 20, true)           // needed: 2.0
    dir.setUint16(8, 0x0800, true)
    dir.setUint16(10, 0, true)
    dir.setUint16(12, time, true)
    dir.setUint16(14, date, true)
    dir.setUint32(16, crc, true)
    dir.setUint32(20, data.length, true)
    dir.setUint32(24, data.length, true)
    dir.setUint16(28, nameBytes.length, true)
    // extra, comment, disk, internal and external attributes: all 0
    dir.setUint32(42, offset, true)      // where its local header is
    central.push(dir.buffer, nameBytes)
    offset += 30 + nameBytes.length + data.length
  }
  const size = central.reduce((k, b) => k + b.byteLength, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)     // end of central directory
  end.setUint16(8, entries.length, true) // entries on this disk
  end.setUint16(10, entries.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return [...parts, ...central, end.buffer]
}

/** A name safe as a file name on every system: no path separators or reserved characters. */
export function safeFileName(name, fallback = 'textures') {
  const s = String(name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')
  return s || fallback
}

/** The last part of a path: "WoodClassic/600x600/WD-NC-05_595x595.jpg" → "WD-NC-05_595x595.jpg". */
export const baseName = (path) => String(path ?? '').split('/').pop()

/** Hand a Blob to the browser as a download named `name`. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // long enough for the browser to have started on it
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Fetch `files` — [{ url, name }] — four at a time, telling `onProgress(done,
 * total)` as each lands. All or nothing: one that fails fails the lot, naming
 * it, rather than a zip quietly short of what it says it holds.
 */
export async function fetchFiles(files, { onProgress, fetcher = fetch, at = 4 } = {}) {
  const out = new Array(files.length)
  let next = 0
  let done = 0
  const worker = async () => {
    while (next < files.length) {
      const i = next++
      const f = files[i]
      const res = await fetcher(f.url)
      if (!res.ok) throw new Error(`${f.name} could not be fetched (${res.status})`)
      out[i] = { name: f.name, data: new Uint8Array(await res.arrayBuffer()) }
      onProgress?.(++done, files.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(at, files.length) }, worker))
  return out
}

/**
 * THE DOWNLOAD: one file saved as it is, under its own name; two or more
 * fetched and saved as one zip, `zipName`.zip. Resolves to what was saved.
 */
export async function downloadFiles(files, zipName, { onProgress, fetcher, save = saveBlob } = {}) {
  if (!files?.length) return null
  const got = await fetchFiles(files, { onProgress, fetcher })
  if (got.length === 1) {
    const name = safeFileName(got[0].name, 'texture')
    save(new Blob([got[0].data], { type: mimeOf(name) }), name)
    return { name, files: 1 }
  }
  const name = `${safeFileName(zipName)}.zip`
  save(new Blob(zipParts(got), { type: 'application/zip' }), name)
  return { name, files: got.length }
}

function mimeOf(name) {
  const ext = name.split('.').pop().toLowerCase()
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] ?? 'application/octet-stream'
}

/** "2.8 MB", "640 KB": what a download weighs, for its tooltip. Null when unknown. */
export function sizeText(files) {
  if (!files?.length || files.some((f) => !Number.isFinite(f.bytes))) return null
  const b = files.reduce((k, f) => k + f.bytes, 0)
  return b >= 1e6 ? `${(b / 1e6).toFixed(b >= 1e8 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`
}
