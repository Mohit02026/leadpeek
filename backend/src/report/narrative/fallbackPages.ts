import { DEFECT_KEYS, applicableDefectKeys, isOk } from '../types'
import type { DefectKey, Narrative } from '../types'
import { slotLimits } from './budget'
import type { ReportBody } from './corpus'
import { DEFECT_FINDING } from './fallbackFindings'
import { count, fit, fmt, focusOf, list, pack, plural, sentence, unavailableLine } from './fallbackKit'

// Template sentences for pages 5 to 9: other names, profiles, backlinks, AI check, website.

type Out<K extends keyof Narrative> = Narrative[K]
type Ok<K extends keyof ReportBody> = Extract<ReportBody[K], { status: 'ok' }>
const q = (s: string): string => `“${s}”`

function card(i: Ok<'otherNames'>['items'][number], r: ReportBody, max: number): string {
  const where = [i.address, i.phone, i.reviews === null ? '' : count(i.reviews, 'review')].filter(Boolean).join(', ')
  const rk = i.rankings[0]
  const lookalike = isOk(r.backlinks) && r.backlinks.lookalikeDomain?.itemId === i.id ? r.backlinks.lookalikeDomain : null
  return pack(max, [
    { text: i.listedAsClosed ? `Listed as closed${i.address ? ` at ${i.address}` : ''}.` : where ? sentence(where) : 'A business with a similar name.', keep: true },
    rk ? `#${rk.theirPosition} for ${q(rk.search)}${rk.yourPosition === null ? '' : `, you are #${rk.yourPosition}`}.` : '',
    i.mapPackSearches[0] ? `It holds a map pack spot for ${q(i.mapPackSearches[0])}.` : '',
    i.aiNamedBy.length ? `${list(i.aiNamedBy)} named it.` : '',
    lookalike ? `${lookalike.domain} has ${count(lookalike.links, 'link')} to your site${lookalike.since ? `, first seen in ${lookalike.since}` : ''}.` : '',
  ])
}

// The question the page asks, in the longest wording that fits: a long brand search takes a shorter sentence, never a cut quote.
function whyQuestion(brand: string, max: number): string {
  const options = [`When a customer searches ${q(brand)}, which one do they get?`, `Searching ${q(brand)}, which one shows?`, 'Which one do customers get?']
  return options.find(o => o.length <= max) ?? options[options.length - 1]
}

export function otherNamesText(r: ReportBody): Out<'otherNames'> {
  const on = r.otherNames
  if (!isOk(on)) return { headline: 'Other names were not available this run.', intro: fit(unavailableLine('The name check', on.reason), 320), cards: [], whyHeadline: 'Names were not checked this run.', whyBody: 'Without that check we make no claim about other names. We can re-run it.' }
  const k = on.items.length
  const lim = slotLimits(r)
  const base = 'Local search runs on one consistent name, address and phone.'
  if (k === 0) {
    return {
      headline: 'We found no other names at your doors.', cards: [],
      intro: fit(`We searched by phone, address and brand name and found no other name tied to them. ${base}`, 320),
      whyHeadline: fit(`When a customer searches ${q(on.brandSearch)}, which one do they get?`, 120),
      whyBody: 'Google and AI go by what the web says. Keep one name, one address and one phone on every listing.',
    }
  }
  return {
    headline: 'Google finds other names at your doors.',
    intro: fit(`${base} Google is finding ${k} other ${plural(k, 'name')} tied to your addresses, phone or brand.`, lim['otherNames.intro'] ?? 320),
    cards: on.items.map(i => ({ id: i.id, text: card(i, r, lim['otherNames.cards[].text'] ?? 280) })),
    whyHeadline: whyQuestion(on.brandSearch, lim['otherNames.whyHeadline'] ?? 120),
    whyBody: fit(`Google and AI go by what the web says. Right now it lists ${k} other ${plural(k, 'name')} tied to your addresses, phone or brand. We have not confirmed who owns ${k === 1 ? 'it' : 'them'}. One name, one address, one phone, everywhere.`, lim['otherNames.whyBody'] ?? 440),
  }
}

const WOULD_DO = 'Give every profile the full category set for the services it offers. Match each profile’s phone on its own location page. Add photos and posts every week. Ask for a review after each visit and reply to every one-star review. No bought reviews.'

// null = the profile did not say; it is neither claimed nor unclaimed.
const claimText = (claimed: boolean | null): string => (claimed === null ? 'claim status not shown' : claimed ? 'claimed' : 'not claimed')

