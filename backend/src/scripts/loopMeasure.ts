import fs from 'node:fs'
import { faceCover } from '../pitch/qa/faceCover'
import { fixDeadLinks } from '../pitch/oneShot/deadLinks'
import { normaliseImageLoading } from '../pitch/oneShot/imgLoading'
import path from 'node:path'
import { jsonLdScript } from '../pitch/build/jsonld'
import { DESIGN_JS } from '../pitch/qa/probeDesign'
import type { DesignProbe } from '../pitch/qa/probeDesign'
import type { LocalRenderer } from '../pitch/qa/localRenderer'
import { seoGateFailures } from '../pitch/seo/gate'
import { launchVariant, withSeoBlock } from '../pitch/seo/head'
import type { Facts } from '../pitch/types'

// Code-only measurement of a one-shot page: locked-rule checks, SEO gate, render probes, face and subject coverage in slices.
// Nothing here calls a model.

// What is specific to one client: its logo file, phone digits, brand accent and the one embed it may use (if any).
export interface LoopCtx { logo: string | null; telDigits: string; accentHex: string | null; allowedIframe: string | null }

export interface Defect { code: string; where: string; detail: string }
export interface Slice { y: number; png: Buffer; flagged: boolean }
export interface Measured { defects: Defect[]; notes: string[]; slices: Slice[]; seoFailures: number; finalHtml: string }

