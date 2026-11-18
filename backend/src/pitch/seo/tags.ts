import { decode } from '../qa/context'

// Reads <meta> and <link> tags of a finished page without a DOM: the gate checks what the
// browser and crawlers actually receive, not what a builder meant to write.

export interface Tag { tag: 'meta' | 'link'; attrs: Record<string, string> }

const TAG = /<(meta|link)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi
const ATTR = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')|([a-zA-Z_:][\w:.-]*)(?=\s|$)/g

export function headOf(html: string): string {
  const m = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)
  return m ? m[1] : ''
}

function attrsOf(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of raw.matchAll(ATTR)) {
    if (m[1]) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? '')
    else if (m[4]) out[m[4].toLowerCase()] = ''
  }
  return out
}

export function headTags(html: string): Tag[] {
  const head = headOf(html).replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, '')
  return [...head.matchAll(TAG)].map(m => ({ tag: m[1].toLowerCase() as Tag['tag'], attrs: attrsOf(m[2]) }))
}

export const metaBy = (tags: Tag[], key: 'name' | 'property', value: string): Tag[] =>
  tags.filter(t => t.tag === 'meta' && t.attrs[key]?.toLowerCase() === value)

export const linkRel = (tags: Tag[], rel: string): Tag[] =>
  tags.filter(t => t.tag === 'link' && (t.attrs.rel ?? '').toLowerCase().split(/\s+/).includes(rel))

export const content = (t: Tag | undefined): string => (t?.attrs.content ?? '').trim()

export const digits = (s: string): string => s.replace(/\D/g, '')

export const words = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9']+/).filter(Boolean)
