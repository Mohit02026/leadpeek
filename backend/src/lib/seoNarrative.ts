import type { BacklinkStats, Profile, RankedKeyword } from './seoParsers'
import type { SiteChecks } from '../services/siteChecks'

// All report copy is rule-based for now: every sentence is built from data we
// actually have, and a section is skipped when its data is missing. This is
// the seam where an AI writer can replace the templates later.

export type Tone = 'good' | 'bad'

export interface KeywordRow {
  keyword: string
  volume: number | null
  mapPosition: number | null
  organicRank: number | null
  winners: string[]
}

export interface NarrativeFinding {
  severity: 'critical' | 'warning' | 'info'
  title: string
  type: string
  count: number
  fix: string
  urls: string[]
}

export interface NarrativeInput {
  domain: string
  businessName: string
  city: string
  businessType: string
  pagesCrawled: number
  junkUrls: string[]
  findings: NarrativeFinding[]
  keywords: KeywordRow[]
  profile: Profile | null
  backlinks: BacklinkStats | null
  ranked?: RankedKeyword[]
  site: SiteChecks | null
}

export interface Card { kicker: string; title: string; text: string }
export interface Stat { value: string; label: string; text: string; tone: Tone }
export interface PlanStep { when: string; title: string; detail: string }
export interface TrackingRow { what: string; today: string; target: string }

export interface Narrative {
  coverLines: string[]
  coverGold: string
  intro: string
  chips: string[]
  shortHeadline: string[]
  stats: Stat[]
  fixToday: { title: string; text: string }
  working: string
  notWorking: string
  standHeadline: string[]
  standCallout: string
  websiteHeadline: string[]
  websiteIntro: string
  websiteCards: Card[]
  planIntro: string
  plan: PlanStep[]
  tracking: TrackingRow[]
}

const fmt = (n: number) => n.toLocaleString('en-US')
const short = (raw: string) => {
  const u = raw.split(' ')[0]
  try { const p = new URL(u).pathname || '/'; return p.length > 40 ? `${p.slice(0, 39)}…` : p } catch { return u.slice(0, 40) }
}
const digits = (s: string) => s.replace(/\D/g, '').slice(-10)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 'S'}`
const WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN']

function stats(i: NarrativeInput) {
  const kw = i.keywords
  const top10 = kw.filter(k => k.organicRank !== null && k.organicRank <= 10).length
  const inMap = kw.filter(k => k.mapPosition !== null && k.mapPosition <= 3).length
  const issues = i.findings.filter(f => f.severity !== 'info').length
  return { kw: kw.length, top10, inMap, issues, critical: i.findings.filter(f => f.severity === 'critical').length }
}

function phoneMismatch(i: NarrativeInput): { gbp: string; site: string[] } | null {
  const gbp = i.profile?.phone
  const site = i.site
  if (!gbp || !site || site.pagesFetched === 0 || site.phones.length === 0) return null
  return site.phones.some(p => digits(p) === digits(gbp)) ? null : { gbp, site: site.phones.slice(0, 3) }
}

function noSchema(i: NarrativeInput): boolean {
  return !!i.site && i.site.pagesFetched > 0 && !i.site.hasLocalBusinessSchema
}

function fixToday(i: NarrativeInput): { title: string; text: string } {
  const mismatch = phoneMismatch(i)
  if (mismatch) {
    return {
      title: "Your Google phone number isn't on your website.",
      text: `Your Google profile lists ${mismatch.gbp}, but the pages we checked only show ${mismatch.site.join(', ')}. Google compares the two, and a mismatch weakens trust in both. Put the same number on your contact page and in your footer.`,
    }
  }
  if (noSchema(i)) {
    return {
      title: "Google can't tell what kind of business you are.",
      text: `None of the ${i.site?.pagesFetched} pages we checked carry LocalBusiness code. That code is how a page tells Google, in plain data, your business type, address, phone and hours. It is a one-time fix on your home and contact pages.`,
    }
  }
  const critical = i.findings.find(f => f.severity === 'critical') ?? i.findings[0]
  if (critical) return { title: critical.title + '.', text: critical.fix || 'Fix this first; it affects how Google reads the page.' }
  return { title: 'Nothing urgent.', text: `We found no critical problems on ${i.domain}. The plan below is about growing what already works.` }
}

function working(i: NarrativeInput): string {
  const s = stats(i)
  const parts: string[] = []
  if (i.profile?.reviews && i.profile.reviews >= 25 && i.profile.rating) parts.push(`${fmt(i.profile.reviews)} Google reviews at ${i.profile.rating.toFixed(1)} stars.`)
  if (s.top10 > 0) parts.push(`Your site is on page one for ${s.top10} of the ${s.kw} searches we checked.`)
  if (s.inMap > 0) parts.push(`You are in the map pack for ${s.inMap} of them.`)
  const rank = (i.ranked ?? []).slice(0, 2).map(r => `"${r.keyword}" (#${r.rank})`)
  if (rank.length) parts.push(`You already rank for ${rank.join(' and ')}.`)
  if (i.backlinks && i.backlinks.referringDomains >= 25) parts.push(`${fmt(i.backlinks.referringDomains)} websites link to you.`)
  if (s.critical === 0 && i.pagesCrawled > 0) parts.push(`No critical problems on the ${i.pagesCrawled} page${i.pagesCrawled === 1 ? '' : 's'} we checked.`)
  return parts.join(' ') || 'Your site loads and Google can read it.'
}

