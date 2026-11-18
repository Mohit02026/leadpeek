import type { EvalFailure, Facts } from '../types'
import { fail } from '../qa/context'
import type { PageModel } from '../qa/pageModel'
import { canonicalUrl, shareImage } from './head'
import type { SeoMode } from './head'
import { content, headTags, linkRel, metaBy } from './tags'
import type { Tag } from './tags'

// Head checks: language, viewport, one of each tag, title and description wording, the
// robots/canonical pair that defines the variant, Open Graph, Twitter card and favicon.

const block = (check: string, msg: string, selector?: string): EvalFailure => fail(check, 'block', msg, selector ? { selector } : {})

export function tradeWords(f: Facts): string[] {
  return f.business.trade.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 3)
}

export const hasKeyword = (text: string, f: Facts): boolean => {
  const t = text.toLowerCase()
  return t.includes(f.business.city.toLowerCase()) || t.includes(f.business.name.value.toLowerCase()) || tradeWords(f).some(w => t.includes(w))
}

function basics(html: string, tags: Tag[]): EvalFailure[] {
  const out: EvalFailure[] = []
  if (!/<html\b[^>]*\blang=["'][a-z]{2}(?:-[A-Za-z]{2})?["']/i.test(html)) out.push(block('seo-lang', 'the <html> tag has no valid lang attribute', 'html'))
  if (!tags.some(t => t.tag === 'meta' && /utf-8/i.test(t.attrs.charset ?? ''))) out.push(block('seo-charset', 'no <meta charset="utf-8">', 'meta[charset]'))
  const vp = content(metaBy(tags, 'name', 'viewport')[0])
  if (!/width=device-width/i.test(vp) || /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(vp)) out.push(block('seo-viewport', `viewport "${vp}" must be width=device-width and allow zoom`, 'meta[name=viewport]'))
  const dupes: Array<[string, number]> = [['title', (html.match(/<title[\s>]/gi) ?? []).length], ['meta description', metaBy(tags, 'name', 'description').length],
    ['meta robots', metaBy(tags, 'name', 'robots').length], ['canonical', linkRel(tags, 'canonical').length]]
  for (const [name, n] of dupes) if (n > 1) out.push(block('seo-duplicate-tag', `${n} ${name} tags, needs at most one`))
  if (linkRel(tags, 'icon').length === 0) out.push(block('seo-favicon', 'no favicon link', 'link[rel=icon]'))
  return out
}

function wording(p: PageModel, f: Facts): EvalFailure[] {
  const out: EvalFailure[] = []
  if (p.title.length < 20) out.push(block('seo-title-short', `<title> is ${p.title.length} characters, min 20`, 'title'))
  if (p.title && !hasKeyword(p.title, f)) out.push(block('seo-title-keyword', '<title> has neither the business name, the trade nor the city', 'title'))
  if (p.meta.length < 70) out.push(block('seo-meta-short', `meta description is ${p.meta.length} characters, min 70`, 'meta[name=description]'))
  if (p.meta && !hasKeyword(p.meta, f)) out.push(block('seo-meta-keyword', 'meta description has neither the business name, the trade nor the city', 'meta[name=description]'))
  if (p.meta && p.meta === p.title) out.push(block('seo-meta-same', 'meta description repeats the title', 'meta[name=description]'))
  return out
}

function variant(tags: Tag[], f: Facts, mode: SeoMode): EvalFailure[] {
  const robots = content(metaBy(tags, 'name', 'robots')[0]).toLowerCase()
  const canon = linkRel(tags, 'canonical')[0]?.attrs.href ?? ''
  if (mode === 'preview') {
    return [...(/noindex/.test(robots) ? [] : [block('seo-robots', 'a preview page must be noindex', 'meta[name=robots]')]),
      ...(canon ? [block('seo-canonical', 'a noindex preview must not carry a canonical (mixed signals)', 'link[rel=canonical]')] : [])]
  }
  const out: EvalFailure[] = []
  if (/noindex|nofollow/.test(robots)) out.push(block('seo-robots', `a launch page must be indexable, robots is "${robots}"`, 'meta[name=robots]'))
  if (!canon) out.push(block('seo-canonical', 'a launch page needs a canonical link', 'link[rel=canonical]'))
  else if (canon !== canonicalUrl(f)) out.push(block('seo-canonical', `canonical ${canon} must equal the client URL ${canonicalUrl(f)}`, 'link[rel=canonical]'))
  return out
}

function social(tags: Tag[], p: PageModel, f: Facts, mode: SeoMode): EvalFailure[] {
  const out: EvalFailure[] = []
  const og = (k: string): string => content(metaBy(tags, 'property', k)[0])
  const need = ['og:type', 'og:title', 'og:description', 'og:site_name', ...(mode === 'launch' ? ['og:url'] : [])]
  for (const k of need) if (!og(k)) out.push(block('seo-og', `missing ${k}`, `meta[property="${k}"]`))
  if (og('og:title') && og('og:title') !== p.title) out.push(block('seo-og', 'og:title differs from <title>', 'meta[property="og:title"]'))
  if (og('og:description') && og('og:description') !== p.meta) out.push(block('seo-og', 'og:description differs from the meta description', 'meta[property="og:description"]'))
  const img = shareImage(f)
  if (img && !og('og:image')) out.push(block('seo-og-image', 'the client has a hero photo but the page has no og:image', 'meta[property="og:image"]'))
  const tw = (k: string): string => content(metaBy(tags, 'name', k)[0])
  for (const k of ['twitter:card', 'twitter:title', 'twitter:description']) if (!tw(k)) out.push(block('seo-twitter', `missing ${k}`, `meta[name="${k}"]`))
  return out
}

export function headFailures(html: string, p: PageModel, f: Facts, mode: SeoMode): EvalFailure[] {
  const tags = headTags(html)
  return [...basics(html, tags), ...wording(p, f), ...variant(tags, f, mode), ...social(tags, p, f, mode)]
}
