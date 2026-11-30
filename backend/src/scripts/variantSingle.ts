import { isOk, type ReportData } from '../report/types'
import { prune } from './variantBuilders'

// Single-location variant: keep Houston and the rows that belong to it, recount every
// tally, drop what belonged to the other two locations. Counts in narrative strings are
// trimmed by hand; the page layout is what this input tests.

const KEEP = 'houston'
const at = (id: string): boolean => id === KEEP

function trimStanding(d: ReportData): void {
  const s = d.standing
  if (!isOk(s)) return
  s.doorSearches = s.doorSearches.filter(r => at(r.locationId))
  s.citySearches = s.citySearches.filter(r => at(r.locationId))
  s.tallies = {
    doorSearches: s.doorSearches.length,
    doorNumberOne: s.doorSearches.filter(r => r.position === 1).length,
    doorTop3: s.doorSearches.filter(r => r.position !== null && r.position <= 3).length,
    city: [{ locationId: KEEP, searches: s.citySearches.length, inTop3: s.citySearches.filter(r => r.mapPosition !== null && r.mapPosition <= 3).length, noPack: s.citySearches.filter(r => r.noMapPack).length }],
  }
}

function trimPresence(d: ReportData): void {
  if (isOk(d.grids)) d.grids.grids = d.grids.grids.filter(g => at(g.locationId))
  if (isOk(d.otherNames)) d.otherNames.items = d.otherNames.items.filter(i => at(i.locationId))
  if (isOk(d.profiles)) {
    d.profiles.rows = d.profiles.rows.filter(r => at(r.locationId))
    const row = d.profiles.rows[0]
    d.profiles.totalReviews = row?.reviews ?? 0
    d.profiles.mostOneStar = row && row.reviews && row.oneStar !== null ? { locationId: KEEP, pct: Math.round((row.oneStar / row.reviews) * 1000) / 10 } : null
  }
  if (isOk(d.volumes)) {
    d.volumes.rows = d.volumes.rows.filter(r => at(r.locationId))
    const total = d.volumes.rows.reduce((s, r) => s + (r.volume ?? 0), 0)
    d.volumes.share = { focusLocationId: KEEP, focusVolume: total, measuredTotal: total, focusPct: 100 }
  }
}

function trimAi(d: ReportData): void {
  const a = d.aiCheck
  if (!isOk(a)) return
  a.questions = a.questions.filter(q => at(q.locationId))
  const ids = new Set(a.questions.map(q => q.id))
  a.answers = a.answers.filter(x => ids.has(x.questionId))
  a.tallies = { asked: a.answers.length, named: a.answers.filter(x => x.named).length, perQuestion: a.questions.map(q => ({ questionId: q.id, asked: a.answers.length, named: a.answers.filter(x => x.named).length })) }
}

function trimWebsite(d: ReportData): void {
  const w = d.website
  if (!isOk(w)) return
  const local = w.defects.localPhone.evidence
  if (local) {
    local.locationPages = local.locationPages.filter(p => at(p.locationId))
    local.profilePhones = local.profilePhones.slice(0, 1)
  }
  const ms = w.defects.missingSchema.evidence
  if (ms) ms.locationPagesChecked = 1
  const source = w.defects.thinLocationPage.source ?? w.sitemap.source
  w.defects.thinLocationPage = { status: 'clear', evidence: null, note: null, source }
}

function trimNarrative(d: ReportData): void {
  const n = d.narrative
  n.cover = { headline: '425 reviews. One clinic.', accent: n.cover.accent, intro: 'Okay. We ranked your clinic from its front door, from 25 points around it, and across Houston. We read your Google profile, your backlinks and every page in your sitemap, and we asked four AI assistants about you. Here’s what we found and exactly what we’d do about it.' }
  n.summary = { ...n.summary, doorsText: 'We searched 4 treatments from your address. You were #1 for 3 and top 3 for all 4.', working: '425 Google reviews. #1 on the map at your door for three core treatments.' }
  n.standing.callout = 'Houston: in the map pack for none of the four city searches. Houston is 3,110 of the 3,110 monthly searches we could measure. That’s where the business is, and that’s where the map skips you.'
  n.grids.captions = n.grids.captions.filter(c => at(c.locationId))
  n.grids.closing = 'You show up at all 15 points we count. In Houston you hold the top 3 at 7 of 15 points, and NakedMD, with 649 reviews, takes the most squares.'
  n.otherNames.cards = n.otherNames.cards.filter(c => c.id !== 'clear-image-laser-studio')
  n.otherNames.intro = 'Local search runs on one consistent name, address and phone. Google is finding two other names tied to your address, your phone or your brand.'
  n.otherNames.whyBody = 'Google and AI can’t ask you. They go by what the web says. Right now the web says your Houston phone belongs to two businesses, and “Glow” in Houston is someone else. One name, one address, one phone, everywhere.'
  n.profiles.yourProfiles = 'Claimed. Medical spa plus Facial spa, Laser hair removal, Spa and Tattoo removal. One local phone number, while the website shows one 833 number.'
  n.aiCheck.verdicts = n.aiCheck.verdicts.slice(0, 4)
  n.aiCheck.headline = '0 of 4 answers name you.'
  n.aiCheck.intro = 'We asked ChatGPT, Perplexity, Gemini and Claude the question a patient would ask: the best med spa in Houston.'
  n.measurements.riskTitle = 'Nothing that risks your clinic'
}

function trimMeasurements(d: ReportData): void {
  const swap: Record<string, string> = { 'location-page-phones': '0 of 1', 'ai-named': '0 of 4, none in Houston', reviews: '425 on one profile', 'other-names': 'New Look Asthetics' }
  d.measurements = d.measurements.map(m => (swap[m.key] ? { ...m, today: swap[m.key] ?? m.today } : m))
  d.measurements = d.measurements.map(m => (m.key === 'location-page-phones' ? { ...m, target: '1 of 1' } : m))
}

export function singleLocation(base: ReportData): ReportData {
  const d = structuredClone(base)
  d.meta.locations = d.meta.locations.filter(l => at(l.id))
  d.meta.caveats = d.meta.caveats.filter(c => c.page !== 4).map(c => (c.page === 5 ? c : c))
  trimStanding(d); trimPresence(d); trimAi(d); trimWebsite(d); trimNarrative(d); trimMeasurements(d)
  const door = isOk(d.standing) ? d.standing.doorSearches.length : 0
  const city = isOk(d.standing) ? d.standing.citySearches.length : 0
  d.cover = { ...d.cover, searchesChecked: door + city, mapGrids: 1 }
  d.findings = d.findings
    .filter(f => ![2, 10, 14].includes(f.id))
    .map(f => ({ ...f, evidence: f.evidence.map(e => ({ path: e.path === 'otherNames.items[2]' ? 'otherNames.items[1]' : e.path })) }))
  return prune(d)
}
