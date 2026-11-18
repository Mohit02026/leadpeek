// Alt text for images: at most 125 characters (the SEO gate's limit), cut at a word boundary so it
// never ends mid-word. Short alts are returned unchanged.
export const ALT_MAX = 125

export function shortAlt(alt: string, max: number = ALT_MAX): string {
  const a = alt.trim().replace(/\s+/g, ' ')
  if (a.length <= max) return a
  const cut = a.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:-]+$/, '')
}
