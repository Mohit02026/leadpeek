// robots.txt: the group for our user agent (else "*"), allow/disallow with
// longest-match-wins, crawl-delay and Sitemap lines. Pure and offline.

export interface RobotsRules {
  rules: Array<{ allow: boolean; pattern: string }>
  crawlDelaySec: number | null
  sitemaps: string[]
}

interface Group { agents: string[]; rules: RobotsRules['rules']; delay: number | null }

function readGroups(text: string): { groups: Group[]; sitemaps: string[] } {
  const groups: Group[] = []
  const sitemaps: string[] = []
  let cur: Group | null = null
  let lastWasAgent = false
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$/.exec(raw.replace(/#.*$/, ''))
    if (!m) continue
    const key = m[1].toLowerCase()
    if (key === 'sitemap') { if (m[2]) sitemaps.push(m[2]); continue }
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [], delay: null }; groups.push(cur) }
      cur.agents.push(m[2].toLowerCase())
      lastWasAgent = true
      continue
    }
    lastWasAgent = false
    if (!cur) continue
    if (key === 'allow' || key === 'disallow') { if (m[2] !== '' || key === 'allow') cur.rules.push({ allow: key === 'allow', pattern: m[2] }) }
    else if (key === 'crawl-delay' && Number.isFinite(Number(m[2]))) cur.delay = Number(m[2])
  }
  return { groups, sitemaps }
}

export function parseRobots(text: string, agentToken = 'siteaudit'): RobotsRules {
  const { groups, sitemaps } = readGroups(text)
  const own = groups.filter(g => g.agents.some(a => a !== '*' && agentToken.includes(a)))
  const picked = own.length ? own : groups.filter(g => g.agents.includes('*'))
  const rules = picked.flatMap(g => g.rules)
  const delays = picked.map(g => g.delay).filter((d): d is number => d !== null)
  return { rules, crawlDelaySec: delays.length ? Math.max(...delays) : null, sitemaps }
}

function matches(pattern: string, path: string): boolean {
  if (pattern === '') return false
  const anchored = pattern.endsWith('$')
  const body = (anchored ? pattern.slice(0, -1) : pattern).split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
  return new RegExp(`^${body}${anchored ? '$' : ''}`).test(path)
}

// The longest matching pattern decides; allow wins a tie.
export function robotsAllows(r: RobotsRules, pathAndQuery: string): boolean {
  let best: { allow: boolean; len: number } | null = null
  for (const rule of r.rules) {
    if (!matches(rule.pattern, pathAndQuery)) continue
    const len = rule.pattern.length
    if (!best || len > best.len || (len === best.len && rule.allow)) best = { allow: rule.allow, len }
  }
  return best ? best.allow : true
}
