// Brand anchors for the one-shot prompt, taken from the design tokens the extraction already read from the live site
// (no second visit): ground, text, button and accent colours as evidence for the model, and the logo file when it has one.

type Any = Record<string, any>

// serifHeadings: whether the client's own heading type is a serif (null when unknown); used to pick a layout direction that suits it.
export interface Anchors { groundHex: string; textHex: string; actionHex: string; accentHex: string | null; photoTreatment: string | null; tone: string[]; wordmark: { imageUrl: string } | null; serifHeadings: boolean | null }

const SERIF = /garamond|georgia|playfair|cormorant|times|baskerville|merriweather|\blora\b|didot|bodoni|caslon|fraunces|crimson|spectral|\bserif\b/i
const isSerif = (family: string): boolean => !/sans/i.test(family) && SERIF.test(family)

// The family of the client's largest heading style, which carries the page's voice.
function headingSerif(tokens: Any | null): boolean | null {
  const styles: Any[] = tokens?.typography?.styles ?? []
  const heads = styles.filter(s => /h[1-3]|head|title|hero|display/i.test(String(s.context ?? ''))).sort((a, b) => parseFloat(String(b.size)) - parseFloat(String(a.size)))
  const family = String((heads[0] ?? [...styles].sort((a, b) => (b.count ?? 0) - (a.count ?? 0))[0])?.family ?? '')
  return family ? isSerif(family) : null
}

const h2 = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')

export function toHex(css: unknown): string | null {
  const s = String(css ?? '').trim().toLowerCase()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})\b/.exec(s)
  if (hex) return hex[1].length === 3 ? '#' + [...hex[1]].map(c => c + c).join('') : '#' + hex[1]
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s)
  return rgb ? `#${h2(+rgb[1])}${h2(+rgb[2])}${h2(+rgb[3])}` : null
}

const chroma = (hex: string): number => { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; return Math.max(r, g, b) - Math.min(r, g, b) }

export function anchorsFromTokens(tokens: Any | null): Anchors {
  const sem = tokens?.colors?.semantic ?? {}
  const palette: string[] = (tokens?.colors?.palette ?? []).map((c: Any) => toHex(c.normalized)).filter(Boolean)
  const button = toHex(tokens?.components?.buttons?.[0]?.states?.default?.backgroundColor)
  const strongest = [...palette].sort((a, b) => chroma(b) - chroma(a))[0] ?? null
  const accent = toHex(sem.primary) ?? strongest
  const logoUrl: string | null = tokens?.logo?.url ?? null
  return {
    groundHex: toHex(sem.background) ?? '#ffffff', textHex: toHex(sem.text) ?? '#111111', actionHex: button ?? accent ?? '#111111', accentHex: accent,
    photoTreatment: null, tone: [], wordmark: logoUrl ? { imageUrl: logoUrl } : null, serifHeadings: headingSerif(tokens),
  }
}
