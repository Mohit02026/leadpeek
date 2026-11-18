import type { EvalFailure } from '../types'
import { fullText } from '../qa/antiAi'
import { fail } from '../qa/context'
import type { PageModel } from '../qa/pageModel'
import type { El } from '../kit/htmlReader'

// Image and link checks: alt text, size attributes, lazy loading, secure sources, and links
// that have a name, a real target and a safe rel.

const block = (check: string, msg: string, selector?: string): EvalFailure => fail(check, 'block', msg, selector ? { selector } : {})
const ALT_MAX = 125
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const decorative = (e: El): boolean => /^(presentation|none)$/i.test(e.attrs.role ?? '') || e.attrs['aria-hidden'] === 'true'
const sel = (e: El): string => `img[src="${(e.attrs.src ?? '').slice(0, 60)}"]`

function oneImage(e: El, i: number): EvalFailure[] {
  const out: EvalFailure[] = []
  const src = e.attrs.src ?? ''
  if (!src) return [block('seo-img-src', 'an <img> has no src', 'img')]
  if (/^http:\/\//i.test(src)) out.push(block('seo-img-src', `image ${src.slice(0, 60)} loads over http (mixed content)`, sel(e)))
  if (e.attrs.alt === undefined) out.push(block('seo-img-alt', `image ${src.slice(0, 60)} has no alt attribute`, sel(e)))
  else if (e.attrs.alt.trim() === '' && !decorative(e)) out.push(block('seo-img-alt', `image ${src.slice(0, 60)} has an empty alt and is not marked decorative`, sel(e)))
  else if (e.attrs.alt.length > ALT_MAX) out.push(block('seo-img-alt', `alt text is ${e.attrs.alt.length} characters, max ${ALT_MAX}`, sel(e)))
  if (!/^\d+$/.test(e.attrs.width ?? '') || !/^\d+$/.test(e.attrs.height ?? '')) out.push(block('seo-img-size', `image ${src.slice(0, 60)} needs numeric width and height attributes`, sel(e)))
  const lazy = (e.attrs.loading ?? '').toLowerCase() === 'lazy'
  if (i === 0 && lazy) out.push(block('seo-img-lazy', 'the first image is the likely LCP element and must not be lazy', sel(e)))
  if (i >= 2 && !lazy) out.push(block('seo-img-lazy', `image ${i + 1} is below the fold and needs loading="lazy"`, sel(e)))
  return out
}

export function imageFailures(p: PageModel): EvalFailure[] {
  return p.els.filter(e => e.tag === 'img').flatMap((e, i) => oneImage(e, i))
}

function named(e: El): boolean {
  if (fullText(e).trim() || (e.attrs['aria-label'] ?? '').trim() || (e.attrs.title ?? '').trim()) return true
  const walk = (x: El): boolean => x.children.some(c => (c.tag === 'img' && (c.attrs.alt ?? '').trim() !== '') || walk(c))
  return walk(e)
}

function oneLink(e: El, href: string, ids: Set<string>): EvalFailure[] {
  const out: EvalFailure[] = []
  const at = `a[href="${href.slice(0, 60)}"]`
  if (!named(e)) out.push(block('seo-link-name', `link to ${href.slice(0, 60)} has no text, aria-label or image alt`, at))
  if (href === '#' || /^javascript:/i.test(href) || href === '') out.push(block('seo-link-target', `link href "${href}" goes nowhere`, at))
  else if (href.startsWith('#') && !ids.has(href.slice(1))) out.push(block('seo-link-target', `link ${href} points to an id that does not exist`, at))
  if (/^http:\/\//i.test(href)) out.push(block('seo-link-http', `link ${href.slice(0, 60)} is not https`, at))
  if ((e.attrs.target ?? '').toLowerCase() === '_blank' && !/noopener|noreferrer/i.test(e.attrs.rel ?? '')) out.push(block('seo-link-rel', `target=_blank link ${href.slice(0, 60)} needs rel="noopener"`, at))
  if (/^tel:/i.test(href) && !/^tel:\+?[\d\s().-]{7,20}$/i.test(href)) out.push(block('seo-link-tel', `tel link "${href}" is malformed`, at))
  if (/^mailto:/i.test(href) && !EMAIL.test(href.replace(/^mailto:/i, '').split('?')[0])) out.push(block('seo-link-mail', `mailto link "${href}" is malformed`, at))
  return out
}

export function linkFailures(p: PageModel): EvalFailure[] {
  const ids = new Set(p.els.map(e => e.attrs.id).filter((x): x is string => !!x))
  return p.links.flatMap(l => oneLink(l.el, l.href, ids))
}
