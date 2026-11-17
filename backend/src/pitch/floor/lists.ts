import type { Facts } from '../types'
import { reachLine } from './sections'
import { attr, bannedPhrase, bizName, esc, trade } from './text'

// List sections: services, reviews, areas, plus two short plain-advice
// sections. The advice lines say nothing about the business; they are the
// same for any trade and exist so a client with little data still gets a
// page with enough to read.

const MAX_SERVICES = 24
const MAX_REVIEWS = 12
const MAX_AREAS = 24

// Client wording the QA gate would block as a marketing phrase is left off the page.
export const shownServices = (f: Facts): Facts['services'] =>
  f.services.filter(s => !bannedPhrase(`${s.value.name} ${s.value.description ?? ''}`)).slice(0, MAX_SERVICES)
export const shownReviews = (f: Facts): Facts['reviews'] => f.reviews.filter(r => !bannedPhrase(r.value.text)).slice(0, MAX_REVIEWS)

function serviceItem(s: Facts['services'][number]): string {
  const v = s.value
  const name = v.url ? `<a class="link name" href="${attr(v.url)}">${esc(v.name)}</a>` : `<span class="name">${esc(v.name)}</span>`
  return `<li>${name}${v.description ? `<span class="desc">${esc(v.description)}</span>` : ''}</li>`
}

export function services(f: Facts): string {
  const intro = `Services ${bizName(f)} lists for ${f.business.city.trim()}. Not sure which one fits? ${reachLine(f)}`
  return `<section id="services" aria-labelledby="services-h"><div class="wrap split">
<div class="head"><h2 id="services-h">Services</h2><p>${esc(intro)}</p></div>
<ul class="rows">${shownServices(f).map(serviceItem).join('')}</ul>
</div></section>`
}

function reviewSource(f: Facts): string {
  const shown = shownReviews(f)
  const google = shown.filter(r => r.source === 'google').length
  if (google === shown.length) return "Reviews from the business's Google profile, with the reviewer's name."
  if (google === 0) return "Reviews as they appear on the business's website, with the reviewer's name."
  return "Reviews from the business's website and Google profile, with the reviewer's name."
}

const quote = (r: Facts['reviews'][number]): string =>
  `<figure><blockquote><p>“${esc(r.value.text)}”</p></blockquote><figcaption>${esc(r.value.author)}</figcaption></figure>`

export function reviews(f: Facts): string {
  return `<section id="reviews" aria-labelledby="reviews-h"><div class="wrap">
<h2 class="sec-title" id="reviews-h">What customers wrote</h2>
<p class="sec-intro">${esc(reviewSource(f))}</p>
<div class="quotes">${shownReviews(f).map(quote).join('')}</div>
</div></section>`
}

export function areas(f: Facts): string {
  return `<section id="areas" aria-labelledby="areas-h"><div class="wrap">
<h2 class="sec-title" id="areas-h">Areas served</h2>
<p class="sec-intro">${esc(`Where ${bizName(f)} works, as the business lists it.`)}</p>
<ul class="places">${f.areas.slice(0, MAX_AREAS).map(a => `<li>${esc(a.value)}</li>`).join('')}</ul>
</div></section>`
}

const li = (items: string[]): string => `<ul class="list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`

export function prepare(f: Facts): string {
  const way = f.phone ? 'call or write' : f.email ? 'write' : 'get in touch'
  const intro = `A few details make a first conversation shorter and the answer more useful. Have these ready when you ${way}.`
  const items = [
    'What you need done, in a sentence or two, and when you first noticed the problem.',
    'The address where the work is needed, and who can give access to it.',
    'Photos or short videos of the area, if you can take them.',
    'Anything that affects access, such as pets, parking or a locked gate.',
    'Details of any earlier work on the same problem, and who did it.',
    'Times that suit you, and the easiest way to reach you.',
  ]
  return `<section id="prepare" aria-labelledby="prepare-h"><div class="wrap split">
<div class="head"><h2 id="prepare-h">Before you ${f.phone ? 'call' : 'get in touch'}</h2><p>${esc(intro)}</p></div>
${li(items.map(esc))}
</div></section>`
}

export function afterWork(f: Facts): string {
  const intro = 'When the work is finished, a few minutes of checking saves a second visit.'
  const items = [
    'Walk through the result with the person who did the work.',
    'Ask for what was agreed, what was done and what was left for later, in writing.',
    'Keep the paperwork where you can find it again, with the date of the visit.',
    `If something looks wrong, ${f.phone || f.email ? 'get in touch' : 'say so'} soon, while the details are fresh.`,
  ]
  return `<section id="after" aria-labelledby="after-h"><div class="wrap split">
<div class="head"><h2 id="after-h">After the visit</h2><p>${esc(intro)}</p></div>
${li(items.map(esc))}
</div></section>`
}

export function questions(f: Facts): string {
  const intro = `These apply to any ${trade(f)}. Ask them of ${bizName(f)} too, and keep the answers in writing.`
  const items = [
    'What exactly does the work include, and what does it leave out?',
    'How long is it expected to take, and what could change that?',
    'Who will be on site, and how can you reach them during the job?',
    'What happens if the plan changes once the work has started?',
    'Will the price be agreed before the work starts, or only afterwards?',
    'Is there anything you should move or prepare before the crew arrives?',
    'What should you check yourself once the work is done?',
    'How and when is payment expected?',
  ]
  return `<section id="questions" aria-labelledby="questions-h"><div class="wrap split">
<div class="head"><h2 id="questions-h">Questions worth asking any ${esc(trade(f))}</h2><p>${esc(intro)}</p></div>
${li(items.map(esc))}
</div></section>`
}

