import type { Facts } from '../types'
import { shortAlt } from '../seo/alt'
import type { HeroKind } from './cssHero'
import { dialArt, markArt } from './art'
import { article, attr, bizName, callLabel, esc, h1Text, telHref, trade } from './text'

// Header and hero. The hero line is the H1 ("<trade> in <city and top areas>")
// and one plain sentence built from Facts. Nothing else is claimed.

export interface Present { services: boolean; reviews: boolean; areas: boolean }

const NAV: Array<[keyof Present | 'contact', string]> = [['services', 'Services'], ['reviews', 'Reviews'], ['areas', 'Areas'], ['contact', 'Contact']]

function navLinks(p: Present): string {
  return NAV.filter(([id]) => id === 'contact' || p[id]).map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')
}

// Phone first, then email, then the contact section.
export function primaryAction(f: Facts): { href: string; label: string; short: string } {
  if (f.phone) return { href: telHref(f.phone.value), label: callLabel(f.phone.value), short: 'Call' }
  if (f.email) return { href: `mailto:${f.email.value}`, label: 'Email us', short: 'Email' }
  return { href: '#contact', label: 'Contact details', short: 'Contact' }
}

export function header(f: Facts, p: Present): string {
  const a = primaryAction(f)
  const name = esc(bizName(f))
  return `<header class="top" id="top"><div class="bar">
<a class="brand" href="#top" aria-label="${attr(bizName(f))}, top of page">${name}</a>
<nav aria-label="Main">${navLinks(p)}</nav>
<a class="btn" href="${attr(a.href)}"><span class="long">${esc(a.label)}</span><span class="short">${a.short.toLowerCase()}</span></a>
</div></header>`
}

export function cityRegion(f: Facts): string {
  const region = f.address?.value.region?.trim()
  return [f.business.city.trim(), region].filter(Boolean).join(', ')
}

function lede(f: Facts): string {
  const t = trade(f)
  const base = `${bizName(f)} is ${article(t)} ${t} based in ${cityRegion(f)}.`
  return f.phone ? `${base} Call ${f.phone.value} to talk about the work.` : base
}

function buttons(f: Facts, p: Present): string {
  const a = primaryAction(f)
  const second = p.services ? '<a class="btn alt" href="#services">See services</a>' : a.href === '#contact' ? '' : '<a class="btn alt" href="#contact">Contact details</a>'
  return `<div class="btns"><a class="btn" href="${attr(a.href)}">${esc(a.label)}</a>${second}</div>`
}

const h1Html = (f: Facts): string => `<h1 id="h1">${esc(h1Text(f))}</h1>`
const ledeHtml = (f: Facts): string => `<p class="lede">${esc(lede(f))}</p>`

function photoTag(f: Facts): string {
  const h = f.photos.hero
  if (!h) return ''
  const pos = `${h.focal.x} ${h.focal.y === 'middle' ? 'center' : h.focal.y}`
  const alt = shortAlt(h.alt) || `Photo from ${bizName(f)}`
  return `<img src="${attr(h.url)}" alt="${attr(alt)}" width="${h.width ?? 1200}" height="${h.height ?? 800}" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" data-fallback style="object-position:${pos}">`
}

function photoHero(f: Facts, p: Present): string {
  return `<section class="hero photo" aria-labelledby="h1"><div class="wrap">
<div class="panel dark"><div>${h1Html(f)}</div><div>${ledeHtml(f)}${buttons(f, p)}</div></div>
<figure class="shot">${photoTag(f)}</figure>
</div></section>`
}

export function hero(f: Facts, p: Present, kind: HeroKind): string {
  if (kind === 'photo') return photoHero(f, p)
  const art = kind === 'art' ? dialArt() : markArt()
  return `<section class="hero ${kind}" aria-labelledby="h1"><div class="wrap">
<div>${h1Html(f)}${ledeHtml(f)}${buttons(f, p)}</div>
<div class="field">${art}</div>
</div></section>`
}

