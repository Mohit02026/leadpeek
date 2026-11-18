import { GENERAL, SECTORS, sectorOfText } from './trades'

// Which gallery sites are worth one measurement. Pure code over the collected index: live url,
// real site (not a hosted demo), relevant sector, and a quality prior from how many galleries
// list it and whether Awwwards honoured it. Spread over sectors so no trade is starved.

export interface IndexRecord {
  id: string; source: string; title: string; url: string | null; host: string | null
  tags: string[]; from: string[]; seenIn?: string[]; template?: boolean
}
export interface Candidate { id: string; url: string; host: string; text: string; sector: string; prior: number }

const DEMO_HOST = /\.(webflow\.io|framer\.(website|app|ai|media)|squarespace\.com|wixsite\.com|myshopify\.com|carrd\.co|vercel\.app|netlify\.app|github\.io|pages\.dev|notion\.site|super\.site|readymag\.com|behance\.net|dribbble\.com)$/i
const NOT_A_SITE = /(^|\.)(google|youtube|facebook|instagram|twitter|x|linkedin|pinterest|apple|amazon|awwwards|land-book|siteinspire)\.[a-z.]+$/i

export function priorOf(r: IndexRecord): number {
  let p = 5
  if ((r.seenIn ?? []).length >= 2) p += 4
  if (r.from.some(f => /sites_of_the_day/.test(f))) p += 4
  else if (r.from.some(f => /honorable|nominees/.test(f))) p += 2
  if (r.source === 'siteinspire') p += 1
  return Math.min(15, p)
}

export const slugOf = (host: string): string => host.toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

export function candidatesOf(records: IndexRecord[], opts: { perSector: number; general: number; skipHosts: ReadonlySet<string> }): Candidate[] {
  const seen = new Set<string>()
  const all: Candidate[] = []
  for (const r of records) {
    if (!r.url || !r.host || r.template || !/^https?:/i.test(r.url)) continue
    if (DEMO_HOST.test(r.host) || NOT_A_SITE.test(r.host) || opts.skipHosts.has(r.host) || seen.has(r.host)) continue
    seen.add(r.host)
    // Style tags (Clean, Minimal, Studio ...) say nothing about the trade, so only title, domain and the
    // trade or industry the site was found under count.
    const text = [r.title, r.host.replace(/[.-]/g, ' '), ...r.from.map(f => f.replace(/^[a-z]+:/, '').replace(/[-_]/g, ' '))].join(' ')
    all.push({ id: slugOf(r.host), url: r.url, host: r.host, text, sector: sectorOfText(text), prior: priorOf(r) })
  }
  const byPrior = (a: Candidate, b: Candidate): number => b.prior - a.prior || a.id.localeCompare(b.id)
  const lists = SECTORS.map(s => all.filter(c => c.sector === s.id).sort(byPrior).slice(0, opts.perSector))
  lists.push(all.filter(c => c.sector === GENERAL).sort(byPrior).slice(0, opts.general))
  // Round-robin over the sectors, so any prefix of the queue (a partial batch) covers every trade.
  const out: Candidate[] = []
  for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i])
  return out
}
