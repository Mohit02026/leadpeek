import { html, type Safe } from '../esc'
import { barWidth } from '../format'

// Horizontal bars drawn to scale. The longest bar takes `cap` percent of the track
// and the value label sits after the bar's end, so the label never leaves the page.

const DEFAULT_CAP = 76

export interface Bar { label: string; value: number; text: string; kind: string; you?: boolean }

export function barRows(bars: Bar[], cap = DEFAULT_CAP): Safe[] {
  const max = Math.max(0, ...bars.map(b => b.value))
  return bars.map(b => {
    const w = barWidth(b.value, max, cap)
    return html`<div class="brow"><div class="bl${b.you ? ' you' : ''}">${b.label}</div><div class="bt"><div class="bar ${b.kind}" style="width:${w}%"></div><div class="bv" style="left:calc(${w}% + 6pt)">${b.text}</div></div></div>`
  })
}

export const chart = (label: string, bars: Bar[], cap = DEFAULT_CAP, large = false): Safe =>
  html`<div class="blabel">${label}</div><div class="chart${large ? ' lg' : ''}">${barRows(bars, cap)}</div>`