const eager = (html: string): string => html.replace(/loading=["']lazy["']/g, 'loading="eager"')
const IMAGES_ONLY = '<style id="__io">html,body{background:#fff!important}body *{visibility:hidden!important}img,picture,video{visibility:visible!important}</style>'
const shifted = (html: string, y: number, extra = ''): string => html.replace('</head>', `<style>html{transform:translateY(-${y}px)!important}</style>${extra}</head>`)

export function finalise(html: string, facts: Facts): { preview: string; launch: string } {
  const noLd = fixDeadLinks(normaliseImageLoading(html.replace(/<script[^>]*application\/ld\+json[\s\S]*?<\/script>\s*/gi, '')))
  // The page has no social links by design (phone is the only action), so the schema must not list them either.
  const ld = jsonLdScript(facts).replace(/,?"sameAs":\[[^\]]*\]/, '')
  const preview = withSeoBlock(noLd, facts).replace('</head>', `${ld}\n</head>`)
  return { preview, launch: launchVariant(preview, facts) }
}

function ruleDefects(html: string, facts: Facts, ctx: LoopCtx): Defect[] {
  const out: Defect[] = []
  const allowed = new Set<string>([...(ctx.logo ? [ctx.logo] : []), ...(facts.photos.hero ? [facts.photos.hero.url] : []), ...facts.photos.supporting.map(p => p.url)])
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = /src=["']([^"']+)["']/.exec(m[0])?.[1] ?? ''
    if (!allowed.has(src) && !src.startsWith('data:')) out.push({ code: 'image-not-ours', where: 'img', detail: src.slice(0, 90) })
    const alt = /\balt=["']([^"']*)["']/.exec(m[0])?.[1] ?? ''
    if (!alt) out.push({ code: 'alt-missing', where: src.slice(-40), detail: 'image has no alt text' })
    if (alt.length > 125) out.push({ code: 'alt-too-long', where: src.slice(-40), detail: `alt is ${alt.length} characters, max 125` })
  }
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']*)["']/gi)) if (!(m[1].startsWith('tel:') && m[1].replace(/\D/g, '').endsWith(ctx.telDigits)) && !m[1].startsWith('#')) out.push({ code: 'link-not-tel', where: 'a', detail: m[1].slice(0, 80) })
  if (/<form\b|<input\b|mailto:/i.test(html)) out.push({ code: 'form-or-email', where: 'page', detail: 'forms, inputs or mailto found' })
  const ext = [...html.matchAll(/<script\b[^>]*\ssrc=["'](https?:[^"']+)/gi)].map(m => m[1])
  if (ext.length) out.push({ code: 'external-script', where: 'script', detail: ext.join(', ').slice(0, 90) })
  const okFrame = ctx.allowedIframe
  for (const m of html.matchAll(/<iframe\b[^>]*src=["']([^"']+)["']/gi)) if (!okFrame || !m[1].startsWith(okFrame)) out.push({ code: 'iframe-not-allowed', where: 'iframe', detail: m[1].slice(0, 80) })
  for (const m of html.matchAll(/setAttribute\(['"]src['"],\s*['"](https?:\/\/[^'"]+)/g)) if (!okFrame || !m[1].startsWith(okFrame)) out.push({ code: 'external-embed', where: 'script', detail: 'script sets an external src: ' + m[1].slice(0, 60) })
  if ((html.match(/<h1\b/gi) ?? []).length !== 1) out.push({ code: 'h1-count', where: 'page', detail: 'there must be exactly one h1' })
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  const factText = JSON.stringify(facts)
  // two-digit numbers are mostly list indices and section numbers; claims worth checking have three or more digits
  const odd = [...new Set([...text.matchAll(/\b\d{3,}[\d,.]*/g)].map(m => m[0].replace(/[.,]$/, '')))].filter(n => !factText.includes(n) && n !== '0756')
  if (odd.length) out.push({ code: 'number-not-in-facts', where: 'text', detail: odd.slice(0, 6).join(', ') })
  return out
}

function hueOf(hex: string): { h: number; s: number } {
  const x = hex.length === 4 ? '#' + [...hex.slice(1)].map(c => c + c).join('') : hex
  const [r, g, b] = [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
  if (d === 0) return { h: 0, s: 0 }
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(mx + mn - 1) || 1) }
}

interface FaceOut { photoFrac: number; coverOfPhoto: number; salCovered: number | null; maxFaceCoveredPadded: number | null; faces: unknown[]; error?: string }

export async function measurePage(html: string, facts: Facts, r: LocalRenderer, work: string, ctx: LoopCtx): Promise<Measured> {
  fs.mkdirSync(work, { recursive: true })
  const defects = ruleDefects(html, facts, ctx)
  const notes: string[] = []
  const { preview } = finalise(html, facts)
  const seo = seoGateFailures(preview, facts, 'preview')
  for (const f of seo) defects.push({ code: String(f.check), where: String(f.selector ?? 'head'), detail: String(f.message) })

  const page = eager(html)
  let probe: DesignProbe | null = null
  for (const w of [1440, 390]) {
    // Lazy images below the fold have not started loading, so every image is made eager and awaited (5 s each) before judging it.
    const m = await r.probe<{ sw: number; vw: number; broken: number }>(page, w, `(async () => { const imgs = [...document.images]; imgs.forEach(i => { i.loading = 'eager' }); await Promise.all(imgs.map(i => i.complete ? 1 : new Promise(res => { i.addEventListener('load', res, { once: true }); i.addEventListener('error', res, { once: true }); setTimeout(res, 5000) }))); return { sw: document.documentElement.scrollWidth, vw: innerWidth, broken: imgs.filter(i => !i.complete || i.naturalWidth === 0).length } })()`)
    if (m.sw > m.vw + 1) defects.push({ code: 'overflow-x', where: `${w}px`, detail: `page is ${m.sw}px wide in a ${m.vw}px window` })
    if (m.broken) defects.push({ code: 'broken-images', where: `${w}px`, detail: `${m.broken} images did not load` })
  }
  probe = await r.probe<DesignProbe>(page, 1440, DESIGN_JS)
  const name = facts.business.name.value.toLowerCase()
  if (!probe.header || !(probe.header.img || probe.header.text.toLowerCase().includes(name))) defects.push({ code: 'header-no-name', where: 'header', detail: 'the header shows neither the business name nor the logo' })
  probe.sections.forEach((s, i) => { if (s.imbalance && s.imbalance.diff >= 250 && s.imbalance.ratio <= 0.7) defects.push({ code: 'columns-unbalanced', where: `section ${i + 1} at y ${s.top}`, detail: `side-by-side blocks differ by ${s.imbalance.diff}px (shorter is ${Math.round(s.imbalance.ratio * 100)}% of the taller)` }) })

  const docH = probe.docH
  const slices: Slice[] = []
  const step = 700
  for (let y = 0; y < Math.max(docH - 200, 1); y += step) {
    const a = await r.screenshot(shifted(page, y), { width: 1440, height: 900, scheme: 'light' })
    const b = await r.screenshot(shifted(page, y, IMAGES_ONLY), { width: 1440, height: 900, scheme: 'light' })
    const fa = path.join(work, `s${y}-n.png`), fb = path.join(work, `s${y}-i.png`)
    fs.writeFileSync(fa, Buffer.from(a.base64, 'base64')); fs.writeFileSync(fb, Buffer.from(b.base64, 'base64'))
    const o = (await faceCover(Buffer.from(a.base64, 'base64'), Buffer.from(b.base64, 'base64'))) as FaceOut
    let flagged = false
    const sec = probe.sections.findIndex(s => y + 450 >= s.top && y + 450 < s.top + s.h) + 1
    if ((o.maxFaceCoveredPadded ?? 0) >= 0.1) { flagged = true; defects.push({ code: 'face-covered', where: `y ${y} (section ${sec})`, detail: `text or a panel covers ${Math.round((o.maxFaceCoveredPadded ?? 0) * 100)}% of a face with margin` }) }
    else if ((o.salCovered ?? 0) >= 0.3 && o.photoFrac >= 0.25) { flagged = true; defects.push({ code: 'subject-covered', where: `y ${y} (section ${sec})`, detail: `text or a panel covers ${Math.round((o.salCovered ?? 0) * 100)}% of the photo's detail` }) }
    slices.push({ y, png: fs.readFileSync(fa), flagged })
  }
  // dedupe slice defects that repeat on overlapping slices
  const seen = new Set<string>()
  const unique = defects.filter(d => { const k = d.code + d.where.replace(/y \d+ /, ''); if (seen.has(k) && /covered/.test(d.code)) return false; seen.add(k); return true })

  const hexes = [...new Set([...html.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map(m => m[0].toLowerCase()))]
  const brandHue = ctx.accentHex ? hueOf(ctx.accentHex) : null
  const off = brandHue && brandHue.s > 0.15 ? hexes.filter(h => { const { h: hue, s } = hueOf(h); return s > 0.2 && Math.min(Math.abs(hue - brandHue.h), 360 - Math.abs(hue - brandHue.h)) > 30 }) : []
  notes.push(`palette: ${hexes.length} hex colours; ${brandHue && brandHue.s > 0.15 ? `hues far from the client's accent ${ctx.accentHex}: ${off.length ? off.join(' ') : 'none'}` : 'client accent is neutral, hue drift not checked'}`)
  notes.push(`page height ${docH}px, ${probe.sections.length} sections, header name/logo ${probe.header?.img ? 'logo image' : 'text'}`)
  return { defects: unique, notes, slices, seoFailures: seo.length, finalHtml: preview }
}
