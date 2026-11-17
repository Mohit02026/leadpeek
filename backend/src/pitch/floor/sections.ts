import type { Facts } from '../types'
import { cityRegion, primaryAction } from './hero'
import { addressView, article, attr, bannedPhrase, bizName, esc, hostOf, networkName, plainTagline, ratingLine, reviewCountLine, telHref, trade, words } from './text'

// Sections that carry the contact facts: at a glance, about, contact, footer.
// Each is built only from Facts; a row appears only when its value exists.

const row = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`

function glanceRows(f: Facts): string[] {
  const rows: string[] = []
  if (f.phone) rows.push(row('Phone', `<a href="${telHref(f.phone.value)}">${esc(f.phone.value)}</a>`))
  rows.push(row('Based in', esc(cityRegion(f))))
  const rating = ratingLine(f)
  const count = reviewCountLine(f)
  if (rating) rows.push(row('Rating', `${esc(rating)}${count ? `<span class="sub">${esc(count)}</span>` : ''}`))
  else if (count) rows.push(row('Reviews', esc(count)))
  const listed = f.services.filter(sv => !bannedPhrase(`${sv.value.name} ${sv.value.description ?? ''}`)).length
  if (listed) rows.push(row('Services', `${listed} listed<span class="sub">as the business lists them</span>`))
  return rows.slice(0, 4)
}

export function glance(f: Facts): string {
  return `<section class="glance" aria-label="At a glance"><div class="wrap"><dl class="facts">${glanceRows(f).join('')}</dl></div></section>`
}

// The reach-out line used in section intros.
export function reachLine(f: Facts): string {
  if (f.phone) return `Call ${f.phone.value} and describe the job.`
  if (f.email) return `Write to ${f.email.value} and describe the job.`
  return `Visit ${hostOf(f.business.url)} for more detail.`
}

function aboutText(f: Facts): string {
  const t = trade(f)
  const base = `${bizName(f)} is ${article(t)} ${t} based in ${cityRegion(f)}.`
  const tag = plainTagline(f)
  return tag && words(`${base} ${tag}`) <= 40 ? `${base} ${tag}` : base
}

export function about(f: Facts): string {
  const host = esc(hostOf(f.business.url))
  const license = f.license ? `<p class="fine">${esc(f.license.value)}.</p>` : ''
  return `<section class="about" id="about" aria-labelledby="about-h"><div class="wrap split">
<div class="head"><h2 id="about-h">About ${esc(bizName(f))}</h2></div>
<div><p class="text">${esc(aboutText(f))}</p>
<p class="fine">The details on this page come from the business's own website, ${host}, and its public listings.</p>${license}</div>
</div></section>`
}

function detailRows(f: Facts): string[] {
  const a = addressView(f)
  const out: string[] = []
  if (f.phone) out.push(row('Phone', `<a href="${telHref(f.phone.value)}">${esc(f.phone.value)}</a>`))
  if (f.email) out.push(row('Email', `<a href="mailto:${attr(f.email.value)}">${esc(f.email.value)}</a>`))
  out.push(row(a.street ? 'Address' : 'Location', `<address>${esc(a.full)}</address>`))
  if (f.hours.length) out.push(row('Hours', `<ul>${f.hours.map(h => `<li>${esc(h.value)}</li>`).join('')}</ul>`))
  if (f.license) out.push(row('License', esc(f.license.value)))
  out.push(row('Current site', `<a href="${attr(f.business.url)}">${esc(hostOf(f.business.url))}</a>`))
  return out
}

function bigContact(f: Facts): string {
  const a = primaryAction(f)
  const text = f.phone?.value ?? f.email?.value ?? hostOf(f.business.url)
  const href = a.href === '#contact' ? f.business.url : a.href
  return `<a class="tel" href="${attr(href)}">${esc(text)}</a>`
}

function contactButtons(f: Facts): string {
  const a = primaryAction(f)
  const first = a.href === '#contact' ? '' : `<a class="btn" href="${attr(a.href)}">${esc(a.label)}</a>`
  const mail = f.phone && f.email ? `<a class="btn alt" href="mailto:${attr(f.email.value)}">Email us</a>` : ''
  return first || mail ? `<div class="btns">${first}${mail}</div>` : ''
}

export function contact(f: Facts): string {
  return `<section class="contact dark" id="contact" aria-labelledby="contact-h"><div class="wrap">
<div><h2 id="contact-h">Get in touch</h2>${bigContact(f)}${contactButtons(f)}</div>
<dl class="details">${detailRows(f).join('')}</dl>
</div></section>`
}

function socialLinks(f: Facts): string {
  const all = f.socials.map(s => ({ url: s.value, name: networkName(s.value) })).filter((s): s is { url: string; name: string } => s.name !== null)
  const links = all.filter((s, i) => all.findIndex(o => o.name === s.name) === i)
  return links.length ? `<p class="links">${links.map(s => `<a href="${attr(s.url)}">${s.name}</a>`).join('')}</p>` : ''
}

export function footer(f: Facts): string {
  const host = hostOf(f.business.url)
  return `<footer><div class="wrap">
<p>Redesign concept by Exchange Four for ${esc(bizName(f))}. Not the live site.</p>
<p>Content comes from <a class="link" href="${attr(f.business.url)}">${esc(host)}</a>.</p>${socialLinks(f)}
</div></footer>`
}
