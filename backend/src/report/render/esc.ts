// The only way text reaches the page. Every string from ReportData (company and
// rival names come from third-party sites) passes through esc(), and the html
// tag applies it to every interpolation, so a page function cannot interpolate
// a raw string by accident. raw() is for markup this renderer built itself.

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export class Safe {
  constructor(readonly value: string) {}
  toString(): string { return this.value }
}

export const raw = (markup: string): Safe => new Safe(markup)

export type Part = string | number | boolean | null | undefined | Safe | Part[]

function part(v: Part): string {
  if (v === null || v === undefined || typeof v === 'boolean') return ''
  if (v instanceof Safe) return v.value
  if (Array.isArray(v)) return v.map(part).join('')
  return esc(v)
}

export function html(strings: TemplateStringsArray, ...vals: Part[]): Safe {
  let out = ''
  strings.forEach((s, i) => { out += s + (i < vals.length ? part(vals[i]) : '') })
  return new Safe(out)
}

export const join = (items: Part[]): Safe => new Safe(items.map(part).join(''))
