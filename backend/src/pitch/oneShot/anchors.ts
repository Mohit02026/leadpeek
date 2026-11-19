// Brand anchors for the one-shot prompt, taken from the design tokens the extraction already read from the live site
// (no second visit): ground, text, button and accent colours as evidence for the model, and the logo file when it has one.

type Any = Record<string, any>

export interface Anchors { groundHex: string; textHex: string; actionHex: string; accentHex: string | null; photoTreatment: string | null; tone: string[]; wordmark: { imageUrl: string } | null }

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
    photoTreatment: null, tone: [], wordmark: logoUrl ? { imageUrl: logoUrl } : null,
  }
}
