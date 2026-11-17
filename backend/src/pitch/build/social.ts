import fs from 'node:fs'
import path from 'node:path'

// Adapter to the icon kit (card R4, pitch/kit/icons.ts, written in parallel):
// socialLinksHtml(socials, opts) gives real inline-SVG icon links with visible
// labels, accessible names and 44px targets, plus a CSS string. When that
// module exists it is used; until then the local fallback below runs. The
// switch is automatic (no code change): the module is looked up at runtime.
// Social links are code-owned: the builder only places <div data-slot="socials">.

export interface SocialKit { html: (urls: string[], name: string) => string; css: string; source: 'R4' | 'local' }

interface Module { socialLinksHtml?: unknown; [k: string]: unknown }

function loadR4(): Module | null {
  const base = path.join(__dirname, '..', 'kit', 'icons')
  if (!['.ts', '.js'].some(ext => fs.existsSync(base + ext))) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require(base) as Module
  } catch (e) {
    process.stderr.write(`social: kit/icons exists but did not load (${(e as Error).message}); using the local icons\n`)
    return null
  }
}

const PATHS: Record<string, { label: string; d: string }> = {
  instagram: { label: 'Instagram', d: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17.5 5.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2z' },
  facebook: { label: 'Facebook', d: 'M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8z' },
  youtube: { label: 'YouTube', d: 'M22 8.2a3 3 0 0 0-2.1-2.1C18 5.6 12 5.6 12 5.6s-6 0-7.9.5A3 3 0 0 0 2 8.2 31 31 0 0 0 1.6 12 31 31 0 0 0 2 15.8a3 3 0 0 0 2.1 2.1c1.9.5 7.9.5 7.9.5s6 0 7.9-.5a3 3 0 0 0 2.1-2.1c.3-1.2.4-2.5.4-3.8s-.1-2.6-.4-3.8zM10 15.2V8.8l5.2 3.2-5.2 3.2z' },
  tiktok: { label: 'TikTok', d: 'M16 3c.3 2.2 1.7 3.8 4 4v3.2a7.6 7.6 0 0 1-4-1.3V15a6 6 0 1 1-6-6v3.3a2.8 2.8 0 1 0 2.8 2.7V3H16z' },
  twitter: { label: 'X (Twitter)', d: 'M4 3h4.5l4 5.6L17.3 3H20l-6.2 7.2L21 21h-4.5l-4.4-6.1L6.7 21H4l6.8-7.8L4 3z' },
  linkedin: { label: 'LinkedIn', d: 'M4 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM2.5 9h3v12h-3V9zm6 0h2.9v1.7c.6-1 1.8-2 3.7-2 3.6 0 4.4 2.3 4.4 5.4V21h-3v-6c0-1.5 0-3.3-2-3.3s-2.3 1.6-2.3 3.2V21h-3V9z' },
  pinterest: { label: 'Pinterest', d: 'M12 2a10 10 0 0 0-3.6 19.3c-.1-.8-.2-2 0-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.5 1.8-2.5.9 0 1.3.7 1.3 1.5 0 .9-.6 2.2-.9 3.4-.2 1 .5 1.9 1.6 1.9 1.9 0 3.3-2 3.3-4.9 0-2.6-1.8-4.4-4.5-4.4a4.6 4.6 0 0 0-4.8 4.7c0 .9.3 1.9.8 2.4l.1.4-.3 1.2c0 .2-.2.3-.4.2-1.4-.7-2.2-2.7-2.2-4.3 0-3.5 2.5-6.7 7.3-6.7 3.8 0 6.8 2.7 6.8 6.4 0 3.8-2.4 6.9-5.8 6.9-1.1 0-2.2-.6-2.6-1.3l-.7 2.7c-.3 1-.9 2.2-1.4 2.9A10 10 0 1 0 12 2z' },
  link: { label: 'Profile', d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 1.4 1.4 1-1a2 2 0 0 1 2.9 2.9l-3 3a2 2 0 0 1-2.9 0L10 14zm4-4a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1-1.4-1.4-1 1a2 2 0 0 1-2.9-2.9l3-3a2 2 0 0 1 2.9 0L14 10z' },
}

function network(url: string): string {
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } })()
  const known = Object.keys(PATHS).find(k => host.startsWith(`${k}.`) || (k === 'twitter' && host === 'x.com'))
  return known ?? 'link'
}

const handle = (url: string): string => { try { return new URL(url).pathname.split('/').filter(Boolean)[0] ?? '' } catch { return '' } }
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

function localHtml(urls: string[], name: string): string {
  const nets = urls.map(network)
  const items = urls.map((u, i) => {
    const p = PATHS[nets[i]], twice = nets.filter(n => n === nets[i]).length > 1
    const label = twice && handle(u) ? `${p.label} <span class="social-links__handle">${esc(handle(u))}</span>` : p.label
    const icon = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="${p.d}"/></svg>`
    return `<li><a href="${esc(u)}" rel="me noopener" aria-label="${esc(name)} on ${esc(p.label)}${twice ? ` (${esc(handle(u))})` : ''}">${icon}<span>${label}</span></a></li>`
  })
  return urls.length ? `<ul class="social-links">${items.join('')}</ul>` : ''
}

const LOCAL_CSS = `.social-links { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px 24px; }
.social-links a { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; min-width: 44px; text-decoration: none; color: inherit; }
.social-links a:hover span { text-decoration: underline; }
.social-links svg { flex: none; width: 20px; height: 20px; }
.social-links__handle { opacity: 1; }`

function cssOf(m: Module): string {
  const css = Object.entries(m).find(([k, v]) => /css/i.test(k) && typeof v === 'string')
  return css ? String(css[1]) : LOCAL_CSS
}

let kit: SocialKit | undefined

export function socialKit(): SocialKit {
  if (kit) return kit
  const m = loadR4()
  const fn = m?.socialLinksHtml
  if (m && typeof fn === 'function') {
    const html = (urls: string[], name: string): string => {
      const out: unknown = fn(urls, { business: name, name })
      return typeof out === 'string' ? out : localHtml(urls, name)
    }
    kit = { html, css: cssOf(m), source: 'R4' }
  } else kit = { html: localHtml, css: LOCAL_CSS, source: 'local' }
  return kit
}

export const isSocialUrl = (url: string, socials: string[]): boolean => {
  const n = (u: string): string => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/[/#?].*$/, '').toLowerCase()
  return socials.some(s => n(s) === n(url)) || /^(https?:\/\/)?(www\.)?(instagram|facebook|youtube|tiktok|twitter|x|linkedin|pinterest)\.com\b/i.test(url)
}
