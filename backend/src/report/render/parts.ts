import { html, type Safe } from './esc'
import { endSentence } from './format'
import type { Ctx } from './ctx'

// Pieces every page uses: shell, headline, notice for unavailable sections, pills.

export type Theme = 'navy' | 'pale'

export const eyebrow = (text: string): Safe => html`<div class="eyebrow">${text}</div>`

// The headline wraps balanced (text-wrap: balance), which breaks the Spec's headlines where it does.
export function headline(text: string): Safe {
  // A headline that would wrap to three lines pushes the page past its footer: set it one step smaller.
  return html`<h1 class="${text.length > 44 ? 'h1 h1-long' : 'h1'}">${text}</h1>`
}

export const lead = (text: string): Safe => html`<p class="lead">${text}</p>`

export function notice(title: string, reason: string): Safe {
  return html`<div class="notice"><span class="label">${title}</span><p>${endSentence(reason)}</p></div>`
}

export const unavailableNotice = (what: string, reason: string): Safe =>
  notice(`${what}: not available in this report`, `We could not read this: ${reason}`)

export function footer(c: Ctx, n: number, source: string): Safe {
  return html`<footer class="foot"><div class="src">${source}</div><div class="pn">${c.d.staticContent.brand.name} · ${n}</div></footer>`
}

export function pageShell(c: Ctx, n: number, theme: Theme, body: Safe, source: string): Safe {
  return html`<section class="page ${theme}" data-page="${n}"><div class="content">${body}</div>${footer(c, c.pos(n), source)}</section>`
}

export type Tone = 'good' | 'mid' | 'bad'

export const pill = (text: string, tone: Tone, long = false): Safe =>
  html`<span class="pill ${tone}${long ? ' long' : ''}">${text}</span>`

// Map pack or Maps position: 1 to 3 is good, otherwise gold.
export const rankPill = (p: number): Safe => pill(`#${p}`, p <= 3 ? 'good' : 'mid')

export function twoCol(a: Safe, b: Safe): Safe {
  return html`<div class="cols2">${a}${b}</div>`
}

export function textBox(title: string, text: string, big = false, tight = false): Safe {
  return html`<div class="box${big ? ' big' : ''}${tight ? ' tight' : ''}"><div class="t3">${title}</div><p class="body">${text}</p></div>`
}

