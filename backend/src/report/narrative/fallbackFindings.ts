import { isOk } from '../types'
import type { Finding, FindingKind, Location } from '../types'
import { resolvePath } from '../checks'
import { profileFindingText } from './fallbackProfile'
import type { ReportBody } from './corpus'
import { count, fmt, focusOf, list, locationOf, noPackNote, pack, shareOf } from './fallbackKit'

// Template title and body for each finding kind, from the data only. They feed
// the "fix this today" slot and the website defect slots when the AI fails.
// Where another business is named, the ownership hedge is part of the body.

export interface FindingText { title: string; body: string }
type Ok<K extends keyof ReportBody> = Extract<ReportBody[K], { status: 'ok' }>
type OtherItem = Ok<'otherNames'>['items'][number]

const HEDGE = 'We have not confirmed who owns it.'
const q = (s: string): string => `“${s}”`

// Why each step does what it does: one plain action per finding kind, no names.
export const FIX_ACTION: Readonly<Record<FindingKind, string>> = {
  'duplicate-profile': 'Find out who controls the second profile on your phone number, then merge it, close it or report it.',
  'closed-listing': 'Claim or correct the closed listing at your address.',
  'different-business-name': 'Make your name, address and phone the same on every listing so customers and AI find you.',
  'lookalike-domain-links': 'Check where the lookalike domain points before we link anything to it.',
  'city-map-pack-missing': 'Rebuild the profile and location page for each city search where you miss the map pack.',
  'ai-not-naming': 'Write one clear page per service per city, so AI assistants have something to quote.',
  'grid-rival-leads': 'Close the gap to the rival that wins the most grid points: categories, reviews and photos.',
  'profile-category-gap': 'Give every profile the full category set for the services it offers.',
  'authority-wrong-city': 'Point new links at the page for your main city.',
  'profile-site-mismatch': 'Make the address and phone the same on your site and on Google.',
  'profile-hours-missing': 'Add your opening hours to the Google profile.',
  'site-wrong-phone': 'Show each location page its own profile phone number.',
  'site-duplicate-pages': 'Merge duplicate pages into one strong page each, with redirects.',
  'site-thin-location-page': 'Write a full location page for the thin one.',
  'site-no-schema': 'Add business schema to every location page.',
  'site-test-pages': 'Pull the test and copy pages from Google.',
  'site-broken-booking': 'Fix the booking link that errors.',
  'site-audit-issues': 'Fix the page problems the site audit found, starting with the one that touches the most pages.',
}

// A step is titled after the findings it carries, so a step that fixes only the booking link never carries a title about phone numbers.
export const STEP_TITLE: Readonly<Record<FindingKind, string>> = {
  'duplicate-profile': 'Sort out the second profile',
  'closed-listing': 'Correct the closed listing',
  'different-business-name': 'One name everywhere',
  'lookalike-domain-links': 'Check the lookalike domain',
  'city-map-pack-missing': 'Win the map pack',
  'ai-not-naming': 'Get named in AI answers',
  'grid-rival-leads': 'Close the gap to the grid leader',
  'profile-category-gap': 'Complete the profile categories',
  'authority-wrong-city': 'Point links at your main city',
  'profile-site-mismatch': 'Match the address and phone to Google',
  'profile-hours-missing': 'Add hours to the Google profile',
  'site-wrong-phone': 'Fix the phone numbers on location pages',
  'site-duplicate-pages': 'Merge the duplicate pages',
  'site-thin-location-page': 'Fill out the thin location page',
  'site-no-schema': 'Add business schema',
  'site-test-pages': 'Pull the test pages',
  'site-broken-booking': 'Fix the booking link',
  'site-audit-issues': 'Fix the site audit problems',
}

function otherItems(r: ReportBody, f: Finding): OtherItem[] {
  const out: OtherItem[] = []
  for (const e of f.evidence) {
    const v = resolvePath(r, e.path)
    if (e.path.startsWith('otherNames.items[') && v) out.push(v as OtherItem)
  }
  return out
}

