import type { BlockRole } from './blocks'

// Length limits in words, by role. A longer line reads as filler and gives the
// model more room to invent.
export const LIMITS: Readonly<Partial<Record<BlockRole, { max: number; label: string }>>> = {
  h1: { max: 12, label: 'hero headline' },
  lede: { max: 40, label: 'hero lede' },
  intro: { max: 45, label: 'section intro' },
  cta: { max: 4, label: 'button label' },
}

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length

export function lengthProblem(role: BlockRole, text: string): string | null {
  const limit = LIMITS[role]
  const n = wordCount(text)
  return limit && n > limit.max ? `${limit.label} is ${n} words, the limit is ${limit.max}` : null
}

const PLACEHOLDERS: ReadonlyArray<{ re: RegExp; what: string }> = [
  { re: /lorem ipsum|dolor sit amet/i, what: 'lorem ipsum filler' },
  { re: /\bTODO\b|\bTBD\b/, what: 'TODO marker' },
  { re: /\{\{|\}\}|\{%|%\}/, what: 'unfilled template token' },
  { re: /your (?:text|heading|title|name|company) here|click (?:here )?to edit|insert (?:text|heading|your)|sample text|placeholder text|add your text|(?:text|heading) goes here/i, what: 'placeholder text' },
  { re: /\[\s*(?:\.{3}|…)\s*\]|\[(?:your|insert|company|business|name|city|phone)[^\]]*\]/i, what: 'bracketed placeholder' },
  { re: /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}\u{2300}-\u{23FF}\u{FE0F}]/u, what: 'emoji used as an icon' },
]

export function placeholderHits(text: string): Array<{ text: string; what: string }> {
  return PLACEHOLDERS.flatMap(({ re, what }) => {
    const m = re.exec(text)
    return m ? [{ text: m[0], what }] : []
  })
}