export function profilesText(r: ReportBody): Out<'profiles'> {
  const p = r.profiles
  if (!isOk(p)) return { headline: 'Google profiles were not available this run.', intro: fit(unavailableLine('The profile check', p.reason), 280), yourProfiles: 'We make no claim about your profiles from this run.', whatWeWouldDo: WOULD_DO }
  const worst = p.mostOneStar ? p.rows.find(x => x.locationId === p.mostOneStar?.locationId) : undefined
  const one = worst && p.mostOneStar ? `${worst.label} has the most one-star reviews: ${worst.oneStar} of ${worst.reviews}, ${p.mostOneStar.pct}%.` : ''
  const rows = p.rows.map(x => `${x.label}: ${x.reviews ? `${count(x.reviews, 'review')}, rated ${x.rating}` : 'no reviews yet'}, ${claimText(x.claimed)}${x.oneStar === null ? ', one-star count not shown' : ''}.`)
  return {
    headline: fit(`${fmt(p.totalReviews)} Google reviews. Make each one count.`, 80),
    intro: pack(280, [{ text: 'The map runs on proximity, categories and reviews.', keep: true }, one]),
    yourProfiles: fit(rows.join(' '), 340), whatWeWouldDo: WOULD_DO,
  }
}

const LIST_UNAVAILABLE_LOOKALIKE = 'List unavailable, so we make no claim about lookalike domains.'
const LIST_UNAVAILABLE_DIRECTORIES = 'List unavailable, so we make no claim about directories that link to you.'

export function backlinksText(r: ReportBody): Out<'backlinks'> {
  const b = r.backlinks
  if (!isOk(b)) {
    const line = fit(unavailableLine('The link check', b.reason), 230)
    return { headline: 'Links were not available this run.', authorityText: line, lookalikeText: 'We make no claim about lookalike domains from this run.', whatYouHave: 'We make no claim about directories from this run.', whatsNext: 'Point new links at the page for your main city. No bought links, no directory blasts.' }
  }
  const o = b.overview, d = b.lookalikeDomain, dirs = b.directories.domains.slice(0, 3)
  // No list was read: an empty lookalike or directory result would read as "none found".
  const unread = b.listRead ? null : { lookalikeText: LIST_UNAVAILABLE_LOOKALIKE, whatYouHave: LIST_UNAVAILABLE_DIRECTORIES }
  return {
    headline: fit(`${count(o.referringDomains, 'website')} ${o.referringDomains === 1 ? 'links' : 'link'} to you.`, 80),
    authorityText: fit(`${count(o.referringDomains, 'website')} ${o.referringDomains === 1 ? 'links' : 'link'} to you, ${count(o.totalLinks, 'link')} in all, for a domain authority score of ${o.authorityScore}.`, 230),
    lookalikeText: unread?.lookalikeText ?? (d ? fit(`${count(d.links, 'link')} ${d.links === 1 ? 'comes' : 'come'} from ${d.domain}${d.since ? ` since ${d.since}` : ''}. We have not confirmed who owns that site.`, 230) : 'We found no lookalike domain linking to you.'),
    whatYouHave: unread?.whatYouHave ?? fit(dirs.length ? `Directories that already link to you include ${list(dirs)}.` : 'We found no review directories that link to you.', 300),
    whatsNext: fit(`Point new links at your ${focusOf(r).city} page. Look to local press, business groups and sponsorships. No bought links, no directory blasts.`, 280),
  }
}

const SOURCE_WORDS: Readonly<Record<string, string>> = {
  'own-site': 'your site', directory: 'a directory', yelp: 'Yelp', 'other-business-site': 'another business’s site', other: 'another source',
}

function verdict(a: Ok<'aiCheck'>['answers'][number]): string {
  const via = a.citedSource ? `, via ${a.citedSource.label ?? SOURCE_WORDS[a.citedSource.kind]}` : ''
  const pick = a.pickedInstead[0]
  const you = `Named you${a.position ? `, #${a.position}` : ''}`
  const options = a.named
    ? [`${you}${via}`, you]
    : [pick ? (a.lookalikeNamed ? `Named ${pick}, not you` : `Picked ${pick}`) : 'Did not name you', 'Did not name you']
  return options.find(o => o.length <= 60) ?? 'Did not name you'
}