function notWorking(i: NarrativeInput): string {
  const s = stats(i)
  const parts: string[] = []
  if (s.kw > 0 && s.top10 === 0) parts.push(`Your site is not on page one for any of the ${s.kw} searches we checked.`)
  if (s.kw > 0 && i.businessName && s.inMap === 0) parts.push('You are not in the map pack for any of them.')
  if (phoneMismatch(i)) parts.push("The phone number on Google doesn't match your website.")
  if (noSchema(i)) parts.push('No business schema on the pages we checked.')
  if (s.issues > 0) parts.push(`${s.issues} issue types across your pages.`)
  return parts.join(' ') || 'Nothing major stood out.'
}

function candidates(i: NarrativeInput): Card[] {
  const by = (re: RegExp) => i.findings.filter(f => re.test(f.type))
  const list = (fs: NarrativeFinding[]) => fs.flatMap(f => f.urls).slice(0, 3).map(short).join(', ')
  const cards: Card[] = []
  const mm = phoneMismatch(i)
  if (mm) cards.push({ kicker: 'YOUR PHONE NUMBER', title: 'THE WRONG PHONE NUMBER', text: `Your Google profile says ${mm.gbp}. The pages we checked show ${mm.site.join(', ')}.` })
  if (noSchema(i)) cards.push({ kicker: `${i.site?.pagesFetched} PAGES CHECKED`, title: 'NO BUSINESS SCHEMA WHERE IT COUNTS', text: 'LocalBusiness code is how a page tells Google your business type, address, phone and hours. None of the pages we checked have it.' })
  const dup = by(/duplicate/)
  if (dup.length) cards.push({ kicker: 'DUPLICATE PAGES', title: 'PAGES COMPETING WITH EACH OTHER', text: `${dup.reduce((n, f) => n + f.count, 0)} pages repeat a title, description or text of another page. Google has to pick one. ${list(dup)}` })
  const thin = by(/thin-content/)
  if (thin.length) cards.push({ kicker: 'THIN PAGES', title: 'PAGES WITH TOO LITTLE TO RANK', text: `${thin[0].count} pages have very little text. ${list(thin)}` })
  if (i.junkUrls.length) cards.push({ kicker: 'YOUR SITEMAP', title: "PAGES THAT SHOULDN'T BE PUBLIC", text: `${i.junkUrls.slice(0, 4).map(short).join(', ')}. Test, thank-you or copy pages that Google can find.` })
  const broken = by(/broken|server-error|redirect/)
  if (broken.length) cards.push({ kicker: 'BROKEN LINKS', title: 'LINKS AND PAGES THAT ERROR', text: `${broken.reduce((n, f) => n + f.count, 0)} broken or redirecting links. ${list(broken)}` })
  const meta = by(/title|meta-description/)
  if (meta.length) cards.push({ kicker: 'SEARCH SNIPPETS', title: 'MISSING OR WEAK TITLES', text: `${meta.map(f => `${f.title} (${f.count})`).join(', ')}. This is the text people read before they click.` })
  return cards
}

function websiteCards(i: NarrativeInput): Card[] {
  const cards = candidates(i)
  const used = new Set(i.findings.filter(f => /duplicate|thin|broken|server-error|redirect|title|meta-description/.test(f.type)).map(f => f.type))
  for (const f of i.findings) {
    if (cards.length >= 6) break
    if (!used.has(f.type)) cards.push({ kicker: f.severity.toUpperCase(), title: f.title.toUpperCase(), text: f.fix })
  }
  return cards.slice(0, 6)
}

