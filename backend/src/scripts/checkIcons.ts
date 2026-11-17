import fs from 'node:fs'
import path from 'node:path'
import { contrast } from '../pitch/kit/color'
import { ICON_CSS, contactLinksHtml, iconSvg, socialIconFor, socialLinksHtml } from '../pitch/kit/icons'
import type { IconName } from '../pitch/kit/icons'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { loadFacts } from '../pitch/qa/checkFixtures'

// Usage: npx ts-node --transpile-only src/scripts/checkIcons.ts
// Card R4 check: Stephen Lawson's real socials (golden facts) and contact details rendered
// with the kit's icon set on a light surface and on a dark band, measured at all 9 widths
// in both schemes (overflow, 44px targets, text contrast), screenshots at 1440 and 390 saved
// to research/pitch-pipeline/builds/icons/. Needs installed Chrome. Exit 1 on any FAIL.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const rows: Array<[string, boolean]> = []
const record = (name: string, ok: boolean, detail: string): void => { rows.push([name, ok]); out(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`) }

const TOKENS = { bg: '#F7F0EE', text: '#1F1F1F', accent: '#8A3B2B', band: '#2B2A26', onBand: '#F3EFE6' }

const CSS = `:root { --bg: ${TOKENS.bg}; --text: ${TOKENS.text}; --accent-text: ${TOKENS.accent}; --border: #CFC6C2; --radius-button: 999px; --size-2: 16px; --size-4: 24px; --font: 'Hanken Grotesk', Arial, sans-serif; }
body { margin: 0; background: var(--bg); color: var(--text); font: var(--size-2)/1.5 var(--font); }
.block { padding: 48px 40px; } .band { background: ${TOKENS.band}; --icon-fg: ${TOKENS.onBand}; color: ${TOKENS.onBand}; --border: #6B675D; }
h2 { font-size: var(--size-4); margin: 0 0 16px; } .wrap { max-width: 720px; }
@media (max-width: 600px) { .block { padding: 32px 16px; } }
${ICON_CSS}`

function hostPage(socials: string[], contact: Parameters<typeof contactLinksHtml>[0], business: string): string {
  const s = socialLinksHtml(socials, { business })
  const c = contactLinksHtml(contact)
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Icon check</title><style>${CSS}</style></head><body>
<section class="block"><div class="wrap"><h2>Contact</h2>${c}<h2>Elsewhere</h2>${s}</div></section>
<section class="block band"><div class="wrap"><h2>Contact</h2>${c}<h2>Elsewhere</h2>${s}</div></section></body></html>`
}

function labelsOf(html: string): string[] {
  return [...html.matchAll(/<li><a href="[^"]+"[^>]*><svg[\s\S]*?<\/svg><span>([^<]+)<\/span><\/a><\/li>/g)].map(m => m[1])
}

function unit(socials: string[]): void {
  const html = socialLinksHtml(socials, { business: 'Stephen Lawson Photography' })
  const labels = labelsOf(html)
  record('i1 one icon-and-label link per profile, labels distinct', labels.length === socials.length && new Set(labels).size === labels.length, labels.join(' | '))
  record('i2 no raw URL is shown', !labelsOf(html).some(l => /\.com|https?:/.test(l)), 'labels are network names')
  record('i3 accessible name starts with the visible label and names the business', [...html.matchAll(/aria-label="([^"]+)"/g)].every((m, i) => m[1].startsWith(labels[i]) && m[1].endsWith('Stephen Lawson Photography')), 'label in name')
  record('i4 rel noopener, no target attribute, icons aria-hidden', /rel="noopener"/.test(html) && !/target=/.test(html) && !/<svg(?![^>]*aria-hidden="true")/.test(html), 'ok')
  const cases: Array<[string, IconName | null]> = [
    ['https://www.instagram.com/stephenlawsonweddings/', 'instagram'], ['https://www.facebook.com/people/Stephen-Lawson-Photography/100095105778407/', 'facebook'],
    ['https://www.facebook.com/', null], ['https://www.instagram.com/p/Cabc123/', null], ['https://youtu.be/abc', null], ['https://www.youtube.com/@mychannel', 'youtube'],
    ['https://twitter.com/someone', 'x'], ['https://www.yelp.com/biz/some-place-raleigh', 'yelp'], ['https://example.com/instagram', null], ['not a url', null],
  ]
  const bad = cases.filter(([u, want]) => socialIconFor(u) !== want).map(([u]) => u)
  record('i5 socialIconFor accepts profile paths only', bad.length === 0, bad.length ? `wrong: ${bad.join(' ')}` : `${cases.length} cases`)
  const three = socialLinksHtml(['https://www.instagram.com/a_studio', 'https://www.instagram.com/a_studio_weddings', 'https://www.instagram.com/a_studio/'])
  record('i6 duplicate URL dropped, shared-prefix handles distinguished', labelsOf(three).length === 2 && labelsOf(three).every(l => l.startsWith('Instagram, ')), labelsOf(three).join(' | '))
  const all: IconName[] = ['instagram', 'facebook', 'youtube', 'linkedin', 'x', 'tiktok', 'yelp', 'pinterest', 'phone', 'mail', 'map-pin', 'clock']
  record('i7 all 12 icons render as aria-hidden 24x24 currentColor svg', all.every(n => /viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*aria-hidden="true"/.test(iconSvg(n))), `${all.length} icons`)
}

async function rendered(html: string): Promise<void> {
  const r = new LocalRenderer()
  try {
    const rep = await r.render(html)
    const mine = (c: { tapFails: Array<{ selector: string }>; contrastFails: Array<{ selector: string }> }) => ({ tap: c.tapFails.filter(t => /^(a|li|span)/.test(t.selector)), con: c.contrastFails })
    const tap = rep.cells.flatMap(c => mine(c).tap.map(t => `${c.width}:${t.selector}`))
    record('r1 every link is at least 44x44 at all 9 widths in both schemes', tap.length === 0, tap.slice(0, 4).join(' ') || `${rep.cells.length} cells`)
    const over = rep.cells.filter(c => c.overflowPx > 1)
    record('r2 no horizontal overflow at any width', over.length === 0, over.map(c => `${c.width}px +${c.overflowPx}`).join(' ') || '320 to 1920')
    const con = rep.cells.filter(c => c.contrastFails.length > 0)
    record('r3 text contrast passes on the light surface and the dark band', con.length === 0, con.map(c => `${c.width}/${c.scheme}: ${c.contrastFails[0].selector} ${c.contrastFails[0].value}`).join(' | ') || `min ${Math.min(...rep.cells.map(c => c.minContrast)).toFixed(1)}:1`)
    const a = contrast(TOKENS.accent, TOKENS.bg), b = contrast(TOKENS.onBand, TOKENS.band)
    record('r4 icon colour is at least 3:1 on both grounds', a >= 3 && b >= 3, `accent on surface ${a.toFixed(1)}:1, on-band on band ${b.toFixed(1)}:1`)
    const dir = path.resolve(__dirname, '../../../research/pitch-pipeline/builds/icons')
    fs.mkdirSync(dir, { recursive: true })
    for (const [w, h] of [[1440, 640], [390, 900]]) {
      const shot = await r.screenshot?.(html, { width: w, height: h })
      if (!shot) continue
      const file = path.join(dir, `icons-${w}.png`)
      fs.writeFileSync(file, Buffer.from(shot.base64, 'base64'))
      out(`  screenshot ${file}`)
    }
  } finally { r.close() }
}

async function main(): Promise<void> {
  const f = loadFacts('www.stephen.photography')
  const socials = f.socials.map(s => s.value)
  out(`socials: ${socials.join(' ')}`)
  unit(socials)
  const addr = f.address ? [f.address.value.line, f.address.value.city, [f.address.value.region, f.address.value.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : null
  const html = hostPage(socials, { phone: f.phone?.value, email: f.email?.value, address: addr, hours: f.hours[0]?.value }, f.business.name.value)
  fs.mkdirSync(path.resolve(__dirname, '../../../research/pitch-pipeline/builds/icons'), { recursive: true })
  fs.writeFileSync(path.resolve(__dirname, '../../../research/pitch-pipeline/builds/icons/icons-host.html'), html)
  await rendered(html)
  const bad = rows.filter(x => !x[1])
  out(bad.length ? `\nRESULT: FAIL (${bad.length} of ${rows.length})` : `\nRESULT: PASS (${rows.length} checks)`)
  process.exit(bad.length ? 1 : 0)
}

main().catch((e: Error) => { out(`check crashed: ${e.stack ?? e.message}`); process.exit(2) })
