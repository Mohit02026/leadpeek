import type { LintFailure } from './kitLint'
import type { Applied, ParsedPage } from './page'
import { resolveVars } from './page'
import { isDarkMedia } from './cssReader'
import type { El } from './htmlReader'
import { describe, descendants, ownText } from './htmlReader'

// Photo rules: no gradient scrim over a photo; text over a photo only on a
// solid panel. Positioning is read across all media queries (worst case).

const GRADIENT = /(linear|radial|conic|repeating-linear|repeating-radial)-gradient\(/i
const MEDIA_TAGS = new Set(['img', 'picture', 'video'])
const BG = /^background(-color|-image)?$/

const live = (p: ParsedPage, el: El): Applied[] => p.declsFor(el).filter(d => !isDarkMedia(d.media))

function hasPhotoBg(p: ParsedPage, el: El): boolean {
  return live(p, el).some(d => !d.pseudo && BG.test(d.prop) && /url\(/i.test(resolveVars(d.value, p.vars)))
}

function isPhoto(p: ParsedPage, el: El): boolean {
  return MEDIA_TAGS.has(el.tag) || hasPhotoBg(p, el)
}

function containsPhoto(p: ParsedPage, el: El): boolean {
  return isPhoto(p, el) || descendants(el).some(d => isPhoto(p, d))
}

function isOverlay(p: ParsedPage, el: El, pseudo = false): boolean {
  return live(p, el).some(d => d.pseudo === pseudo && d.prop === 'position' && /absolute|fixed/i.test(d.value))
}

// A photo next to the element inside the same parent (not the body).
function photoSibling(p: ParsedPage, el: El): boolean {
  const parent = el.parent
  if (!parent || parent.tag === 'body' || parent.tag === '#document') return false
  return parent.children.some(s => s !== el && containsPhoto(p, s)) || hasPhotoBg(p, parent)
}

function scrimAt(p: ParsedPage, el: El, d: Applied): boolean {
  const v = resolveVars(d.value, p.vars)
  if (!BG.test(d.prop) || !GRADIENT.test(v)) return false
  if (/url\(/i.test(v)) return true
  if (d.pseudo) return isOverlay(p, el, true) && containsPhoto(p, el)
  return isOverlay(p, el) && photoSibling(p, el)
}

export function gradientScrim(p: ParsedPage): LintFailure[] {
  const out = new Map<string, LintFailure>()
  for (const el of p.elements) {
    for (const d of live(p, el)) {
      if (scrimAt(p, el, d) && !out.has(d.selector)) {
        out.set(d.selector, { rule: 'gradient-scrim', message: `gradient over a photo on ${describe(el)}`, selector: d.selector })
      }
    }
  }
  return [...out.values()]
}

const SOLID_WORD = /^(?!transparent|none|inherit|initial|unset|currentcolor)[a-z]+$/i

function isSolidColour(value: string): boolean {
  const v = value.trim()
  if (GRADIENT.test(v) || /url\(|color-mix|transparent/i.test(v)) return false
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})\b/i.test(v) || (/^#[0-9a-f]{8}$/i.test(v) && /ff$/i.test(v))) return true
  const fn = /^(rgba?|hsla?|oklch|oklab|lab|lch)\(([^)]*)\)/i.exec(v)
  if (fn) {
    const alpha = /(?:\/|,)\s*([\d.]+%?)\s*$/.exec(fn[2])?.[1]
    return !alpha || parseFloat(alpha) >= (alpha.endsWith('%') ? 100 : 1)
  }
  return SOLID_WORD.test(v.split(/\s+/)[0] ?? '')
}

function hasSolidBg(p: ParsedPage, el: El): boolean {
  return live(p, el).some(d => !d.pseudo && (d.prop === 'background' || d.prop === 'background-color') && isSolidColour(resolveVars(d.value, p.vars)))
}

// Walks up from a text element: a solid panel first means fine; a photo
// background or an overlay beside a photo first means text over a photo.
function overPhoto(p: ParsedPage, el: El): El | null {
  for (let n: El | null = el; n && n.tag !== 'body' && n.tag !== '#document'; n = n.parent) {
    if (hasSolidBg(p, n)) return null
    if (hasPhotoBg(p, n) || (isOverlay(p, n) && photoSibling(p, n))) return n
  }
  return null
}

export function textOverPhoto(p: ParsedPage): LintFailure[] {
  const body = p.elements.find(e => e.tag === 'body')
  const scope = body ? descendants(body) : p.elements
  const out = new Map<string, LintFailure>()
  for (const el of scope) {
    if (!ownText(el)) continue
    const host = overPhoto(p, el)
    if (host && !out.has(describe(host))) {
      out.set(describe(host), { rule: 'text-over-photo', message: `text "${ownText(el).slice(0, 40)}" sits over a photo without a solid panel`, selector: describe(host) })
    }
  }
  return [...out.values()]
}