function plan(i: NarrativeInput, fix: { title: string; text: string }): PlanStep[] {
  const name = i.businessName || 'your business'
  const city = i.city || 'your area'
  return [
    { when: 'DAY 1', title: fix.title.replace(/\.$/, '').toUpperCase(), detail: fix.text },
    { when: 'WEEK 1', title: 'TITLES, PHONES, LIVE PAGES', detail: 'Give every page a unique title and description. Show one phone number everywhere. Fix broken links and pull test pages from Google.' },
    { when: 'WEEKS 1-3', title: `ONE PAGE PER SERVICE, PER CITY`, detail: `Merge near-duplicate pages. Each ${i.businessType.toLowerCase()} service gets one strong page that names ${city}.` },
    { when: 'WEEKS 2-4', title: 'ONE NAME EVERYWHERE', detail: `${name}, the same address and the same phone on your website, Google profile and every directory.` },
    { when: 'MONTH 2', title: 'PROFILE AND SCHEMA', detail: 'Complete every field on your Google profile. Add LocalBusiness schema to your home and contact pages.' },
    { when: 'MONTH 2 ONWARD', title: `${city.toUpperCase()} AUTHORITY`, detail: `Links from local sites in ${city}: press, business groups, sponsorships. No bought links.` },
    { when: 'MONTH 3 ONWARD', title: `WIN THE ${city.toUpperCase()} SEARCHES`, detail: 'Track rankings for the searches that book work, and check what Google and AI assistants say about you each month.' },
  ]
}

function tracking(i: NarrativeInput): TrackingRow[] {
  const rows: TrackingRow[] = [...i.keywords]
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
    .slice(0, 3)
    .map(k => ({
      what: k.keyword,
      today: [k.mapPosition !== null && k.mapPosition <= 3 ? 'In the map pack' : 'Not in the map pack', k.organicRank ? `site #${k.organicRank}` : 'site not ranked'].join(', '),
      target: 'Map pack, site on page one',
    }))
  if (i.profile) rows.push({ what: 'Phone on site matches Google', today: phoneMismatch(i) ? 'No' : 'Yes', target: 'Yes' })
  if (i.site) rows.push({ what: 'Business schema on key pages', today: i.site.hasLocalBusinessSchema ? 'Yes' : 'No', target: 'Yes' })
  rows.push({ what: 'Pages with critical issues', today: String(stats(i).critical), target: '0' })
  if (i.profile?.reviews) rows.push({ what: 'Google reviews', today: fmt(i.profile.reviews), target: 'More every month' })
  return rows
}

function coverGold(i: NarrativeInput): string {
  const s = stats(i)
  const city = (i.city || '').toUpperCase()
  if (unreadable(i)) return "HERE'S WHAT TO FIX FIRST."
  if (s.kw > 0 && s.top10 === 0 && city) return `${city} ISN'T FINDING YOU.`
  if (s.top10 > 0 && city) return `${city} FINDS YOU. LET'S GROW IT.`
  return "HERE'S WHAT TO FIX."
}

const unreadable = (i: NarrativeInput) => i.findings.some(f => f.type === 'site-unreadable')

function headlines(i: NarrativeInput): string[] {
  const s = stats(i)
  if (unreadable(i)) return ["YOUR SITE WON'T LOAD.", 'FIX THAT FIRST.']
  if (s.kw === 0) return [`${plural(i.pagesCrawled, 'PAGE')} CHECKED.`, `${s.issues} THINGS TO FIX.`]
  if (s.top10 === 0) return ["YOUR SITE ISN'T SHOWING UP.", "HERE'S WHY, AND WHAT TO DO."]
  if (s.top10 * 2 >= s.kw) return ["YOU'RE ALREADY VISIBLE.", "LET'S PROTECT AND GROW IT."]
  return ['SOME SEARCHES ARE YOURS.', 'OTHERS ARE UP FOR GRABS.']
}

