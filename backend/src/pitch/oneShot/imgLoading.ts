// Image loading attributes are a mechanical rule, so code sets them and the model is not asked to: the first image is the likely
// LCP element and must not be lazy; every image from the third on is below the fold and must be lazy; the second is left as written.

const LOADING = /\sloading\s*=\s*["']?(lazy|eager)["']?/i

export function normaliseImageLoading(html: string): string {
  let n = 0
  return html.replace(/<img\b[^>]*>/gi, tag => {
    const i = n++
    const has = LOADING.exec(tag)
    if (i === 0) return has && has[1].toLowerCase() === 'lazy' ? tag.replace(LOADING, ' loading="eager"') : tag
    if (i >= 2) return has ? (has[1].toLowerCase() === 'lazy' ? tag : tag.replace(LOADING, ' loading="lazy"')) : tag.replace(/<img\b/i, '<img loading="lazy"')
    return tag
  })
}
