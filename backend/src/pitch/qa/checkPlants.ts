import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { z } from 'zod'
import { DesignBrief, Facts, LedgerRowSchema } from '../types'
import type { LedgerRow } from './context'
import { REFERENCE_BUILD, crawlUrls } from './checkFixtures'

// Check-only (never used in production): defects planted in memory into the C0 page and
// small host pages, plus loaders for the three C7 trial pages. Used by scripts/checkQaMore.ts.

const ROOT = join(REFERENCE_BUILD, '..')

function swap(html: string, from: string, to: string): string {
  if (!html.includes(from)) throw new Error(`plant anchor not found: ${from.slice(0, 50)}`)
  return html.replace(from, () => to)
}

// A flat grey image of the given size, as a data URI: no network, same aspect as the real photo.
export const grey = (w: number, h: number): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#8a8a8a"/></svg>`)}`

const GIANT = '<div style="font:700 200px/0.8 Georgia,serif;padding-top:16px">Hag</div>'
const CAPTION = '<a href="#main" style="display:inline-block;position:relative;margin-top:-40px;min-height:44px">Plant caption link</a>'

// (1) a caption link crossing the descender of a giant word.
export const plantOverlap = (c0: string): string => swap(c0, '<main id="main">', `<main id="main">\n<div data-plant="overlap">${GIANT}${CAPTION}</div>`)

// (2) the hero art starts below the first screen: 820px of space inside its panel.
export const plantArtBelowFold = (c0: string): string => swap(c0, '<svg viewBox="0 0 360 440"', '<div style="height:820px" aria-hidden="true"></div><svg viewBox="0 0 360 440"')

// (3) a hero photo of the given width, as the first thing in the hero section.
export const plantHeroPhoto = (c0: string, width: number): string =>
  swap(c0, '<section class="hero shell" aria-labelledby="h1">', `<section class="hero shell" aria-labelledby="h1"><img src="${grey(1200, 800)}" alt="" width="${width}" height="${Math.round(width * 2 / 3)}" style="display:block;width:${width}px;height:${Math.round(width * 2 / 3)}px">`)

// (4) 600px of nothing after the footer.
export const plantTail = (c0: string): string => swap(c0, '</body>', '<div style="height:600px" aria-hidden="true"></div></body>')

// (5) "in Albuquerque" repeated at the end of six service rows.
export function plantFillerRows(c0: string): string {
  const rows = ['Panel upgrades', 'Lighting repair', 'Flag poles', 'Dedicated circuits', 'Inspections', 'Rewiring']
    .map((n, i) => `<li><a href="https://www.conwayelectric.com/s${i}">${n}</a> <span>in Albuquerque</span></li>`).join('')
  return swap(c0, '<main id="main">', `<main id="main">\n<ul data-plant="filler">${rows}</ul>`)
}

export const FILLER_TWICE = '<p>Call the office during office hours, or send the office an email.</p>'
// (6) a black band with a few words right under the header.
export const plantStrip = (c0: string): string => swap(c0, '</header>', '</header><div style="background:#000;color:#fff;padding:16px 24px;font-size:16px">Talk to Conway Electric</div>')

// Mini host pages for the checks that need no real page.
const page = (body: string): string => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title><style>body{margin:0;font:18px/1.5 Georgia,serif}</style></head><body>${body}</body></html>`
export const MINI_HIERARCHY = page('<section><h2 style="font-size:14px;margin:24px">Contact</h2><p style="margin:24px">Call the office or send us a note and we will get back to you today.</p><a href="tel:+15055550100" style="display:block;margin:24px;font-size:120px">505-555-0100</a></section>')
export const MINI_SPARSE = page('<h1 style="font-size:20px;margin:24px">Hello</h1><div style="height:2400px"></div><p>later</p>')

// ---- the three C7 trial pages ----

export interface TrialCase { host: string; html: string; facts: Facts; ledger: LedgerRow[]; brief: DesignBrief; knownUrls: string[] }

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))

// Client photos are hotlinked; the check swaps each for a grey image of the same size so it runs offline.
function offline(html: string, host: string): string {
  const file = join(ROOT, 'golden', host, 'image-sizes.json')
  const sizes = existsSync(file) ? z.record(z.object({ width: z.number(), height: z.number() }).passthrough()).parse(readJson(file)) : {}
  return html.replace(/(<img\b[^>]*?\bsrc=")(https?:\/\/[^"]+)(")/g, (_m, a: string, url: string, c: string) => {
    const s = sizes[url] ?? { width: 1500, height: 1000 }
    return `${a}${grey(s.width, s.height)}${c}`
  }).replace(/\bsrcset="[^"]*"/g, '')
}

// offlineImages=false keeps the client's hotlinked photos (a one-off vision review wants the real picture).
export function trialCase(host: string, offlineImages = true): TrialCase | null {
  const page = join(ROOT, 'trial', `${host}.html`), brief = join(ROOT, 'trial', 'state', `${host}.brief.json`)
  if (!existsSync(page) || !existsSync(brief)) return null
  return {
    host, html: offlineImages ? offline(readFileSync(page, 'utf8'), host) : readFileSync(page, 'utf8'),
    facts: Facts.parse(readJson(join(ROOT, 'golden', host, 'facts.json'))),
    ledger: z.array(LedgerRowSchema).parse(readJson(join(ROOT, 'golden', host, 'ledger.json'))),
    brief: DesignBrief.parse(readJson(brief)), knownUrls: crawlUrls(host),
  }
}
