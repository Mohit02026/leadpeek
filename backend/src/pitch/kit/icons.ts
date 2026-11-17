// Card R4: the kit's own icon set. Twelve simple 24x24 line icons drawn here (stroke 1.75,
// round caps and joins, currentColor), so nothing is fetched and no brand artwork is copied.
// The builder (R1) imports socialLinksHtml, contactLinksHtml and ICON_CSS; names and
// signatures are fixed. Social links show the network name, never the raw URL.

export type IconName =
  | 'instagram' | 'facebook' | 'youtube' | 'linkedin' | 'x' | 'tiktok'
  | 'yelp' | 'pinterest' | 'phone' | 'mail' | 'map-pin' | 'clock'

const PATHS: Record<IconName, string> = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r=".6"/>',
  facebook: '<path d="M15.5 3.5h-2A3.5 3.5 0 0 0 10 7v3H7v3.5h3V21h3.5v-7.5h2.8l.7-3.5h-3.5V7.2c0-.4.3-.7.7-.7h2.3z"/>',
  youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.5v5l4.5-2.5z"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V16M8 7.6v.1M12 16v-5.5M12 12.8c0-1.5 1-2.4 2.3-2.4 1.5 0 2.2 1 2.2 2.6V16"/>',
  x: '<path d="M4.5 4.5h3.8l11.2 15h-3.8zM19 4.5l-6.2 6.9M5 19.5l6.2-6.9"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.3 2.4 1.9 4 4.5 4.2"/>',
  yelp: '<path d="M12 12.5 9.2 3.8M12 12.5l5.5-7M12 12.5l7.5 1.5M12 12.5l-7 1.2M12 12.5l1.8 8"/>',
  pinterest: '<circle cx="12" cy="12" r="9"/><path d="M10.5 20.5l1.8-7.2M9.2 10.3c.4-1.8 2-2.8 3.6-2.5 1.6.3 2.3 1.7 1.9 3.2-.4 1.6-1.6 2.6-2.8 2.4-.8-.1-1.3-.7-1.3-1.5"/>',
  phone: '<path d="M5 4h3.5l1.8 4.5-2.2 1.4a11 11 0 0 0 5 5l1.4-2.2 4.5 1.8V18a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  'map-pin': '<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
}

export interface IconOptions { class?: string }

