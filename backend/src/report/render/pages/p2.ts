import { cityNotRunLine, isOk, packSearches, type Ok, type ReportData } from '../../types'
import { auditRows, groupAudit, kindsLine, type AuditGroup } from '../auditGroups'
import { html, type Safe } from '../esc'
import { endSentence, fmtInt, listAnd } from '../format'
import { focusLocation, locationCount, type Ctx } from '../ctx'
import { eyebrow, headline, pageShell, textBox, twoCol } from '../parts'
import { sourceFor } from '../source'

// reason is set only for a card that could not be filled: the card shows a short fixed phrase and the page prints
// each distinct full reason once, below the cards (three cards would otherwise repeat the same technical text).
interface Card { num: string; bad: boolean; label: string; body: string; reason?: string }

const NOT_CHECKED = 'Not checked'
const missing = (label: string, reason: string): Card => ({ num: '—', bad: false, label, body: NOT_CHECKED, reason })
const ratio = (n: number, of: number): string => `${fmtInt(n)} of ${fmtInt(of)}`

function doorsCard(c: Ctx): Card {
  const s = c.d.standing
  const label = locationCount(c) > 1 ? '#1 at your own doors' : '#1 at your own door'
  if (!isOk(s)) return missing(label, s.reason)
  if (s.tallies.doorSearches === 0) return { num: '—', bad: false, label, body: c.d.narrative.summary.doorsText }
  const n = s.tallies.doorNumberOne
  return { num: ratio(n, s.tallies.doorSearches), bad: n === 0, label, body: c.d.narrative.summary.doorsText }
}

function cityCard(c: Ctx): Card {
  const s = c.d.standing
  const focus = focusLocation(c)
  const label = `${focus?.label ?? 'City'} map packs`
  if (!isOk(s)) return missing(label, s.reason)
  if (s.cityNotRun) return { num: '—', bad: false, label, body: cityNotRunLine(s.cityNotRun) }
  const t = s.tallies.city.find(x => x.locationId === focus?.id)
  if (!t) return missing(label, `no city searches ran for ${focus?.label ?? 'this location'}`)
  // No search showed a pack: "0 of 4" would read as a pack that was lost.
  if (packSearches(t) === 0) return { num: '—', bad: false, label, body: c.d.narrative.summary.cityText }
  return { num: ratio(t.inTop3, t.searches), bad: t.inTop3 === 0, label, body: c.d.narrative.summary.cityText }
}

// The AI card counts the focus location's question; with no such question it counts every answer.
export function aiCount(c: Ctx): { named: number; asked: number; forFocus: boolean } | null {
  const a = c.d.aiCheck
  if (!isOk(a)) return null
  const focus = focusLocation(c)
  const ids = new Set(a.questions.filter(q => q.locationId === focus?.id).map(q => q.id))
  const rows = a.tallies.perQuestion.filter(q => ids.has(q.questionId))
  if (!rows.length) return { named: a.tallies.named, asked: a.tallies.asked, forFocus: false }
  return { named: rows.reduce((s, r) => s + r.named, 0), asked: rows.reduce((s, r) => s + r.asked, 0), forFocus: true }
}

function aiCard(c: Ctx): Card {
  const a = c.d.aiCheck
  const focus = focusLocation(c)
  const cnt = aiCount(c)
  if (!isOk(a) || !cnt) return missing('AI answers', isOk(a) ? 'no answers' : a.reason)
  const label = cnt.forFocus ? `${focus?.label ?? ''} AI answers` : 'AI answers naming you'
  return { num: ratio(cnt.named, cnt.asked), bad: cnt.named === 0, label, body: c.d.narrative.summary.aiText }
}

