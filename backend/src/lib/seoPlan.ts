import type { NarrativeInput, PlanStep } from './seoNarrative'
import { fmt, groupFindings, joinList, noSchema, phoneMismatch, profileSiteMismatch, rankStats, shortPath } from './seoSignals'

// The plan and the Google-profile advice are written from this client's own
// fetched data. A step with nothing behind it is dropped instead of padded.

type Step = PlanStep | null
type Groups = ReturnType<typeof groupFindings>

const step = (when: string, title: string, parts: string[]): Step =>
  parts.length ? { when, title, detail: parts.join(' ') } : null

const list = (urls: string[]) => urls.map(shortPath).join(', ')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function reviewTips(i: NarrativeInput): string[] {
  const p = i.profile
  if (!p) return []
  const tips: string[] = []
  const oneStar = p.breakdown[1] ?? 0
  if (oneStar > 0) tips.push(`Reply to the ${oneStar} one-star review${oneStar === 1 ? '' : 's'}.`)
  if (p.reviews !== null && p.reviews < 50) tips.push(`At ${p.reviews} reviews, a review request after every job is the fastest gain.`)
  else if (p.rating !== null && p.rating < 4.5) tips.push(`Your ${p.rating.toFixed(1)} rating has room to climb: ask happy customers after every job.`)
  else tips.push('Keep asking for a review after every job.')
  return tips
}

export function profileAdvice(i: NarrativeInput): string {
  const p = i.profile
  if (!p) return ''
  const tips: string[] = []
  if (!p.claimed) tips.push('Claim the profile so you control what it says.')
  if (p.categories.length === 1) tips.push(`The profile lists one category, ${p.categories[0]}. Add a category for each other service you offer.`)
  const mismatch = phoneMismatch(i)
  if (mismatch) tips.push(`Show ${mismatch.gbp} on your contact page so the phone matches Google.`)
  const other = profileSiteMismatch(p, i.domain)
  if (!p.website) tips.push(`No website is listed on the profile. Add ${i.domain}.`)
  else if (other) tips.push(`The profile links to ${other}, not ${i.domain}. Point it at the site you want people to land on.`)
  return [...tips, ...reviewTips(i), 'Add photos and posts every week.'].join(' ')
}

function winsOf(i: NarrativeInput): string[] {
  const out = (i.ranked ?? []).filter(r => r.rank <= 10).slice(0, 2).map(r => `"${r.keyword}" at #${r.rank}`)
  const s = rankStats(i)
  if (s.inMap) out.push(`the map pack for ${s.inMap} of ${s.kw} searches`)
  if (i.profile?.reviews && i.profile.reviews >= 25) out.push(`${fmt(i.profile.reviews)} Google reviews`)
  return out
}

export function planCloser(i: NarrativeInput): string {
  const wins = winsOf(i)
  return `We don't touch what already wins${wins.length ? `: ${joinList(wins)}` : ''}. If it ain't broke, don't fix it.`
}

export function planIntro(i: NarrativeInput, urgent: boolean): string {
  const city = i.city || 'your area'
  const parts = [urgent ? 'Fix what is broken first.' : '', winsOf(i).length ? 'Protect what already wins.' : '']
  return `${parts.filter(Boolean).join(' ')} Then make ${city} find ${i.businessName || 'one clear business'}.`.trim()
}

export function riskNote(i: NarrativeInput): string {
  const reviews = i.profile?.reviews
  return `No bought links, no directory blasts, no fake reviews.${reviews && reviews >= 25 ? ` ${fmt(reviews)} reviews are worth too much to gamble with.` : ''}`
}

export function needsFromYou(i: NarrativeInput): string {
  const items = [
    i.profile ? `manager access to ${i.profile.title}'s Google profile` : 'manager access to your Google profile',
    i.site?.platform ? `a ${i.site.platform} login` : 'a login to your website',
    'a 30-minute kickoff',
  ]
  return `${cap(joinList(items))}.`
}

