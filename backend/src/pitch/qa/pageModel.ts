import { visibleText } from '../../lib/pitchQa'
import { allElements, El, parseHtml } from '../kit/htmlReader'
import { decode } from './context'
import { fullText } from './antiAi'
import { jsonLdBlocks } from './claims'

// The parts of a finished page the ledger and SEO checks read.

export interface PageModel {
  html: string
  root: El
  els: El[]
  text: string
  title: string
  meta: string
  headings: Array<{ level: number; text: string }>
  tels: string[]
  links: Array<{ href: string; text: string; el: El }>
  jsonld: Array<Record<string, unknown>>
  jsonldValid: boolean
}

function nodesOf(v: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(v)) return v.flatMap(nodesOf)
  if (typeof v !== 'object' || !v) return []
  const o = v as Record<string, unknown>
  return [o, ...nodesOf(o['@graph'])]
}

export function readPage(html: string): PageModel {
  const root = parseHtml(html)
  const els = allElements(root)
  const links = els.filter(e => e.tag === 'a' && e.attrs.href !== undefined).map(el => ({ href: el.attrs.href, text: fullText(el), el }))
  const parsed: Array<Record<string, unknown>> = []
  let valid = true
  for (const b of jsonLdBlocks(html)) {
    try { parsed.push(...nodesOf(JSON.parse(b))) } catch { valid = false }
  }
  return {
    html, root, els,
    text: decode(visibleText(html)),
    title: decode(/<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').trim(),
    meta: decode(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ?? '').trim(),
    headings: els.filter(e => /^h[1-6]$/.test(e.tag)).map(e => ({ level: +e.tag[1], text: fullText(e) })),
    tels: links.filter(l => /^tel:/i.test(l.href)).map(l => l.href.replace(/^tel:/i, '')),
    links, jsonld: parsed, jsonldValid: valid,
  }
}

export const includesWord = (hay: string, needle: string): boolean => hay.toLowerCase().includes(needle.toLowerCase())
