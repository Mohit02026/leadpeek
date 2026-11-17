import { loadInteractions } from '../kit/interactions'
import type { Interaction } from '../kit/interactions'

// Interactions come from the library (C2b), never from the model: code inlines
// each one's CSS and JS once; the builder only fills the markup slots.

export interface Snippet { id: string; markup: string; css: string; js: string; notes: string; spectacle: boolean }

// Interactions that sit at the end of <body>, not inside their section.
export const PAGE_LEVEL = new Set(['sticky-call-bar'])

let cache: Interaction[] | null = null
const library = (): Interaction[] => (cache ??= loadInteractions())

const blocks = (html: string, tag: string): string[] =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))].map(m => m[1].trim())

// The root of most snippets is a <section>; inside the page it becomes a <div>
// in the builder's own <section>, so the page has one section per map row.
function rootToDiv(markup: string): string {
  if (!/^<section\b/i.test(markup)) return markup
  const end = markup.toLowerCase().lastIndexOf('</section>')
  return `<div${markup.slice('<section'.length, end)}</div>${markup.slice(end + '</section>'.length)}`
}

const LARGEST_SIZE = /var\(--size-(\d)/g

// Kit fit: font sizes only as plain size tokens (a clamp() around tokens is a
// new size for kitLint), paddings without literal fallbacks.
export function fitCss(css: string): string {
  const sizes = css.replace(/font-size:\s*((?:clamp|min|max|calc)\([^;{}]*\))\s*;/g, (whole, value: string) => {
    const n = Math.max(...[...value.matchAll(LARGEST_SIZE)].map(m => Number(m[1])))
    return Number.isFinite(n) ? `font-size: var(--size-${n});` : whole
  })
  // Hex fallbacks would count as extra colours; the page always defines the tokens.
  return sizes.replace(/var\(--pad-(\d),\s*[\d.]+px\)/g, 'var(--pad-$1)').replace(/var\((--[\w-]+),\s*#[0-9a-f]{3,8}\)/gi, 'var($1)')
}

export function snippet(id: string): Snippet {
  const it = library().find(i => i.id === id)
  if (!it) throw new Error(`unknown interaction "${id}"`)
  const markup = rootToDiv(it.snippet.replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/\n\s*\n/g, '\n').trim())
  return { id, markup, css: fitCss(blocks(it.snippet, 'style').join('\n')), js: blocks(it.snippet, 'script').join('\n'), notes: it.notes.trim(), spectacle: it.spectacle }
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

// The sticky call bar is filled by code: the verified phone and the contact anchor.
export function callBar(phone: { display: string; href: string }, contactId: string | null, contactLabel: string): string {
  const s = snippet('sticky-call-bar')
  return s.markup
    .replace(/data-hide-on="[^"]*"/, `data-hide-on="${contactId ? `#${contactId}` : ''}"`)
    .replace(/<a class="ix-callbar__call"[^>]*>[\s\S]*?<\/a>/, `<a class="ix-callbar__call" href="${phone.href}">Call ${esc(phone.display)}</a>`)
    .replace(/<a class="ix-callbar__book"[^>]*>[\s\S]*?<\/a>/, contactId ? `<a class="ix-callbar__book" href="#${contactId}">${esc(contactLabel)}</a>` : '')
}

// Size tokens above the system's last step do not exist; point them at the last step.
export function clampSizes(css: string, steps: number): string {
  return css.replace(/var\(--size-(\d)/g, (m, n: string) => (Number(n) > steps ? `var(--size-${steps}` : m))
}

export const isSpectacle = (id: string): boolean => library().some(i => i.id === id && i.spectacle)
export const knownInteraction = (id: string): boolean => library().some(i => i.id === id)
