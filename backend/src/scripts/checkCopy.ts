import { readFileSync } from 'fs'
import path from 'path'
import { Facts } from '../pitch/types'
import { fallbackLines, validateCopy } from '../pitch/validateCopy'
import type { CopyIssue } from '../pitch/validateCopy'

// Card B5 done-when check (offline, no model).
// Usage: npx ts-node --transpile-only src/scripts/checkCopy.ts
// Exits non-zero on any failure.

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const GOLDEN = path.join(ROOT, 'golden')
const HOSTS = ['www.conwayelectric.com', 'juanandonlyplumber.com', 'www.trianglecrc.com', 'www.stephen.photography']
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failed = 0
const expect = (ok: boolean, label: string): void => { out(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failed++ }

const loadFacts = (host: string): Facts => Facts.parse(JSON.parse(readFileSync(path.join(GOLDEN, host, 'facts.json'), 'utf8')))
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const page = (body: string, title = 'Conway Electric'): string => `<!doctype html><html lang="en"><head><title>${title}</title></head><body>${body}</body></html>`
const show = (i: CopyIssue): string => `  [${i.kind}] "${i.text}" @ ${i.selector ?? '?'}`
const byKind = (issues: CopyIssue[]): string => {
  const n: Record<string, number> = {}
  for (const i of issues) n[i.kind] = (n[i.kind] ?? 0) + 1
  return Object.keys(n).length ? Object.entries(n).map(([k, v]) => `${k}=${v}`).join(' ') : 'none'
}

// ---------- (a) hand-built reference pages ----------
// Issues found in the hand-built pages that are real findings, not rule faults.
// Anything not listed here fails the check. See log.md B5 for the reasoning.
interface Known { kind: CopyIssue['kind']; has: string; why: string }
const CONWAY_KNOWN: Known[] = [
  { kind: 'banned-claim', has: 'since 1977', why: 'page states a founding year; Facts records no figure (tagline says over 40 years)' },
  { kind: 'unsourced-number', has: '1977', why: 'same claim' },
  { kind: 'unsourced-number', has: '85', why: '85 ft boom truck is not recorded in Facts' },
]
const JUAN_KNOWN: Known[] = [
  { kind: 'unsourced-number', has: '7', why: 'emergency calls 5pm to 7am is on the live site; Facts hours have no 7am and Facts flags the after-hours wording as unverified' },
  { kind: 'unsourced-name', has: 'texas state board', why: 'regulator named on the live site; Facts license quote is only M45228' },
  { kind: 'unsourced-name', has: 'plumbing examiners', why: 'same' },
]

function checkReference(label: string, file: string, host: string, known: Known[]): void {
  const html = readFileSync(path.join(ROOT, 'reference-build', file), 'utf8')
  const issues = validateCopy(html, loadFacts(host))
  out(`\n== (a) ${label}: ${issues.length} issues (${byKind(issues)})`)
  const unexplained = issues.filter(i => !known.some(k => k.kind === i.kind && i.text.toLowerCase().includes(k.has)))
  for (const i of issues) {
    const k = known.find(x => x.kind === i.kind && i.text.toLowerCase().includes(x.has))
    out(`${show(i)}${k ? `\n      real finding: ${k.why}` : '\n      UNEXPLAINED'}`)
  }
  expect(unexplained.length === 0, `${label}: every issue is a justified finding`)
}

// ---------- (b) synthetic bad snippets ----------
interface Bad { label: string; html: string; kind: CopyIssue['kind'] }
const longH1 = Array.from({ length: 60 }, (_, i) => (i % 2 ? 'wires' : 'cables')).join(' ')
const BAD: Bad[] = [
  { label: 'Licensed, bonded and insured', html: '<p>Licensed, bonded and insured electricians.</p>', kind: 'banned-claim' },
  { label: 'over 30 years (Facts says 40)', html: '<p>Serving Albuquerque for over 30 years.</p>', kind: 'banned-claim' },
  { label: 'over 30 years: number', html: '<p>Serving Albuquerque for over 30 years.</p>', kind: 'unsourced-number' },
  { label: 'since 1999', html: '<p>Family wiring since 1999.</p>', kind: 'banned-claim' },
  { label: 'Call 505-555-0199', html: '<a class="cta" href="#">Call 505-555-0199</a>', kind: 'unsourced-number' },
  { label: 'Smith Brothers Electric', html: '<h2>Smith Brothers Electric</h2>', kind: 'unsourced-name' },
  { label: 'Smith Brothers Electric mid-sentence', html: '<p>We trained under Smith Brothers Electric first.</p>', kind: 'unsourced-name' },
  { label: 'place not in Facts', html: '<p>We also drive out to Santa Fe on request.</p>', kind: 'unsourced-name' },
  { label: 'Best electricians in town', html: '<h2>Best electricians in town</h2>', kind: 'banned-claim' },
  { label: '24/7 emergency', html: '<p>Emergency repairs, 24/7.</p>', kind: 'banned-claim' },
  { label: 'free estimates', html: '<p>Call for free estimates.</p>', kind: 'banned-claim' },
  { label: 'award-winning', html: '<p>Our award-winning crew.</p>', kind: 'banned-claim' },
  { label: '100% satisfaction', html: '<p>100% satisfaction on every job.</p>', kind: 'banned-claim' },
  { label: 'unsourced price', html: '<p>Service calls from $89.</p>', kind: 'unsourced-number' },
  { label: 'unsourced percent', html: '<p>Most panels are done in 98 percent of cases.</p>', kind: 'unsourced-number' },
  { label: '60-word H1', html: `<h1>${longH1}</h1>`, kind: 'too-long' },
  { label: '5-word button', html: '<a class="btn" href="#">Get a quote from us now</a>', kind: 'too-long' },
  { label: '50-word lede', html: `<h1>Electricians</h1><p class="lede">${'wire '.repeat(50)}</p>`, kind: 'too-long' },
  { label: '50-word section intro', html: `<h2>Services</h2><p>${'wire '.repeat(50)}</p>`, kind: 'too-long' },
  { label: 'lorem ipsum', html: '<p>Lorem ipsum dolor sit amet.</p>', kind: 'placeholder' },
  { label: 'template token', html: '<h1>{{business_name}} in town</h1>', kind: 'placeholder' },
  { label: 'emoji icon', html: '<li>⚡ Fast panel work</li>', kind: 'placeholder' },
  { label: 'TODO', html: '<p>TODO write the about text</p>', kind: 'placeholder' },
  { label: 'bracket placeholder', html: '<p>[...]</p>', kind: 'placeholder' },
  { label: 'claim in meta description', html: '', kind: 'banned-claim' },
]
// Clean text must raise nothing, including wording quoted from Facts.
const GOOD: Array<{ label: string; html: string }> = [
  { label: 'tagline quoted from Facts (over 40 years)', html: '<p>Providing Quality Residential and Commercial Electric Services for Over 40 years</p>' },
  { label: 'service name that says Licensed (exact, from Facts)', html: '<li>Licensed Electrician Services</li>' },
  { label: 'phone in another format', html: '<a class="cta" href="#">Call (505) 344 6096</a>' },
  { label: 'hours from Facts', html: '<p>Office hours Mon-Fri 8:00 am-5:00 pm.</p>' },
  { label: 'plain paragraph with city and areas', html: '<p>Electricians for Albuquerque, Rio Rancho and Bernalillo homes.</p>' },
  { label: 'concept label with year and Exchange Four', html: '<p>Redesign concept by Exchange Four for Conway Electric, 2026. Not the live site.</p>' },
]

function checkBad(): void {
  out('\n== (b) synthetic snippets (Conway Electric facts)')
  const facts = loadFacts('www.conwayelectric.com')
  for (const b of BAD) {
    const html = b.html || '<!doctype html><html lang="en"><head><title>Conway Electric</title><meta name="description" content="Conway Electric: the best electricians, insured."></head><body><p>Hello</p></body></html>'
    const issues = validateCopy(html, facts)
    expect(issues.some(i => i.kind === b.kind), `${b.label} -> ${b.kind}${issues.length ? ` (${byKind(issues)})` : ''}`)
  }
  for (const g of GOOD) {
    const issues = validateCopy(page(g.html), facts)
    expect(issues.length === 0, `clean: ${g.label}${issues.length ? `\n${issues.map(show).join('\n')}` : ''}`)
  }
}

// ---------- (c) fallback lines pass the validator ----------
function fallbackPage(host: string): { html: string; words: Record<string, number> } {
  const f = fallbackLines(loadFacts(host))
  const sections = Object.entries(f.sectionIntros).map(([k, v]) => `<h2>${esc(k)}</h2><p>${esc(v)}</p>`).join('')
  const body = `<h1>${esc(f.heroLine)}</h1><a class="cta" href="#">${esc(f.ctaLabel)}</a>${sections}`
  const html = `<!doctype html><html lang="en"><head><title>${esc(f.heroLine)}</title><meta name="description" content="${esc(f.metaDescription)}"></head><body>${body}</body></html>`
  return { html, words: { hero: f.heroLine.split(/\s+/).length, cta: f.ctaLabel.split(/\s+/).length, meta: f.metaDescription.length } }
}

function checkFallbacks(): void {
  out('\n== (c) fallbackLines')
  for (const host of HOSTS) {
    const { html, words } = fallbackPage(host)
    const issues = validateCopy(html, loadFacts(host))
    expect(issues.length === 0 && words.hero <= 12 && words.cta <= 4 && words.meta <= 155, `${host}: fallback page clean (hero ${words.hero}w, cta ${words.cta}w, meta ${words.meta} chars)${issues.length ? `\n${issues.map(show).join('\n')}` : ''}`)
  }
  const f = fallbackLines(loadFacts('www.conwayelectric.com'))
  out(`  sample hero: ${f.heroLine}\n  sample meta: ${f.metaDescription}\n  sample cta: ${f.ctaLabel}\n  intro keys: ${Object.keys(f.sectionIntros).join(', ')}`)
}

// ---------- (d) counts over all four hand-verified sites ----------
function checkCounts(): void {
  out('\n== (d) counts per site')
  const universal = '<p>Licensed, bonded and insured. Best in town, 24/7. Call 505-555-0199. Smith Brothers Electric.</p>'
  for (const host of HOSTS) {
    const facts = loadFacts(host)
    const fb = validateCopy(fallbackPage(host).html, facts)
    const bad = validateCopy(page(universal, facts.business.name.value), facts)
    const home = readFileSync(path.join(GOLDEN, host, 'pages', '01-home.html'), 'utf8')
    const live = validateCopy(home, facts)
    out(`  ${host}\n    fallback page: ${fb.length} issues\n    universal bad snippet: ${byKind(bad)}\n    client's own home page (info only): ${live.length} issues (${byKind(live)})`)
    expect(fb.length === 0 && bad.some(i => i.kind === 'banned-claim') && bad.some(i => i.kind === 'unsourced-number') && bad.some(i => i.kind === 'unsourced-name'), `${host}: fallback clean, bad snippet caught in all three kinds`)
  }
}

// ---------- (e) UI action labels (card TT2) ----------
// A button or heading may open with a navigation word; a name after it still needs Facts.
function checkUiLabels(): void {
  out('\n== (e) UI action labels at the start of heroes, buttons and headings')
  const conway = loadFacts('www.conwayelectric.com')
  const hero = (cta: string): string => page(`<section class="hero"><h1>Electricians in Albuquerque</h1>${cta}</section>`)
  // "Call Now to book" in a sentence-case heading was flagged for "Now" before this rule.
  for (const cta of ['<a class="btn" href="#">Call</a>', '<a class="btn" href="#">Book Now</a>', '<a class="btn" href="#">Get a Quote</a>', '<a class="btn" href="#">Request a Quote</a>', '<a class="btn" href="#">Call Now</a>', '<h2>Call Now to book</h2>']) {
    const issues = validateCopy(hero(cta), conway)
    expect(issues.length === 0, `hero label ${cta.replace(/<[^>]+>/g, '')} passes${issues.length ? `\n${issues.map(show).join('\n')}` : ''}`)
  }
  // "Free" is a price promise: the label fails unless Facts says free estimates.
  const freeCta = hero('<a class="btn" href="#">Get a Free Quote</a>')
  expect(validateCopy(freeCta, conway).some(i => i.kind === 'banned-claim'), 'Get a Free Quote fails when Facts has no free estimate (Conway)')
  const freeFacts: Facts = { ...conway, tagline: conway.tagline && { ...conway.tagline, value: 'Free quotes on every job' } }
  expect(!validateCopy(freeCta, freeFacts).some(i => i.kind === 'banned-claim'), 'Get a Free Quote passes when Facts states free quotes')
  const BAD_LABELS: Array<{ label: string; html: string }> = [
    { label: 'Call Acme Plumbing (invented name in a button)', html: '<a class="btn" href="#">Call Acme Plumbing</a>' },
    { label: 'Call Callahan Brothers (not in Facts)', html: '<a class="btn" href="#">Call Callahan Brothers</a>' },
    { label: 'Callahan Brothers as a heading', html: '<h2>Callahan Brothers</h2>' },
    { label: 'Book Now Acme Plumbing (name after label)', html: '<a class="btn" href="#">Book Now Acme Plumbing</a>' },
  ]
  for (const b of BAD_LABELS) {
    const issues = validateCopy(page(b.html), conway)
    expect(issues.some(i => i.kind === 'unsourced-name' && /callahan|acme/i.test(i.text)), `${b.label} -> unsourced-name (${byKind(issues)})`)
  }
  const noHours: Facts = { ...conway, hours: [] }
  expect(validateCopy(page('<p>Office hours Mon-Fri 8:00 am-5:00 pm.</p>'), noHours).some(i => i.kind === 'unsourced-name'), 'day abbreviation Mon is unsourced when Facts has no hours')
  expect(validateCopy(page('<p>Office hours Mon-Fri 8:00 am-5:00 pm.</p>'), conway).length === 0, 'day abbreviations pass when Facts holds hours')
}

// A verbatim review directly under an H2 is quoted from Facts, so the 45-word intro limit does not apply.
function checkReviewIntros(): void {
  out('\n== (f) verbatim review as a section intro')
  const stephen = loadFacts('www.stephen.photography')
  const name = stephen.business.name.value
  const text = stephen.reviews.reduce((a, b) => (b.value.text.split(/\s+/).length > a.value.text.split(/\s+/).length ? b : a)).value.text
  const intro = (body: string, facts: Facts = stephen): CopyIssue[] => validateCopy(page(`<h2>What clients say</h2>${body}`, name), facts)
  const longIssues = intro(`<p>${esc(text)}</p>`)
  expect(!longIssues.some(i => i.kind === 'too-long') && longIssues.length === 0, `verbatim review (${text.split(/\s+/).length} words) after an H2 passes${longIssues.length ? `\n${longIssues.map(show).join('\n')}` : ''}`)
  expect(!intro(`<p>“${esc(text)}”</p>`).some(i => i.kind === 'too-long'), 'same review inside curly quotes passes the intro limit')
  const edited = text.replace(/^\S+/, 'They')
  expect(intro(`<p>${esc(edited)}</p>`).some(i => i.kind === 'too-long'), 'a review with one word changed is not verbatim: intro limit applies')
  const plain = Array.from({ length: 60 }, (_, i) => (i % 2 ? 'wire' : 'cable')).join(' ')
  expect(validateCopy(page(`<h2>Services</h2><p>${plain}</p>`), loadFacts('www.conwayelectric.com')).some(i => i.kind === 'too-long'), 'a 60-word non-review intro still fails the intro limit')
}

checkReference('conway_c0.html', 'conway_c0.html', 'www.conwayelectric.com', CONWAY_KNOWN)
checkReference('index_v3.html', 'index_v3.html', 'juanandonlyplumber.com', JUAN_KNOWN)
checkBad()
checkFallbacks()
checkCounts()
checkUiLabels()
checkReviewIntros()
out(`\n${failed === 0 ? 'ALL CHECKS PASSED' : `${failed} CHECK(S) FAILED`}`)
process.exit(failed === 0 ? 0 : 1)
