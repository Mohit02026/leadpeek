import type { EvalFailure, Facts } from '../types'
import { visibleText } from '../../lib/pitchQa'
import { allElements, El, ownText, parseHtml } from '../kit/htmlReader'
import { decode, fail } from './context'

// anti-ai-qa.md Part A, the triggers that can be decided from the source. Contrast,
// overflow, page errors and native form submits are measured by the renderer.

export const fullText = (el: El): string => [ownText(el), ...el.children.map(fullText)].join(' ').replace(/\s+/g, ' ').trim()
const norm = (s: string): string => decode(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase()

const CONTROLS = new Set(['a', 'button', 'summary'])

function accessibleName(el: El): string {
  const img = allElements(el).find(c => c.tag === 'img' && c.attrs.alt)?.attrs.alt ?? ''
  const svg = allElements(el).find(c => c.tag === 'svg' && (c.attrs['aria-label'] || c.attrs.title))
  return [el.attrs['aria-label'], el.attrs.title, el.attrs['aria-labelledby'], fullText(el), img, svg?.attrs['aria-label']].filter(Boolean).join('')
}

function nameFailures(els: El[]): EvalFailure[] {
  const out: EvalFailure[] = []
  for (const el of els) {
    const control = CONTROLS.has(el.tag) && (el.tag !== 'a' || el.attrs.href !== undefined)
    if (control && !accessibleName(el).trim()) out.push(fail('a11y-name', 'block', `<${el.tag}> has no accessible name`, { selector: el.tag + el.classes.map(c => `.${c}`).join('') }))
    const field = ['input', 'select', 'textarea'].includes(el.tag) && !/^(hidden|submit|button)$/.test(el.attrs.type ?? '')
    const labelled = el.attrs['aria-label'] || el.attrs['aria-labelledby'] || el.attrs.title || (el.attrs.id && els.some(l => l.tag === 'label' && l.attrs.for === el.attrs.id)) || els.some(l => l.tag === 'label' && allElements(l).includes(el))
    if (field && !labelled) out.push(fail('a11y-name', 'block', `<${el.tag} name="${el.attrs.name ?? ''}"> has no label`, { selector: `${el.tag}[name="${el.attrs.name ?? ''}"]` }))
  }
  return out
}

function motionFailures(html: string): EvalFailure[] {
  const out: EvalFailure[] = []
  const moves = /@keyframes|transition\s*:|animation\s*:|scroll-behavior\s*:\s*smooth|\.animate\(/.test(html)
  if (moves && !/prefers-reduced-motion/i.test(html)) out.push(fail('a11y-reduced-motion', 'block', 'the page moves but has no prefers-reduced-motion path', { selector: 'style' }))
  const focus = /:focus-visible|:focus\b/.test(html)
  const stripped = /:focus(-visible)?[^{]*\{[^}]*outline\s*:\s*(none|0)\b/i.test(html) && !/:focus(-visible)?[^{]*\{[^}]*(box-shadow|border)/i.test(html)
  if (!focus || stripped) out.push(fail('a11y-focus', 'block', 'no visible focus style (add :focus-visible with an outline)', { selector: 'style' }))
  return out
}

function labelFailures(html: string): EvalFailure[] {
  const text = visibleText(html)
  const ok = /exchange four/i.test(text) && /not the live site/i.test(text)
  return ok ? [] : [fail('concept-label', 'block', 'the label "Redesign concept by Exchange Four for <client>. Not the live site." is missing', { selector: 'footer' })]
}

// ownText() turns every entity into a space, so "&amp;" in a verbatim review read as a
// gap and the quote looked fabricated (C7). Quotes are read with entities decoded, and
// both sides go through the same norm().
const decodedText = (el: El): string => (el.tag === 'script' || el.tag === 'style' ? '' : [decode(decode(el.text)), ...el.children.map(decodedText)].join(' '))

function testimonialFailures(root: El, f: Facts): EvalFailure[] {
  const quotes = allElements(root).filter(e => e.tag === 'blockquote' || e.classes.some(c => /testimonial|review-quote/.test(c)))
  const known = f.reviews.map(r => norm(decode(r.value.text)))
  const out: EvalFailure[] = []
  for (const q of quotes) {
    const t = norm(decodedText(q)).replace(/^"|"$/g, '').trim()
    if (t && !known.some(k => k.includes(t) || t.includes(k))) out.push(fail('fabricated-testimonial', 'block', `quote not in Facts reviews: "${t.slice(0, 70)}"`, { selector: 'blockquote' }))
  }
  return out
}

// A number the Facts do not contain, used as a stat, price or years in business.
function statFailures(html: string, f: Facts): EvalFailure[] {
  const text = decode(visibleText(html))
  const facts = JSON.stringify(f).toLowerCase()
  const patterns: RegExp[] = [/\$\s?\d[\d,.]*/g, /\b\d{1,3}\s?%/g, /\b(?:since|est\.?|established)\s+((?:19|20)\d{2})\b/gi, /\b(\d+)\+?\s+years\b/gi]
  const out: EvalFailure[] = []
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const token = (m[1] ?? m[0]).replace(/[^\d]/g, '')
      if (token && !facts.includes(token)) out.push(fail('invented-stat', 'block', `"${m[0]}" is not in Facts (no invented prices, percentages or years)`))
    }
  }
  return out
}

function hostOf(u: string): string {
  try { return new URL(u).host.replace(/^www\./, '') } catch { return '' }
}

const trim = (u: string): string => u.replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase()

// Internal links must exist on the client's site. Needs the crawl's URL list.
function urlFailures(root: El, f: Facts, known?: string[]): EvalFailure[] {
  if (!known) return []
  const have = new Set([...known, f.business.url, ...f.services.map(s => s.value.url ?? '')].filter(Boolean).map(trim))
  const host = hostOf(f.business.url)
  const hrefs = allElements(root).filter(e => e.tag === 'a' && e.attrs.href && hostOf(e.attrs.href) === host).map(e => e.attrs.href)
  return [...new Set(hrefs)].filter(h => !have.has(trim(h))).map(h => fail('invented-url', 'block', `link to a URL the crawl never saw: ${h}`, { selector: `a[href="${h}"]` }))
}

export function partAFailures(html: string, f: Facts, known?: string[]): EvalFailure[] {
  const root = parseHtml(html)
  return [...nameFailures(allElements(root)), ...motionFailures(html), ...labelFailures(html), ...testimonialFailures(root, f), ...statFailures(html, f), ...urlFailures(root, f, known)]
}
