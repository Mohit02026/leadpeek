import fs from 'node:fs'
import path from 'node:path'
import { DesignBrief } from '../pitch/types'
import { layoutSignature } from '../pitch/director/layouts'
import { archetypeIdOf } from '../pitch/director/archetypes'

// Card C7b sameness analysis: do the five AI builds look generated from one template?
// Pairwise Jaccard overlap of (a) the brief's body layout families, (b) class names used in
// the markup, (c) CSS declarations (property:value) in the page's own <style>, (d) section
// id sequence; plus the class names, declarations and 3-word phrases found on 3+ pages.
// Reads trial2/<host>.ai.html and trial2/state/<host>.brief.json; writes trial2/sameness.json.
// Usage: npx ts-node --transpile-only src/scripts/trial2Sameness.ts

const TRIAL = path.resolve(__dirname, '../../../research/pitch-pipeline/trial2')
const HOSTS = ['www.conwayelectric.com', 'www.trianglecrc.com', 'www.stephen.photography', 'crystalclearpainting.com', 'www.lessencedayspa.com']
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

interface Page { host: string; brief: DesignBrief; html: string; classes: Set<string>; decls: Set<string>; sections: string[]; phrases: Set<string> }

const bodyOf = (html: string): string => (html.split(/<body[^>]*>/i)[1] ?? html).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')

function classesOf(html: string): Set<string> {
  const s = new Set<string>()
  for (const m of bodyOf(html).matchAll(/class="([^"]+)"/g)) m[1].split(/\s+/).filter(Boolean).forEach(c => s.add(c))
  return s
}

// Declarations from every <style>, ids normalised so "#hero .x" and "#about .x" rules compare by content.
function declsOf(html: string): Set<string> {
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n')
  const s = new Set<string>()
  for (const m of css.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/gi)) {
    if (m[1].startsWith('--')) continue
    s.add(`${m[1].trim()}: ${m[2].trim().replace(/\s+/g, ' ')}`)
  }
  return s
}

const textOf = (html: string): string => bodyOf(html).replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').toLowerCase()

function phrasesOf(html: string): Set<string> {
  const w = textOf(html).split(/[^a-z']+/).filter(Boolean)
  const s = new Set<string>()
  for (let i = 0; i + 2 < w.length; i++) s.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`)
  return s
}

function load(host: string): Page {
  const file = fs.existsSync(path.join(TRIAL, `${host}.ai.html`)) ? `${host}.ai.html` : `${host}.html`
  const html = fs.readFileSync(path.join(TRIAL, file), 'utf8')
  const brief = DesignBrief.parse(JSON.parse(fs.readFileSync(path.join(TRIAL, 'state', `${host}.brief.json`), 'utf8')))
  const sections = [...bodyOf(html).matchAll(/<(section|header|footer)\b[^>]*\bid="([^"]+)"/g)].map(m => m[2])
  return { host, brief, html, classes: classesOf(html), decls: declsOf(html), sections, phrases: phrasesOf(html) }
}

function jaccard<T>(a: Set<T>, b: Set<T>): number {
  const inter = [...a].filter(x => b.has(x)).length
  const union = new Set([...a, ...b]).size
  return union ? +(inter / union).toFixed(2) : 0
}

type Metric = (p: Page) => Set<string>
const METRICS: Record<string, Metric> = {
  layoutFamilies: p => new Set(layoutSignature(p.brief)),
  sectionIds: p => new Set(p.sections),
  classNames: p => p.classes,
  cssDeclarations: p => p.decls,
}

function pairwise(pages: Page[]): Record<string, Record<string, number>> {
  const res: Record<string, Record<string, number>> = {}
  for (const [name, f] of Object.entries(METRICS)) {
    res[name] = {}
    for (let i = 0; i < pages.length; i++) for (let j = i + 1; j < pages.length; j++) res[name][`${short(pages[i].host)}~${short(pages[j].host)}`] = jaccard(f(pages[i]), f(pages[j]))
  }
  return res
}

const short = (h: string): string => h.replace(/^www\./, '').split('.')[0]
const mean = (o: Record<string, number>): number => { const v = Object.values(o); return +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) }

// Items present on at least `min` of the pages, most widespread first.
function common(pages: Page[], f: Metric, min = 3): Array<{ item: string; pages: number }> {
  const count = new Map<string, number>()
  pages.forEach(p => f(p).forEach(x => count.set(x, (count.get(x) ?? 0) + 1)))
  return [...count].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).map(([item, n]) => ({ item, pages: n }))
}

function profile(p: Page): Record<string, unknown> {
  return {
    host: p.host, archetype: archetypeIdOf(p.brief.heroArchetype ?? ''), references: p.brief.references.map(r => r.id),
    fonts: p.brief.fontPair, accent: p.brief.accentHex, layouts: layoutSignature(p.brief), sections: p.sections,
    interactions: p.brief.sections.filter(s => s.interaction).map(s => s.interaction), classCount: p.classes.size, declCount: p.decls.size,
  }
}

function main(): void {
  const pages = HOSTS.map(load)
  const pw = pairwise(pages)
  const result = {
    profiles: pages.map(profile),
    pairwise: pw,
    meanJaccard: Object.fromEntries(Object.entries(pw).map(([k, v]) => [k, mean(v)])),
    classesOn3Plus: common(pages, p => p.classes),
    declarationsOn4Plus: common(pages, p => p.decls, 4).slice(0, 60),
    phrasesOn3Plus: common(pages, p => p.phrases).slice(0, 60),
  }
  fs.writeFileSync(path.join(TRIAL, 'sameness.json'), JSON.stringify(result, null, 2))
  out(JSON.stringify({ meanJaccard: result.meanJaccard, pairwise: pw }, null, 2))
  out(`classes on 3+ pages: ${result.classesOn3Plus.map(c => `${c.item}(${c.pages})`).join(', ')}`)
  out(`declarations on 4+ pages: ${result.declarationsOn4Plus.length}; top: ${result.declarationsOn4Plus.slice(0, 25).map(c => `${c.item}(${c.pages})`).join(' | ')}`)
  out(`phrases on 3+ pages: ${result.phrasesOn3Plus.map(c => `"${c.item}"(${c.pages})`).join(', ')}`)
}

main()