function ranking(i: OtherItem): string {
  const x = i.rankings[0]
  if (!x) return ''
  const you = x.yourPosition === null ? '' : ` and you rank #${x.yourPosition}`
  return `It ranks #${x.theirPosition} for ${q(x.search)}${you}.`
}

function duplicate(r: ReportBody, loc: Location, f: Finding): FindingText | null {
  const i = otherItems(r, f)[0]
  if (!i) return null
  const where = `${i.address ? ` at ${i.address}` : ''}${i.phone ? ` with ${i.phone}` : ''}`
  const same = i.phone && loc.phone ? `, the same number as your ${loc.label} profile` : ''
  return {
    title: `Another Google profile uses your ${loc.label} phone number.`,
    body: pack(520, [
      { text: `${q(i.name)} is listed${where}${same}.`, keep: true }, ranking(i),
      { text: `${HEDGE} If it is a former name of yours, merge it or mark it closed. If it is not yours, it is using your phone number.`, keep: true },
      'We will do this fix for you whether or not you hire us.',
    ]),
  }
}

function closed(r: ReportBody, loc: Location, f: Finding): FindingText | null {
  const i = otherItems(r, f)[0]
  if (!i) return null
  return {
    title: `A closed listing sits at your ${loc.label} address.`,
    body: pack(520, [{ text: `${q(i.name)} is listed as closed${i.address ? ` at ${i.address}` : ''}.`, keep: true }, ranking(i), { text: HEDGE, keep: true }, 'Claim or correct the listing so the address points at you.']),
  }
}

function different(r: ReportBody, _loc: Location, f: Finding): FindingText | null {
  const i = otherItems(r, f)[0]
  if (!i) return null
  const pack1 = i.mapPackSearches[0] ? `It holds a map pack spot for ${q(i.mapPackSearches[0])}.` : ''
  const ai = i.aiNamedBy.length ? `${list(i.aiNamedBy)} named it in AI answers.` : ''
  return {
    title: 'Google and AI show a business with a similar name.',
    body: pack(520, [{ text: `${q(i.name)} is a business with a similar name.`, keep: true }, pack1, ai, { text: HEDGE, keep: true }, 'Make your name, address and phone the same on every listing.']),
  }
}

function lookalike(r: ReportBody): FindingText | null {
  if (!isOk(r.backlinks) || !r.backlinks.lookalikeDomain) return null
  const d = r.backlinks.lookalikeDomain
  return {
    title: 'A lookalike domain links to your site.',
    body: pack(520, [{ text: `${d.domain} has ${count(d.links, 'link')} to your site${d.since ? `, first seen in ${d.since}` : ''}.`, keep: true }, { text: 'We have not confirmed who owns that site.', keep: true }, 'Check where it points before we link anything to it.']),
  }
}

function mapPack(r: ReportBody, loc: Location, f: Finding): FindingText | null {
  if (!isOk(r.standing)) return null
  const rows = f.evidence.map(e => resolvePath(r, e.path)).filter((x): x is Ok<'standing'>['citySearches'][number] => !!x && typeof (x as { query?: unknown }).query === 'string')
  const t = r.standing.tallies.city.find(c => c.locationId === loc.id)
  const share = isOk(r.volumes) && r.volumes.share && r.volumes.share.focusLocationId === loc.id ? shareOf(loc.city, r.volumes.share) : ''
  return {
    title: `You are missing from the ${loc.city} map pack.`,
    body: pack(520, [
      { text: t ? `In ${loc.city}, you make the map pack for ${t.inTop3} of ${count(t.searches, 'city search', 'city searches')} we checked.${t.noPack ? ` ${noPackNote(t)}` : ''}` : '', keep: true },
      rows.length ? `You are not in the top 3 for ${list(rows.slice(0, 3).map(x => q(x.query)))}.` : '', share,
    ]),
  }
}

