import type { ImageCandidate } from '../types'

// A photo straight from a camera or design tool can be 10 MB. WordPress keeps resized copies of every upload (name-1536x1152.png),
// so an oversized candidate is swapped for the largest copy that is still at least hero size and light enough to load quickly.
// Only WordPress upload paths are touched: those are the only resized copies known to exist. Each copy is confirmed with a HEAD request.

const BIG = 1_500_000
const LIGHT_ENOUGH = 1_800_000
const WIDTHS = [2048, 1536, 1200]
const WP = /^(.*\/wp-content\/uploads\/.+?)(?:-\d+x\d+)?(\.(?:png|jpe?g|webp))$/i

async function sizeOf(url: string): Promise<number | null> {
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(8000) })
    const len = Number(res.headers.get('content-length'))
    return res.ok && (res.headers.get('content-type') ?? '').startsWith('image/') && Number.isFinite(len) && len > 0 ? len : null
  } catch { return null }
}

export async function rightSize(c: ImageCandidate): Promise<ImageCandidate> {
  if (!c.bytes || c.bytes <= BIG || !c.width || !c.height) return c
  const m = WP.exec(c.url)
  if (!m) return c
  for (const w of WIDTHS) {
    if (w >= c.width) continue
    const h = Math.round((w * c.height) / c.width)
    const url = `${m[1]}-${w}x${h}${m[2]}`
    const bytes = await sizeOf(url)
    if (bytes && bytes <= LIGHT_ENOUGH) return { ...c, url, width: w, height: h, bytes, flags: [...c.flags, `resized-from:${c.url.slice(-40)}`] }
  }
  return c
}
