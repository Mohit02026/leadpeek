import type { EvalFailure } from '../types'
import { BANNED_COPY, visibleText } from '../../lib/pitchQa'
import { allElements, describe, El, parseHtml } from '../kit/htmlReader'
import { loadInteractions } from '../kit/interactions'
import { fail } from './context'
import { fullText } from './antiAi'

// anti-ai-qa.md Part B, the tells that can be detected in code. Banned fonts and the
// gradient scrim are reported by kitLint (font-families, gradient-scrim); counts of
// generic structures by the rubric (tell-cards, tell-skeleton, tell-gradient).
// Not detectable here: same section formula repeated, zigzag monotony, bento rhythm,
// generic copy, inconsistent CTA labels (left to the advisory review and the user).

const ARROW = /(?:→|⟶|➜|➔|->|›|»)\s*$/
const PHRASES = /take it to the next level|world[- ]class|one[- ]stop[- ]shop|cutting[- ]edge|state[- ]of[- ]the[- ]art|game[- ]chang|best[- ]in[- ]class|unparalleled|passionate about/i
const FAKE_LABEL = /\bEST\.?\s*(19|20)\d{2}\b|\bv\d+\.\d+(\.\d+)?\b|\b\d{1,3}\.\d{3,}\s*°?\s*[NS],?\s/
const NEAR_BLACK = /#(0b0b0b|111|111111|0d1117)\b/i

function arrows(els: El[], css: string): EvalFailure[] {
  const out = els.filter(e => (e.tag === 'a' || e.tag === 'button') && ARROW.test(fullText(e)))
    .map(e => fail('tell-arrow', 'block', `arrow appended to "${fullText(e).slice(0, 40)}"`, { selector: describe(e) }))
  for (const m of css.matchAll(/([^{}]+)\{[^}]*content\s*:\s*["'][^"']*(?:→|⟶|➜|➔|->|›|»)[^"']*["']/g)) {
    out.push(fail('tell-arrow', 'block', `arrow added by CSS content on ${m[1].trim()}`, { selector: m[1].trim() }))
  }
  return out
}

function trackedCaps(css: string): EvalFailure[] {
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(m => /text-transform\s*:\s*uppercase/i.test(m[2]) && /letter-spacing\s*:\s*(?:0?\.1[2-9]|0?\.[2-9]|[1-9][\d.]*)\d*em/i.test(m[2]))
  return rules.map(m => fail('tell-caps', rules.length >= 2 ? 'block' : 'warn', `tracked all-caps label style on ${m[1].trim()} (eyebrow tell)`, { selector: m[1].trim() }))
}

function markers(els: El[]): EvalFailure[] {
  return els.filter(e => e.children.length === 0 && /^0[1-9]\.?$/.test(fullText(e)))
    .map(e => fail('tell-marker', 'block', `numbered marker "${fullText(e)}" on content that is not a sequence`, { selector: describe(e) }))
}

function emoji(text: string): EvalFailure[] {
  const m = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]/u.exec(text)
  return m ? [fail('tell-emoji', 'block', `emoji "${m[0]}" used as an icon`)] : []
}

function gradientText(css: string): EvalFailure[] {
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(m => /background-clip\s*:\s*text/i.test(m[2]) && /gradient\(/i.test(m[2]))
    .map(m => fail('tell-gradient-text', 'block', `gradient fill on text at ${m[1].trim()}`, { selector: m[1].trim() }))
}

function headlineAccent(els: El[]): EvalFailure[] {
  const out: EvalFailure[] = []
  for (const h of els.filter(e => /^h[12]$/.test(e.tag))) {
    const words = fullText(h).split(/\s+/).length
    for (const a of allElements(h).filter(e => /^(em|i|b|strong|mark)$/.test(e.tag))) {
      if (words >= 3 && fullText(a).split(/\s+/).length === 1) out.push(fail('tell-headline-accent', 'warn', `one word of the headline is accented: "${fullText(a)}"`, { selector: describe(h) }))
    }
  }
  return out
}

const rgb = (hex: string): number[] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const near = (a: string, b: string, d: number): boolean => rgb(a).every((v, i) => Math.abs(v - rgb(b)[i]) <= d)

function palette(html: string): EvalFailure[] {
  const hexes = [...new Set((html.match(/#[0-9a-f]{6}\b/gi) ?? []).map(h => h.toLowerCase()))]
  const out: EvalFailure[] = []
  if (hexes.some(h => near(h, '#f4f1ea', 8)) && hexes.some(h => near(h, '#d97757', 28))) out.push(fail('tell-palette', 'warn', 'cream ground (#F4F1EA) with a terracotta accent (#D97757) is the calibrated AI default'))
  const black = NEAR_BLACK.exec(html)
  if (black) out.push(fail('tell-palette', 'warn', `${black[0]} stands in for black (template default)`))
  return out
}

function spectacle(html: string): EvalFailure[] {
  const ids = new Set([...html.matchAll(/data-ix=["']([^"']+)["']/g)].map(m => m[1]))
  const loud = loadInteractions().filter(i => i.spectacle && ids.has(i.id)).map(i => i.id)
  return loud.length > 1 ? [fail('tell-spectacle', 'block', `${loud.length} spectacle interactions (${loud.join(', ')}); one at most`)] : []
}

// Copy that talks about the page or its photos instead of the business ("the people in this photo are...", "further down the page you will find...").
const NARRATION = /\b(in this (?:photo|picture|image)|in the (?:photo|picture|image) (?:above|below)|further down (?:the|this) page|below you(?:'ll| will) find|on this page you(?:'ll| will) find|you will find (?:the|our) [a-z ]{3,40} (?:below|further down)|scroll (?:down )?(?:to|for)|as you can see|this (?:page|section) (?:shows|lists|contains|covers))\b/i

export function partBFailures(html: string): EvalFailure[] {
  const els = allElements(parseHtml(html))
  const css = els.filter(e => e.tag === 'style').map(e => e.text).join('\n')
  const text = visibleText(html)
  const copy = BANNED_COPY.exec(text) ?? PHRASES.exec(text)
  const label = FAKE_LABEL.exec(text)
  const narrates = NARRATION.exec(text)
  return [
    ...arrows(els, css), ...trackedCaps(css), ...markers(els), ...emoji(text), ...gradientText(css), ...headlineAccent(els), ...palette(html), ...spectacle(html),
    ...(copy ? [fail('tell-copy', 'block', `banned phrase "${copy[0]}"`)] : []),
    ...(label ? [fail('tell-label', 'warn', `decorative micro-label "${label[0]}"`)] : []),
    ...(narrates ? [fail('tell-narration', 'block', `copy describes the page or its photos ("${narrates[0]}"): say what the business offers, not where things are on the page`)] : []),
  ]
}
