import type { SourceKind } from './types'

// Placeholder values (O18) and social profile filtering for stage A2.
export interface Hit { value: string; source: SourceKind; quote: string; url: string }
export type Drop = (field: string, value: string, reason: string) => void
const clip = (s: string, n = 240) => s.slice(0, n)

// ---------- placeholders (O18) ----------

const PLACEHOLDERS: Array<[RegExp, string]> = [
  [/lorem ipsum|aenean eu leo|dolor sit amet/i, 'lorem ipsum'],
  [/\b123 main st/i, 'demo address'],
  [/your custom text|this block is invalid|your (?:name|email|company) here/i, 'builder placeholder'],
  [/\bexample\.(?:com|org|net)\b/i, 'example domain'],
  [/video_id|page_id|\byour[-_ ]?(?:page|username|handle)\b/i, 'placeholder id'],
  [/filler@|@(?:domain|email|yourdomain|yoursite)\.com/i, 'placeholder email'],
  [/@[^@\s]*(?:sentry|wixpress)|@(?:squarespace|godaddy|wix)\.com/i, 'platform email'],
]
export const placeholderReason = (v: string): string | null => PLACEHOLDERS.find(([re]) => re.test(v))?.[1] ?? null
export const HOSTNAME = /^[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|biz|co|us|io|photography)$/i

// ---------- social profiles ----------

const NETWORK: Record<string, string> = { 'facebook.com': 'facebook', 'fb.com': 'facebook', 'instagram.com': 'instagram', 'youtube.com': 'youtube', 'youtu.be': 'youtu.be', 'linkedin.com': 'linkedin', 'twitter.com': 'x', 'x.com': 'x', 'yelp.com': 'yelp', 'tiktok.com': 'tiktok' }
const OTHER_NETWORK = new Set(['pinterest.com', 'nextdoor.com', 'angi.com', 'houzz.com'])
const FB_NON = new Set(['tr', 'tr.php', 'sharer', 'sharer.php', 'share', 'share.php', 'dialog', 'plugins', '2008', 'login', 'login.php', 'events', 'hashtag', 'watch', 'groups', 'l.php', 'photo', 'photo.php', 'permalink.php', 'story.php', 'v2.0'])
const IG_NON = new Set(['p', 'reel', 'reels', 'explore', 'stories', 'tv', 'accounts', 'share', 'direct'])
const YT_NON = new Set(['embed', 'watch', 'shorts', 'playlist', 'results', 'redirect', 'iframe_api', 'feed', 'live', 'oembed', 's', 'user_watch'])
const X_NON = new Set(['intent', 'share', 'home', 'i', 'hashtag', 'search', 'widgets.js', 'privacy', 'tos', 'settings', 'login'])
const VENDORS = new Set(['squarespace', 'wix', 'wordpress', 'godaddy', 'weebly', 'shopify', 'duda', 'pixieset', 'zenfolio', 'webs'])
type Verdict = { path: string } | { reason: string }

function profilePath(net: string, seg: string[], u: URL): Verdict {
  const s0 = seg[0]?.toLowerCase() ?? ''
  if (!seg.length) return { reason: 'no profile path' }
  if (net === 'facebook') {
    if (FB_NON.has(s0)) return { reason: 'tracking, share or plugin link' }
    if (s0 === 'profile.php') { const id = u.searchParams.get('id'); return id && /^\d{6,}$/.test(id) ? { path: `/profile.php?id=${id}` } : { reason: 'profile.php without an id' } }
    if ((s0 === 'pages' || s0 === 'people') && seg.length >= 3) return { path: `/${seg.slice(0, 3).join('/')}` }
    if (seg.length === 1 && (!/^\d+$/.test(s0) || s0.length >= 8)) return { path: `/${seg[0]}` }
    return { reason: 'post or deep link, not a profile' }
  }
  if (net === 'instagram') return seg.length === 1 && !IG_NON.has(s0) ? { path: `/${seg[0]}` } : { reason: 'post or non-profile path' }
  if (net === 'youtube') {
    if (['channel', 'c', 'user'].includes(s0) && seg[1]) return { path: `/${seg[0]}/${seg[1]}` }
    return seg.length === 1 && !YT_NON.has(s0) ? { path: `/${seg[0]}` } : { reason: 'embed, video or non-profile path' }
  }
  if (net === 'linkedin') return ['in', 'company', 'school', 'showcase'].includes(s0) && seg[1] ? { path: `/${seg[0]}/${seg[1]}` } : { reason: 'share or non-profile path' }
  if (net === 'x') return seg.length === 1 && !X_NON.has(s0) ? { path: `/${seg[0]}` } : { reason: 'intent, share or non-profile path' }
  if (net === 'yelp') return s0 === 'biz' && seg[1] ? { path: `/biz/${seg[1]}` } : { reason: 'not a business page' }
  if (net === 'tiktok') return seg.length === 1 && s0.startsWith('@') ? { path: `/${seg[0]}` } : { reason: 'not a profile path' }
  return { reason: 'video link' }
}

export function classifySocial(raw: string): Verdict | null {
  const decoded = raw.replace(/&#0?38;|&amp;/g, '&')
  let u: URL
  try { u = new URL(decoded.startsWith('//') ? `https:${decoded}` : decoded) } catch { return { reason: 'unparseable url' } }
  const host = u.hostname.toLowerCase().replace(/^(?:www|m|mobile)\./, '')
  const net = NETWORK[host]
  if (!net) return OTHER_NETWORK.has(host) ? { reason: 'network not in the profile list' } : null
  if (placeholderReason(decoded)) return { reason: 'placeholder id' }
  const seg = u.pathname.split('/').filter(Boolean)
  if (seg.some(s => VENDORS.has(s.toLowerCase()))) return { reason: 'website builder profile, not the business' }
  const v = profilePath(net, seg, u)
  if ('reason' in v) return v
  return { path: `https://${net === 'x' ? host : `www.${host}`}${v.path}` }
}

const SOCIAL_ATTR = /(?:href|src|data-href)=["']([^"']*(?:facebook\.com|fb\.com|instagram\.com|youtube\.com|youtu\.be|linkedin\.com|twitter\.com|x\.com|yelp\.com|tiktok\.com|pinterest\.com|nextdoor\.com|angi\.com|houzz\.com)[^"']*)["']/gi

export function socialFacts(pages: Array<{ url: string; html: string }>, sameAs: Hit[], drop: Drop): Hit[] {
  const found = new Map<string, { hit: Hit; n: number }>()
  const take = (raw: string, source: SourceKind, quote: string, url: string) => {
    const v = classifySocial(raw)
    if (!v) return
    if ('reason' in v) { drop('social', raw.replace(/&#0?38;|&amp;/g, '&').slice(0, 120), v.reason); return }
    const key = v.path.toLowerCase(), e = found.get(key)
    if (e) e.n++; else found.set(key, { hit: { value: v.path, source, quote, url }, n: 1 })
  }
  for (const p of pages) for (const m of p.html.matchAll(SOCIAL_ATTR)) take(m[1], 'page', clip(m[0], 300), p.url)
  for (const s of sameAs) take(s.value, 'jsonld', s.quote, s.url)
  return [...found.values()].sort((a, b) => b.n - a.n).map(e => e.hit).slice(0, 12)
}