// One line per distinct reason, naming the cards it covers.
function reasonsNote(cards: Card[]): Safe | '' {
  const byReason = new Map<string, string[]>()
  for (const k of cards) if (k.reason) byReason.set(k.reason, [...(byReason.get(k.reason) ?? []), k.label])
  if (!byReason.size) return ''
  const lines = [...byReason].map(([reason, labels]) => `${listAnd(labels)} not checked: ${endSentence(reason)}`)
  return html`<p class="body stats-note">${lines.join(' ')}</p>`
}

const statHtml = (k: Card): Safe =>
  html`<div class="stat"><div class="num ${k.num === '—' ? 'mute' : k.bad ? 'bad' : ''}">${k.num}</div><div class="t3">${k.label}</div><p class="body">${k.body}</p></div>`

// tight: the audit section follows, so the panel gives up some of its minimum height to leave it room above the footer.
function fixPanel(c: Ctx, tight: boolean): Safe {
  const n = c.d.narrative.summary
  const cls = tight ? 'panel fix tight' : 'panel fix'
  if (c.d.summary.fixTodayFindingId !== null) {
    return html`<div class="${cls}"><span class="label">Fix this today</span><div class="ft">${n.fixTitle}</div><p class="body">${n.fixBody}</p></div>`
  }
  const gaps = unavailableNames(c)
  const open = gaps.length ? ` ${gaps.join(', ')} could not be read, so those checks are open.` : ''
  const list = isOk(c.d.backlinks) && !c.d.backlinks.listRead ? ' The list of sites linking to you was unavailable, so lookalike domains and directories are unchecked.' : ''
  const tail = open + list
  return html`<div class="${cls}"><span class="label">Fix this today</span><div class="ft">Nothing urgent to fix today.</div><p class="body">${`The checks in this report found nothing that needs fixing today. The plan keeps what is working in place.${tail}`}</p></div>`
}

export function unavailableNames(c: Ctx): string[] {
  const d = c.d
  const pairs: Array<[string, { status: string }]> = [['Rankings', d.standing], ['Grids', d.grids], ['Other names', d.otherNames], ['Profiles', d.profiles], ['Backlinks', d.backlinks], ['Search volumes', d.volumes], ['The AI check', d.aiCheck], ['The website check', d.website]]
  const names = pairs.filter(([, s]) => s.status !== 'ok').map(([n]) => n)
  return isOk(d.standing) && d.standing.cityNotRun ? ['City searches', ...names] : names
}

// The site audit as its own section: its problems grouped by area, the two worst areas with their biggest problems named (more areas
// and the fix are on the audit page). Shown only when the audit has a problem list with a warning or worse; notices alone do not earn the room.
function auditGroups(c: Ctx): { a: NonNullable<ReturnType<typeof auditOf>>; groups: AuditGroup[] } | null {
  const a = auditOf(c)
  const types = a?.types ?? []
  return a && types.some(t => t.severity !== 'notice') ? { a, groups: groupAudit(types) } : null
}

function auditOf(c: Ctx): Ok<ReportData['website']>['sitemap']['audit'] {
  const w = c.d.website
  return isOk(w) ? w.sitemap.audit : undefined
}

function auditStrip(c: Ctx): Safe | '' {
  const g = auditGroups(c)
  if (!g) return ''
  return html`<div class="audit top"><div class="t3">What the site audit found</div><p class="sub">${kindsLine(g.groups, g.a.pages, 2)}</p>${auditRows(g.groups, 2, 2)}</div>`
}

export function page2(c: Ctx): Safe {
  const n = c.d.narrative
  const cards = [doorsCard(c), cityCard(c), aiCard(c)]
  const tight = auditGroups(c) !== null
  const body = html`${eyebrow('The short version')}${headline(n.summary.headline)}
    <div class="stats">${cards.map(statHtml)}</div>${reasonsNote(cards)}${fixPanel(c, tight)}${auditStrip(c)}
    ${twoCol(textBox('What’s working', n.summary.working, !tight, tight), textBox('What’s not', n.summary.notWorking, !tight, tight))}`
  return pageShell(c, 2, 'pale', body, sourceFor(c, 2))
}