function aiNot(r: ReportBody, loc: Location): FindingText | null {
  if (!isOk(r.aiCheck)) return null
  const qn = r.aiCheck.questions.find(x => x.locationId === loc.id) ?? r.aiCheck.questions[0]
  const t = r.aiCheck.tallies.perQuestion.find(x => x.questionId === qn.id)
  const picked = [...new Set(r.aiCheck.answers.filter(a => a.questionId === qn.id).flatMap(a => a.pickedInstead))].slice(0, 3)
  return {
    title: `AI assistants do not name you in ${loc.city}.`,
    body: pack(520, [{ text: t ? `For ${q(qn.text)}, ${t.named} of ${count(t.asked, 'answer')} named you.` : '', keep: true }, picked.length ? `They named ${list(picked)} instead.` : '', 'We would write one clear page per service in that city.']),
  }
}

function gridRival(r: ReportBody, loc: Location): FindingText | null {
  if (!isOk(r.grids)) return null
  const g = r.grids.grids.find(x => x.locationId === loc.id)
  if (!g) return null
  const lead = g.leaders[0]
  return {
    title: `A rival leads the ${loc.label} map grid.`,
    body: pack(520, [lead ? `${lead.name} wins ${lead.wins} of the ${count(g.counted, 'point')} we count at ${loc.label}.` : '', `Top 3 at ${g.top3} of ${g.counted}. You win ${g.clientWins}.`]),
  }
}

function categories(r: ReportBody): FindingText | null {
  if (!isOk(r.profiles)) return null
  const rows = r.profiles.rows.map(p => `${p.label}: ${p.categories.length ? p.categories.join(', ') : 'no categories'}.`)
  return { title: 'Your profiles use different categories.', body: pack(520, [{ text: rows.join(' '), keep: true }, 'Give each profile the full category set for the services it offers.']) }
}

function authority(r: ReportBody, loc: Location): FindingText | null {
  if (!isOk(r.backlinks)) return null
  const o = r.backlinks.overview
  const share = isOk(r.volumes) && r.volumes.share ? shareOf(loc.city, r.volumes.share) : ''
  return {
    title: `Your authority could work harder for ${loc.city}.`,
    body: pack(520, [`${count(o.referringDomains, 'website')} ${o.referringDomains === 1 ? 'links' : 'link'} to you, ${count(o.totalLinks, 'link')} in all, with an authority score of ${o.authorityScore}.`, share, `New links should point at your ${loc.city} page.`]),
  }
}

type Defects = Ok<'website'>['defects']
const found = <K extends keyof Defects>(r: ReportBody, k: K): NonNullable<Defects[K]['evidence']> | null =>
  isOk(r.website) && r.website.defects[k].status === 'found' ? r.website.defects[k].evidence as NonNullable<Defects[K]['evidence']> : null

function phone(r: ReportBody): FindingText | null {
  const e = found(r, 'localPhone')
  if (!e) return null
  const site = e.sitePhone ? `The location pages show ${e.sitePhone}.` : 'The location pages show a different number.'
  const shown = e.pagesWithLocalPhones === 0
    ? `Your location pages do not show the Google profile number (0 of ${fmt(e.pagesChecked)} pages checked show it).`
    : `Your location pages show the Google profile number on only ${fmt(e.pagesWithLocalPhones)} of ${fmt(e.pagesChecked)} pages checked.`
  return { title: 'Your location pages show the wrong phone number.', body: pack(320, [`Your profiles use ${list(e.profilePhones)}.`, site, shown]) }
}

function duplicatesText(r: ReportBody): FindingText | null {
  const e = found(r, 'duplicatePages')
  if (!e) return null
  const ex = e.example ? `, for example ${e.example.paths[0]} and ${e.example.paths[1]}${e.example.identicalText ? ', with identical text' : ''}` : ''
  return { title: 'Duplicate pages split your services.', body: pack(320, [`${count(e.treatmentsWithDuplicates, 'service')} ${e.treatmentsWithDuplicates === 1 ? 'has' : 'have'} two or more pages${ex}.`, 'Google has to pick one.']) }
}