// width/height attributes are only a fallback for a page without ICON_CSS; the CSS sets the size.
export function iconSvg(name: IconName, opts: IconOptions = {}): string {
  const cls = opts.class ? `icon ${opts.class}` : 'icon'
  return `<svg class="${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

interface Network { icon: IconName; label: string; hosts: RegExp; reject: RegExp }

// reject = paths that are a post, share dialog or embed, not a profile.
const NETWORKS: Network[] = [
  { icon: 'instagram', label: 'Instagram', hosts: /(^|\.)instagram\.com$/, reject: /^\/(p|reel|reels|tv|explore|stories|share|accounts)(\/|$)/ },
  { icon: 'facebook', label: 'Facebook', hosts: /(^|\.)(facebook\.com|fb\.com|fb\.me)$/, reject: /^\/(sharer|share|dialog|plugins|tr|events|watch|groups\/[^/]+\/posts)(\/|\.php|$)/ },
  { icon: 'youtube', label: 'YouTube', hosts: /(^|\.)youtube\.com$/, reject: /^\/(embed|watch|shorts|playlist|results|feed)(\/|$)/ },
  { icon: 'linkedin', label: 'LinkedIn', hosts: /(^|\.)linkedin\.com$/, reject: /^\/(share|sharing|feed|posts|pulse)(\/|$)/ },
  { icon: 'x', label: 'X', hosts: /(^|\.)(x\.com|twitter\.com)$/, reject: /^\/(intent|share|home|i|search|hashtag)(\/|$)/ },
  { icon: 'tiktok', label: 'TikTok', hosts: /(^|\.)tiktok\.com$/, reject: /^\/(embed|share|tag|discover)(\/|$)/ },
  { icon: 'yelp', label: 'Yelp', hosts: /(^|\.)yelp\.com$/, reject: /^\/(search|writeareview|user_details)(\/|$)/ },
  { icon: 'pinterest', label: 'Pinterest', hosts: /(^|\.)pinterest\.[a-z.]+$/, reject: /^\/(pin|pin-builder|search|ideas)(\/|$)/ },
]

function parse(url: string): { host: string; path: string } | null {
  try {
    const u = new URL(url)
    if (!/^https?:$/.test(u.protocol)) return null
    return { host: u.hostname.toLowerCase(), path: u.pathname.replace(/\/+$/, '') }
  } catch { return null }
}

function networkOf(url: string): Network | null {
  const u = parse(url)
  if (!u || u.path === '') return null
  if (u.host === 'youtu.be') return null
  const n = NETWORKS.find(x => x.hosts.test(u.host))
  return n && !n.reject.test(u.path) ? n : null
}

// Profile links only: the site root, a post, a share dialog or an embed gets no icon.
export function socialIconFor(url: string): IconName | null {
  return networkOf(url)?.icon ?? null
}

const SKIP_SEGMENTS = new Set(['people', 'pages', 'company', 'in', 'user', 'c', 'channel', 'profile.php', 'business', 'biz'])

// The account name from the path: instagram.com/stephenlawsonweddings -> stephenlawsonweddings.
function handleOf(url: string): string {
  const segs = (parse(url)?.path ?? '').split('/').filter(Boolean).map(s => decodeURIComponent(s).replace(/^@/, ''))
  const named = segs.filter(s => !SKIP_SEGMENTS.has(s.toLowerCase()) && !/^\d+$/.test(s))
  return named[0] ?? segs[0] ?? ''
}

function commonPrefix(words: string[]): string {
  let p = words[0] ?? ''
  for (const w of words) while (p && !w.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1)
  return p
}

// Two profiles of one network: the part of each handle that differs ('weddings', 'photos').
function distinguishers(handles: string[]): string[] {
  const prefix = commonPrefix(handles)
  const tails = handles.map(h => h.slice(prefix.length).replace(/^[._-]+/, ''))
  const ok = tails.every(t => t.length >= 3) && new Set(tails.map(t => t.toLowerCase())).size === tails.length
  return ok ? tails.map(t => t.toLowerCase()) : handles.map(h => `@${h}`)
}

interface Entry { url: string; net: Network; label: string }

function entries(socials: string[]): Entry[] {
  const seen = new Set<string>()
  const found = socials.map(url => ({ url, net: networkOf(url) }))
    .filter((e): e is { url: string; net: Network } => {
      const key = e.url.replace(/\/+$/, '').toLowerCase()
      if (!e.net || seen.has(key)) return false
      seen.add(key)
      return true
    })
  return found.map(e => {
    const same = found.filter(x => x.net === e.net)
    if (same.length < 2) return { ...e, label: e.net.label }
    const tails = distinguishers(same.map(x => handleOf(x.url)))
    return { ...e, label: `${e.net.label}, ${tails[same.indexOf(e)]}` }
  })
}

export interface SocialOptions { class?: string; business?: string }

export function socialLinksHtml(socials: string[], opts: SocialOptions = {}): string {
  const list = entries(socials)
  if (list.length === 0) return ''
  const items = list.map(e => {
    const name = opts.business ? ` aria-label="${esc(`${e.label} for ${opts.business}`)}"` : ''
    return `<li><a href="${esc(e.url)}" rel="noopener"${name}>${iconSvg(e.net.icon)}<span>${esc(e.label)}</span></a></li>`
  })
  return `<ul class="social${opts.class ? ` ${esc(opts.class)}` : ''}">${items.join('')}</ul>`
}

export interface ContactInput { phone?: string | null; email?: string | null; address?: string | null; hours?: string | null }

const telHref = (p: string): string => `tel:${p.trim().startsWith('+') ? '+' : ''}${p.replace(/\D/g, '')}`

// Phone and email are links; address and hours are plain rows (no invented map or schedule URL).
export function contactLinksHtml(c: ContactInput, opts: { class?: string } = {}): string {
  const rows: string[] = []
  if (c.phone) rows.push(`<li><a class="contact-row" href="${esc(telHref(c.phone))}">${iconSvg('phone')}<span>${esc(c.phone)}</span></a></li>`)
  if (c.email) rows.push(`<li><a class="contact-row" href="mailto:${esc(c.email)}">${iconSvg('mail')}<span>${esc(c.email)}</span></a></li>`)
  if (c.address) rows.push(`<li><span class="contact-row">${iconSvg('map-pin')}<span>${esc(c.address)}</span></span></li>`)
  if (c.hours) rows.push(`<li><span class="contact-row">${iconSvg('clock')}<span>${esc(c.hours)}</span></span></li>`)
  return rows.length ? `<ul class="contact-links${opts.class ? ` ${esc(opts.class)}` : ''}">${rows.join('')}</ul>` : ''
}

// Tokens only, with fallbacks. A band sets --icon-fg to its own on-band token. 8px grid, 48px rows.
export const ICON_CSS = `.social, .contact-links { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px 16px; }
.social li, .contact-links li { display: flex; }
.contact-links { flex-direction: column; align-items: flex-start; gap: 8px; }
.social a, .contact-links a.contact-row, .contact-links span.contact-row { display: inline-flex; align-items: center; box-sizing: border-box; gap: 8px; min-height: 48px; min-width: 44px; padding: 8px 16px 8px 8px; color: var(--icon-fg, var(--text, currentColor)); font-size: var(--size-2, 16px); line-height: 1.3; text-decoration: none; overflow-wrap: anywhere; }
.social a { border: 1px solid var(--border, transparent); border-radius: var(--radius-button, 8px); }
.contact-links span.contact-row { min-height: 48px; }
.icon { width: 24px; height: 24px; flex: none; color: var(--icon-fg, var(--accent-text, currentColor)); }
.social a:hover, .contact-links a.contact-row:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
.social a:hover span, .contact-links a.contact-row:hover span { text-decoration: underline; text-underline-offset: 4px; }
.social a:focus-visible, .contact-links a.contact-row:focus-visible { outline: 2px solid var(--accent-text, currentColor); outline-offset: 2px; }
@media (prefers-reduced-motion: no-preference) { .social a, .contact-links a.contact-row { transition: background-color 160ms ease; } }
`