function week1(i: NarrativeInput, g: Groups, fix: { title: string }): Step {
  const parts: string[] = []
  const labels: string[] = []
  // Day 1 may already be a title finding; only count what it didn't cover.
  const dayOne = i.findings.find(f => `${f.title}.` === fix.title && /title|meta-description/.test(f.type))
  const titles = g.titles.count - (dayOne?.count ?? 0)
  if (titles > 0) { parts.push(`Fix the ${dayOne ? 'other ' : ''}${titles} title and description problems.`); labels.push('TITLES') }
  if (g.broken.count) { parts.push(`Fix the ${g.broken.count} broken or redirecting links (${list(g.broken.urls)}).`); labels.push('BROKEN LINKS') }
  if (i.junkUrls.length) { parts.push(`Pull ${joinList(i.junkUrls.slice(0, 3).map(shortPath))} from Google.`); labels.push('TEST PAGES') }
  return step('WEEK 1', joinList(labels), parts)
}

function weeks13(i: NarrativeInput, g: Groups): Step {
  const parts: string[] = []
  if (g.duplicates.count) parts.push(`Merge the ${g.duplicates.count} pages that repeat each other (${list(g.duplicates.urls)}) into one strong page each, with redirects.${i.city ? ` Each one names ${i.city}.` : ''}`)
  if (g.thin.count) parts.push(`Give the ${g.thin.count} thin pages real content (${list(g.thin.urls)}).`)
  return step('WEEKS 1-3', g.duplicates.count ? 'ONE STRONG PAGE EACH' : 'PAGES WORTH RANKING', parts)
}

function weeks24(i: NarrativeInput): Step {
  const p = i.profile
  if (!p) return null
  const items = [p.title, p.address, p.phone].filter(Boolean)
  return step('WEEKS 2-4', 'ONE NAME EVERYWHERE', [`${joinList(items)}: identical on your website, your Google profile and every directory.`])
}

function month2(i: NarrativeInput, schemaAtDay1: boolean): Step {
  const parts: string[] = []
  const labels: string[] = []
  if (i.profile && (!i.profile.claimed || i.profile.categories.length === 1)) {
    parts.push(`${i.profile.claimed ? '' : 'Claim your Google profile. '}Add every category that fits what you offer.`.trim())
    labels.push('PROFILE')
  }
  if (noSchema(i) && !schemaAtDay1) { parts.push('Add LocalBusiness schema to your home and contact pages.'); labels.push('SCHEMA') }
  return step('MONTH 2', joinList(labels), parts)
}

function authority(i: NarrativeInput): Step {
  const n = i.backlinks?.referringDomains
  if (n === undefined) return null
  const city = i.city || 'your area'
  const text = n < 25
    ? `Only ${fmt(n)} website${n === 1 ? ' links' : 's link'} to you. Earn links from local sites in ${city}: press, business groups, sponsorships. No bought links.`
    : `${fmt(n)} websites already link to you. Point more of that at the pages that sell, and add links from sites in ${city}.`
  return step('MONTH 2 ONWARD', `${(i.city || 'LOCAL').toUpperCase()} AUTHORITY`, [text])
}

function searches(i: NarrativeInput): Step {
  const ranked = [...i.keywords].filter(k => k.volume).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
  if (!ranked.length) return null
  const target = ranked.find(k => k.mapPosition === null || k.mapPosition > 3 || k.organicRank === null || k.organicRank > 10)
  const text = target
    ? `Go after "${target.keyword}", ${fmt(target.volume ?? 0)} searches a month${target.winners[0] ? `, where ${target.winners[0]} wins today` : ''}. Then track rankings monthly.`
    : `Hold your lead on "${ranked[0].keyword}" and track rankings monthly for the next searches that book work.`
  return step('MONTH 3 ONWARD', `WIN THE ${(i.city || 'LOCAL').toUpperCase()} SEARCHES`, [text])
}

export function buildPlan(i: NarrativeInput, fix: { title: string; text: string }, urgent: boolean): PlanStep[] {
  const g = groupFindings(i.findings)
  const schemaAtDay1 = !phoneMismatch(i) && noSchema(i)
  const steps: Step[] = [
    urgent ? step('DAY 1', fix.title.replace(/\.$/, '').toUpperCase(), [fix.text]) : null,
    week1(i, g, fix), weeks13(i, g), weeks24(i), month2(i, schemaAtDay1), authority(i), searches(i),
  ]
  return steps.filter((s): s is PlanStep => s !== null)
}