function statCards(i: NarrativeInput): Stat[] {
  const s = stats(i)
  const out: Stat[] = []
  const city = i.city || 'Google'
  if (s.kw > 0) {
    out.push({ value: `${s.top10} of ${s.kw}`, label: 'ON PAGE ONE', tone: s.top10 ? 'good' : 'bad', text: `We ran ${s.kw} searches customers use in ${city}. Your site is on page one for ${s.top10}.` })
    if (i.businessName) out.push({ value: `${s.inMap} of ${s.kw}`, label: 'IN THE MAP PACK', tone: s.inMap ? 'good' : 'bad', text: `The map pack is the three businesses shown above the results. ${i.businessName} appears in ${s.inMap}.` })
  } else {
    out.push({ value: String(i.pagesCrawled), label: 'PAGES CHECKED', tone: 'good', text: 'We crawled your site the way Google does.' })
  }
  if (out.length < 2) out.push({ value: String(s.issues), label: 'ISSUES FOUND', tone: s.issues ? 'bad' : 'good', text: 'Problems that can hold pages back in search.' })
  if (i.profile?.rating) out.push({ value: `${i.profile.rating.toFixed(1)}★`, label: 'GOOGLE RATING', tone: 'good', text: `${fmt(i.profile.reviews ?? 0)} reviews on your Google profile.` })
  else if (i.backlinks) out.push({ value: fmt(i.backlinks.referringDomains), label: 'SITES LINK TO YOU', tone: 'good', text: `${fmt(i.backlinks.backlinks)} links in all.` })
  else out.push({ value: String(i.findings.length), label: 'FINDINGS', tone: 'good', text: 'Listed in this report.' })
  return out.slice(0, 3)
}

function intro(i: NarrativeInput): string {
  const bits = [`checked ${i.pagesCrawled} page${i.pagesCrawled === 1 ? '' : 's'} of ${i.domain}`]
  if (i.keywords.length) bits.push(`ran ${i.keywords.length} live Google searches`)
  if (i.profile) bits.push('read your Google profile')
  if (i.backlinks) bits.push('looked at who links to you')
  const last = bits.pop()
  return `Okay. We ${bits.length ? bits.join(', ') + ' and ' : ''}${last}. Here's what we found and exactly what we'd do about it.`
}

function websiteHeadline(i: NarrativeInput, count: number): string[] {
  if (unreadable(i)) return ["WE COULDN'T", 'READ YOUR SITE.']
  if (count === 0) return ['A CLEAN SITE.', 'NOTHING HOLDING IT BACK.']
  const n = WORDS[Math.min(count, 10)]
  return ['GOOD PAGES.', count === 1 ? `${n} THING HOLDING THEM BACK.` : `${n} THINGS HOLDING THEM BACK.`]
}

export function buildNarrative(raw: NarrativeInput): Narrative {
  // "Houston, TX" reads as "Houston" in sentences.
  const i = { ...raw, city: raw.city.split(',')[0].trim() }
  const s = stats(i)
  const cards = websiteCards(i)
  const fix = fixToday(i)
  const topKw = [...i.keywords].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))[0]
  const chips = [
    s.kw ? `${s.kw} SEARCHES CHECKED LIVE` : '',
    plural(i.pagesCrawled, 'PAGE') + ' CHECKED',
    i.profile ? '1 GOOGLE PROFILE READ' : '',
    i.backlinks ? `${fmt(i.backlinks.referringDomains)} LINKING SITES` : '',
  ].filter(Boolean)
  return {
    coverLines: [i.profile?.reviews ? `${fmt(i.profile.reviews)} REVIEWS.` : `${plural(i.pagesCrawled, 'PAGE')}.`, s.kw ? `${s.kw} SEARCHES.` : `${s.issues} THINGS TO FIX.`],
    coverGold: coverGold(i),
    intro: intro(i),
    chips,
    shortHeadline: headlines(i),
    stats: statCards(i),
    fixToday: fix,
    working: working(i),
    notWorking: notWorking(i),
    standHeadline: s.kw && s.inMap === 0 && i.businessName ? ["YOU'RE MISSING", 'FROM THE MAP.'] : ["HERE'S WHERE", 'YOU STAND TODAY.'],
    standCallout: `Your site is on page one for ${s.top10} of ${s.kw} searches${i.businessName ? ` and in the map pack for ${s.inMap}` : ''}.${topKw?.volume ? ` The biggest search we checked, "${topKw.keyword}", gets ${fmt(topKw.volume)} searches a month. That's where the business is.` : ''}`,
    websiteHeadline: websiteHeadline(i, cards.length),
    websiteIntro: `We checked ${i.pagesCrawled} page${i.pagesCrawled === 1 ? '' : 's'} on ${i.domain}. Here are the things holding them back, each one checkable.`,
    websiteCards: cards,
    planIntro: `Clean up the names first. Protect what already wins. Then make ${i.city || 'your area'} see one ${i.businessName || 'business'}.`,
    plan: plan(i, fix),
    tracking: tracking(i),
  }
}
