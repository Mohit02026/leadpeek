import { visibleText } from './pitchQa'
import { TOKEN_RE } from './pitchTokens'

// Static half of the eval: measurable richness, craft and AI-tell criteria from
// ai/pitchRubric.ts. It reads the HTML only. Rendered measurements (overflow,
// contrast, tap targets) live in scripts/evalPitch.ts because they need a browser.

export interface EvalResult { id: string; ok: boolean; detail: string }

const count = (html: string, re: RegExp) => (html.match(re) ?? []).length
const px = (v: string): number => (/rem|em/.test(v) ? parseFloat(v) * 16 : parseFloat(v))

// Pages built on a design system write font-size: var(--f7). Resolve it to the
// first value the variable is given.
function resolveVars(html: string, value: string): string {
  return value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_m, name: string) => new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(html)?.[1].trim() ?? '')
}

function heroFontPx(html: string): number {
  const rule = /(?:^|[}\s])[^{}]*h1[^{}]*\{([^}]*)\}/gi
  let best = 0
  for (const m of html.matchAll(rule)) {
    const size = resolveVars(html, /font-size:\s*([^;]+);/.exec(m[1])?.[1] ?? '')
    const nums = [...size.matchAll(/([\d.]+)(rem|em|px)/g)].map(n => px(n[0]))
    if (nums.length) best = Math.max(best, ...nums)
  }
  return best
}

function bodyFontPx(html: string): number {
  const raw = /body\s*\{[^}]*font-size:\s*([^;]+);/i.exec(html)?.[1] ?? ''
  const size = /([\d.]+(?:rem|em|px))/.exec(resolveVars(html, raw))?.[1]
  return size ? px(size) : 16
}

const sections: (h: string) => EvalResult = h => {
  const n = count(h, /<section\b/gi)
  return { id: 'sections', ok: n >= 6, detail: `${n} sections` }
}

const copy: (h: string) => EvalResult = h => {
  const words = visibleText(h).replace(TOKEN_RE, ' ').split(/\s+/).filter(w => /[a-z]{2,}/i.test(w)).length
  return { id: 'copy', ok: words >= 350, detail: `${words} words of copy outside tokens` }
}

const media: (h: string) => EvalResult = h => {
  // The hero is whatever opens the page: everything from <main> (or <body>) up to
  // the second section, so it works whatever the hero is called.
  const from = Math.max(h.search(/<main\b/i), h.search(/<body\b/i), 0)
  const rest = h.slice(from)
  const second = [...rest.matchAll(/<section\b/gi)][1]?.index ?? 6000
  const hero = rest.slice(0, second)
  const has = /<(img|video|canvas)\b|<svg\b[\s\S]*?<(path|circle|rect|polygon)/i.test(hero)
  return { id: 'media', ok: has, detail: has ? 'hero has media' : 'hero is type and flat colour only' }
}