function thin(r: ReportBody): FindingText | null {
  const e = found(r, 'thinLocationPage')
  if (!e) return null
  const loc = locationOf(r, e.locationId)
  const head = e.onlyHeading ? ` whose only heading is ${q(e.onlyHeading)}` : ''
  const above = e.othersAbove ? `Other location pages run past ${count(e.othersAbove.words, 'word')}.` : ''
  return { title: `Your ${loc.label} location page is thin.`, body: pack(320, [`Your ${loc.label} profile links to a page with ${count(e.words, 'word')}${head}.`, above]) }
}

function schema(r: ReportBody): FindingText | null {
  const e = found(r, 'missingSchema')
  if (!e) return null
  return { title: 'Your location pages carry no business schema.', body: pack(320, [`${e.locationPagesWithSchema} of ${e.locationPagesChecked} location pages carry LocalBusiness code.`]) }
}

function tests(r: ReportBody): FindingText | null {
  const e = found(r, 'testPages')
  if (!e) return null
  const paths = list(e.items.slice(0, 4).map(x => x.path))
  if (!e.items.length) {
    const thanks = list((e.thankYouPaths ?? []).slice(0, 4))
    return { title: 'Thank-you pages are public.', body: pack(320, [`${e.thankYouCount} thank-you pages are listed in your sitemap${thanks ? `: ${thanks}` : ''}.`]) }
  }
  return { title: 'Test pages are public.', body: pack(320, [`${e.items.length} test or copy pages are in your sitemap, including ${paths}.`, e.thankYouCount ? `${e.thankYouCount} thank-you pages are listed too.` : '']) }
}

function booking(r: ReportBody): FindingText | null {
  const e = found(r, 'brokenBooking')
  if (!e) return null
  const fwd = e.forwardsTo ? `, which forwards to ${e.forwardsTo}` : ''
  return { title: 'A booking link on your site errors.', body: pack(320, [`A link on ${e.foundOnPath} goes to ${e.linkPath}${fwd} and shows ${q(e.errorText)}.`]) }
}

// The audit's own on-page problems: the worst kind first with the number of audited pages it touches, then the next two kinds.
function auditIssues(r: ReportBody): FindingText | null {
  const a = r.website.status === 'ok' ? r.website.sitemap.audit : undefined
  const all = a?.types ?? []
  const shown = (all.some(t => t.severity !== 'notice') ? all.filter(t => t.severity !== 'notice') : all).slice(0, 3)
  if (!a || !shown.length) return null
  const rest = shown.slice(1).map(t => `${t.title.toLowerCase()} on ${fmt(t.pages)}`).join(' and ')
  return { title: 'The site audit found page problems.', body: pack(320, [`${shown[0].title} shows on ${fmt(shown[0].pages)} of the ${count(a.pages, 'page')} we audited.`, rest ? `It also found ${rest}.` : '']) }
}

export function findingText(r: ReportBody, f: Finding): FindingText | null {
  const loc = f.locationId ? locationOf(r, f.locationId) : focusOf(r)
  switch (f.kind) {
    case 'duplicate-profile': return duplicate(r, loc, f)
    case 'closed-listing': return closed(r, loc, f)
    case 'different-business-name': return different(r, loc, f)
    case 'lookalike-domain-links': return lookalike(r)
    case 'city-map-pack-missing': return mapPack(r, loc, f)
    case 'ai-not-naming': return aiNot(r, loc)
    case 'grid-rival-leads': return gridRival(r, loc)
    case 'profile-category-gap': return categories(r)
    case 'authority-wrong-city': return authority(r, loc)
    case 'profile-site-mismatch': return profileFindingText(r, f)
    case 'profile-hours-missing': return profileFindingText(r, f)
    case 'site-wrong-phone': return phone(r)
    case 'site-duplicate-pages': return duplicatesText(r)
    case 'site-thin-location-page': return thin(r)
    case 'site-no-schema': return schema(r)
    case 'site-test-pages': return tests(r)
    case 'site-broken-booking': return booking(r)
    case 'site-audit-issues': return auditIssues(r)
  }
}

export const DEFECT_FINDING: Readonly<Record<string, (r: ReportBody) => FindingText | null>> = {
  localPhone: phone, duplicatePages: duplicatesText, thinLocationPage: thin, missingSchema: schema, testPages: tests, brokenBooking: booking,
}
