import { z } from 'zod'
import type { ResolvedLocation } from '../collect/context'
import { parseExplore } from '../collect/aiCheck'
import type { AiAnswerInput, DoorSerp, SerpMeta, SerpSet } from '../collect/otherNames'
import { parseLocalRows, parseSerpSets } from '../collect/otherNames'
import type { DoorRows } from '../collect/profiles'
import { parseDoorRows } from '../collect/rankings'
import type { Ok, ReportData } from '../types'
import type { RunSession } from './session'

// Later stages reuse what earlier ones already paid for: the door searches, the city
// SERP reads, and the AI answers are read back from the session's saved responses
// instead of being bought again. Nothing here makes a call.

const Near = z.object({ latitude: z.number(), longitude: z.number() })
const DoorArgs = z.object({ keyword: z.string(), near: Near })
const SerpArgs = z.object({
  depth: z.number(),
  queries: z.array(z.object({ keyword: z.string(), locationName: z.string(), device: z.string().optional() })),
})
const AskArgs = z.object({ prompt: z.string() })

const locationAt = (locations: ResolvedLocation[], near: { latitude: number; longitude: number }): ResolvedLocation | undefined =>
  locations.find(l => l.latitude === near.latitude && l.longitude === near.longitude)

interface Door { loc: ResolvedLocation; keyword: string; structured: unknown }

function doors(session: RunSession, locations: ResolvedLocation[]): Door[] {
  return session.responses('get_local_serp_results').flatMap(r => {
    const a = DoorArgs.safeParse(r.args)
    const loc = a.success ? locationAt(locations, a.data.near) : undefined
    return a.success && loc ? [{ loc, keyword: a.data.keyword, structured: r.result.structured }] : []
  })
}

export function doorSerps(session: RunSession, locations: ResolvedLocation[]): DoorSerp[] {
  return doors(session, locations).flatMap(d => {
    const rows = parseLocalRows(d.structured)
    return 'status' in rows ? [] : [{ locationId: d.loc.id, keyword: d.keyword, rows }]
  })
}

export function doorRows(session: RunSession, locations: ResolvedLocation[]): DoorRows[] {
  return doors(session, locations).flatMap(d => {
    try {
      return [{ locationId: d.loc.id, keyword: d.keyword, rows: parseDoorRows(d.structured), source: { tool: 'get_local_serp_results', query: d.keyword, at: session.now() } }]
    } catch { return [] }
  })
}

// The desktop top-20 reads of the city searches, as the name-discovery collector wants them.
export function citySerps(session: RunSession, standing: Ok<ReportData['standing']> | null): SerpSet[] {
  if (!standing) return []
  const byQuery = new Map(standing.citySearches.map(c => [c.query, c.locationId]))
  const out: SerpSet[] = []
  for (const r of session.responses('get_serp_results')) {
    const a = SerpArgs.safeParse(r.args)
    if (!a.success || a.data.depth !== 20 || a.data.queries.some(q => q.device !== 'desktop')) continue
    const metas: SerpMeta[] = a.data.queries.map(q => ({ locationId: byQuery.get(q.keyword) ?? '', kind: 'city', keyword: q.keyword, locationName: q.locationName }))
    const parsed = parseSerpSets(r.result.structured, metas)
    if (!('status' in parsed)) out.push(...parsed.sets.filter(s => s.locationId))
  }
  return out
}

const LABELS: Record<string, string> = { chat_gpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude' }

// `kept`: the assistants the AI check counted. One it left out (it did not answer every question) is not read here, so a name only it
// gave is not shown as found by an assistant the report says was not part of the check.
export function aiAnswerTexts(session: RunSession, questions: Array<{ id: string; locationId: string; text: string }>, kept: readonly string[]): AiAnswerInput[] {
  const out: AiAnswerInput[] = []
  const keep = new Set(kept.map(k => k.toLowerCase()))
  for (const r of session.responses('explore_prompt')) {
    const a = AskArgs.safeParse(r.args)
    const q = a.success ? questions.find(x => x.text === a.data.prompt) : undefined
    if (!q) continue
    try {
      for (const x of parseExplore(r.result)) {
        const assistant = LABELS[x.model] ?? x.model
        if (x.status === 'success' && x.text.trim() && keep.has(assistant.toLowerCase())) out.push({ assistant, text: x.text, locationId: q.locationId, prompt: q.text })
      }
    } catch { /* an unreadable answer adds nothing */ }
  }
  return out
}

// Business names the earlier stages saw: an AI answer naming one of them "picked it instead".
export function knownNames(session: RunSession, locations: ResolvedLocation[], standing: Ok<ReportData['standing']> | null): string[] {
  const names = new Set<string>()
  for (const d of doorRows(session, locations)) for (const row of d.rows) names.add(row.title)
  for (const c of standing?.citySearches ?? []) {
    c.mapWinners.forEach(w => names.add(w.name))
    if (c.organicLeader?.kind === 'business') names.add(c.organicLeader.name)
  }
  return [...names].slice(0, 120)
}