const interaction: (h: string) => EvalResult = h => {
  const scripted = count(h, /addEventListener|IntersectionObserver|requestAnimationFrame|scrollTo|\.animate\(/g)
  const css = count(h, /@keyframes|transition:/g)
  return { id: 'interaction', ok: scripted >= 2 && css >= 3, detail: `${scripted} scripted hooks, ${css} CSS motion rules` }
}

// A page counts a fact whether it arrives as a {{token}} (reusable template) or
// is written out (finished page for one client).
const hasToken = (h: string, t: string) => new RegExp(`\\{\\{\\s*${t}\\s*\\}\\}`).test(h)

const contentDepth: (h: string) => EvalResult = h => {
  const text = visibleText(h)
  const facts: Array<[string, boolean]> = [
    ['services', hasToken(h, 'service_3') || count(h, /<a\b[^>]*class=["'][^"']*\brow\b/gi) >= 4],
    ['rating', hasToken(h, 'rating') || /\b\d\.\d\b[^.]{0,40}(stars?|rating|Google)/i.test(text)],
    ['reviews', hasToken(h, 'review_count') || /\b\d{2,}\s+(Google\s+)?reviews\b/i.test(text)],
    ['address', hasToken(h, 'address') || /\b\d{2,5}\s+[A-Z][\w.]*(\s+[\w.]+){0,3},?\s+(Suite|Ste|Unit)?[^.]{0,20}\b[A-Z]{2}\s+\d{5}\b/.test(text)],
    ['phone', hasToken(h, 'phone') || /href=["']tel:/i.test(h)],
    ['hours', /\b(mon|monday)\b[^.]{0,40}\b\d{1,2}(:\d\d)?\s*(a\.?m\.?|am|pm|p\.?m\.?)/i.test(text)],
  ]
  const present = facts.filter(([, ok]) => ok).map(([n]) => n)
  return { id: 'content-depth', ok: present.length >= 5, detail: `${present.length} of 6 client facts present (${present.join(', ')})` }
}

const typeScale: (h: string) => EvalResult = h => {
  const hero = heroFontPx(h)
  const ratio = hero / bodyFontPx(h)
  return { id: 'type-scale', ok: ratio >= 5, detail: `hero ${Math.round(hero)}px vs body ${bodyFontPx(h)}px = ${ratio.toFixed(1)}x` }
}

const families: (h: string) => EvalResult = h => {
  const names = new Set([...h.matchAll(/family=([A-Za-z+]+)/g)].map(m => m[1].replace(/\+/g, ' ')))
  return { id: 'type-families', ok: names.size <= 2, detail: `${names.size} families: ${[...names].join(', ')}` }
}

const palette: (h: string) => EvalResult = h => {
  const colors = new Set((h.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) ?? []).map(c => c.toLowerCase()))
  return { id: 'palette', ok: colors.size <= 12, detail: `${colors.size} distinct hex colours` }
}

const centered: (h: string) => EvalResult = h => {
  const hero = /\.hero[^{]*\{[^}]*\}/i.exec(h)?.[0] ?? ''
  const buttons = count(h.slice(0, 6000), /class=["'][^"']*(btn|pill|button)/gi)
  const bad = /text-align:\s*center/.test(hero) && buttons >= 2
  return { id: 'tell-centered', ok: !bad, detail: bad ? 'centred hero with two buttons' : 'not a centred two-button hero' }
}

const cards: (h: string) => EvalResult = h => {
  const bad = /repeat\(\s*3\s*,|grid-template-columns:\s*(1fr\s+){2}1fr/i.test(h) && count(h, /class=["'][^"']*card/gi) >= 3
  return { id: 'tell-cards', ok: !bad, detail: bad ? 'three-up identical card grid' : 'no repeated card row' }
}

const chrome: (h: string) => EvalResult = h => {
  const text = visibleText(h)
  // Eyebrow-style tracking is wide (0.12em and up). Light tracking on nav and
  // buttons is normal, so only wide tracked caps count, and only when repeated.
  const wideCaps = (h.match(/\{[^}]*text-transform:\s*uppercase[^}]*\}/gi) ?? []).filter(r => /letter-spacing:\s*(\.1[2-9]|\.[2-9]|[1-9]\.?\d*)\d*em/i.test(r)).length
  const found = [
    wideCaps >= 2 ? 'tracked caps eyebrows' : '',
    /(^|\s)0[1-9](\s|$)/.test(text) ? '01/02/03 markers' : '',
    /→|⟶|➔/.test(text) ? 'arrows on links' : '',
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text) ? 'emoji icons' : '',
  ].filter(Boolean)
  return { id: 'tell-chrome', ok: !found.length, detail: found.length ? found.join(', ') : 'none found' }
}

const gradients: (h: string) => EvalResult = h => {
  const n = count(h, /(linear|radial|conic)-gradient\(/g)
  const glow = /aurora|glow|mesh-gradient|blur\(\s*(8\d|9\d|\d{3})px/i.test(h)
  return { id: 'tell-gradient', ok: n <= 2 && !glow, detail: `${n} gradients${glow ? ', glow/aurora present' : ''}` }
}

// The skill's generic skeleton is: split/centred hero, card grid, icon features,
// tabs, testimonial or FAQ cards, booking card. Section names like "hero" or
// "contact" appear on every page, so only the card-style structures count.
const SKELETON_MARKS: Array<[string, RegExp]> = [
  ['card grid', /class=["'][^"']*\b(card|cards)\b/i],
  ['icon features', /class=["'][^"']*\b(feature|features|icon|icons)\b/i],
  ['tabs', /role=["']tab(list)?["']|class=["'][^"']*\btabs?\b/i],
  ['testimonial cards', /class=["'][^"']*\b(testimonial|testimonials)\b/i],
  ['FAQ cards', /class=["'][^"']*\bfaq\b|<details\b/i],
  ['carousel', /class=["'][^"']*\b(carousel|slider|swiper)\b/i],
]

const skeleton: (h: string) => EvalResult = h => {
  const found = SKELETON_MARKS.filter(([, re]) => re.test(h)).map(([name]) => name)
  return { id: 'tell-skeleton', ok: found.length < 2, detail: found.length ? `generic structures: ${found.join(', ')}` : 'no generic card-style structures' }
}

const STATIC = [sections, copy, media, interaction, contentDepth, typeScale, families, palette, centered, cards, chrome, gradients, skeleton]

export function evalStatic(html: string): EvalResult[] {
  return STATIC.map(check => check(html))
}