export function aiCheckText(r: ReportBody): Out<'aiCheck'> {
  const a = r.aiCheck
  if (!isOk(a)) return { headline: 'The AI check was not available this run.', intro: fit(unavailableLine('The AI check', a.reason), 260), verdicts: [], focusSummary: 'We make no claim about AI answers from this run.', whyTitle: 'What this tells us', whyBody: 'Without the answers we draw no conclusion. We can re-run the check.' }
  const focus = focusOf(r)
  const qn = a.questions.find(x => x.locationId === focus.id) ?? a.questions[0]
  const t = a.tallies.perQuestion.find(x => x.questionId === qn.id)
  const picked = [...new Set(a.answers.filter(x => x.questionId === qn.id).flatMap(x => x.pickedInstead))].slice(0, 3)
  return {
    headline: fit(`${a.tallies.named} of ${count(a.tallies.asked, 'answer')} ${a.tallies.asked === 1 ? 'names' : 'name'} you.`, 80),
    intro: fit(`We asked ${list(a.assistants)} ${a.questions.length} ${plural(a.questions.length, 'question')} a customer would ask.`, 260),
    verdicts: a.answers.map(x => ({ questionId: x.questionId, assistant: x.assistant, text: verdict(x) })),
    focusSummary: pack(340, [{ text: t ? `For ${q(qn.text)}, ${t.named} of ${count(t.asked, 'answer')} named you.` : '', keep: true }, picked.length ? `They named ${list(picked)} instead.` : '']) || 'We have no answer to summarise for this city.',
    whyTitle: 'What the answers show',
    whyBody: 'Assistants quote clear pages and trusted directories. A clear page for each service in each city gives them something to quote. These are a few answers, so read them as a sample.',
  }
}

const EYEBROW: Readonly<Record<DefectKey, string>> = {
  localPhone: 'Your location pages', duplicatePages: 'Your service pages', thinLocationPage: 'Your location pages',
  missingSchema: 'Your location pages', testPages: 'Your sitemap', brokenBooking: 'Your booking links',
}
const CLEAR: Readonly<Record<DefectKey, string>> = {
  localPhone: 'The phone numbers match', duplicatePages: 'No duplicate pages', thinLocationPage: 'Location pages are full',
  missingSchema: 'Business schema in place', testPages: 'No test pages listed', brokenBooking: 'The booking links work',
}
// A found defect's title keeps to one line of its cell (budget.ts), so it is a short label; the sentence about it is the body.
const FOUND_TITLE: Readonly<Record<DefectKey, string>> = {
  localPhone: 'Wrong phone on your pages', duplicatePages: 'Duplicate service pages', thinLocationPage: 'Thin location page',
  missingSchema: 'No business schema', testPages: 'Test pages in the sitemap', brokenBooking: 'Booking link errors',
}

function defect(r: ReportBody, k: DefectKey, w: Ok<'website'>, max: number): Out<'website'>['defects'][DefectKey] {
  const d = w.defects[k]
  if (d.status === 'found') {
    const t = DEFECT_FINDING[k](r)
    const thanks = k === 'testPages' && t?.title.startsWith('Thank-you')
    if (t) return { eyebrow: EYEBROW[k], title: thanks ? 'Thank-you pages listed' : FOUND_TITLE[k], body: fit(t.body, max) }
  }
  if (d.status === 'unchecked') return { eyebrow: EYEBROW[k], title: 'Not checked this run', body: fit(`We could not check this: ${d.note ?? 'no reason given'}.`.replace(/\.\.$/, '.'), max) }
  return { eyebrow: EYEBROW[k], title: CLEAR[k], body: 'We checked and found no problem. Nothing to fix here.' }
}

export function websiteText(r: ReportBody): Out<'website'> {
  const w = r.website
  if (!isOk(w)) {
    const none = { eyebrow: 'Your website', title: 'Not available this run', body: fit(unavailableLine('The website check', w.reason), 320) }
    return { headline: 'The website check was not available this run.', intro: fit(unavailableLine('The website check', w.reason), 280), defects: Object.fromEntries(DEFECT_KEYS.map(k => [k, none])) as Out<'website'>['defects'] }
  }
  const lim = slotLimits(r)
  const keys = applicableDefectKeys(w.defects)
  const n = keys.filter(k => w.defects[k].status === 'found').length
  const s = w.sitemap
  const words = s.treatmentPageWords ? `Service pages run ${fmt(s.treatmentPageWords.min)} to ${count(s.treatmentPageWords.max, 'word')}.` : ''
  const stop = s.stoppedEarly ? `The crawl stopped early: ${s.stoppedEarly.reason.replace(/[.\s]+$/, '')}.` : ''
  return {
    headline: n ? `${n} ${plural(n, 'problem')} in our ${keys.length} checks.` : 'No website problems found.',
    intro: pack(lim['website.intro'] ?? 280, [{ text: s.sitemapSizeKnown === false ? `We read ${count(s.pagesFetched, 'page')} of your site and ran ${keys.length} checks.` : `We fetched ${s.pagesFetched} of ${count(s.urlsInSitemap, 'page')} in your sitemap and ran ${keys.length} checks.`, keep: true }, stop, words]),
    defects: Object.fromEntries(DEFECT_KEYS.map(k => [k, defect(r, k, w, lim['website.defects.<key>.body'] ?? 320)])) as Out<'website'>['defects'],
  }
}
