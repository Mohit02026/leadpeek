import type { Facts } from '../types'
import { sectorOfTrade } from '../autoRefs/trades'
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

// The three guidance sections depend on how the client sells: work done at the customer's place (home trades),
// an appointment at the provider (spa, clinic, fitness, professional, creative) or a visit (hospitality).
// Plumber wording on a spa page reads as a mistake, so each kind has its own lines. None states a fact
// about the business.
type Kind = 'work' | 'appointment' | 'visit'
const kindOf = (f: Facts): Kind => { const s = sectorOfTrade(f.business.trade); return s === 'home-trades' ? 'work' : s === 'hospitality' ? 'visit' : 'appointment' }

const PREPARE: Record<Kind, string[]> = {
  work: [
    'What you need done, in a sentence or two, and when you first noticed the problem.',
    'The address where the work is needed, and who can give access to it.',
    'Photos or short videos of the area, if you can take them.',
    'Anything that affects access, such as pets, parking or a locked gate.',
    'Details of any earlier work on the same problem, and who did it.',
    'Times that suit you, and the easiest way to reach you.',
  ],
  appointment: [
    'Which service you are interested in, and anything you want to ask about it first.',
    'The day and time that suit you, and whether you are flexible.',
    'Anything the provider should know in advance, such as allergies, sensitivities or health conditions.',
    'How many people the booking is for.',
    'Whether this is your first visit or you are returning.',
    'The easiest way to reach you.',
  ],
  visit: [
    'The date and time you would like, and how many people are coming.',
    'Any dietary needs or allergies in your group.',
    'Whether it is a special occasion.',
    'Whether you need step-free access or parking.',
    'Anything you want to ask before you book.',
    'The easiest way to reach you.',
  ],
}

const AFTER: Record<Kind, { intro: string; items: string[] }> = {
  work: { intro: 'When the work is finished, a few minutes of checking saves a second visit.', items: [
    'Walk through the result with the person who did the work.',
    'Ask for what was agreed, what was done and what was left for later, in writing.',
    'Keep the paperwork where you can find it again, with the date of the visit.',
  ] },
  appointment: { intro: 'After an appointment, a few minutes of follow-up helps you get more from it.', items: [
    'Ask about aftercare for the service you had, and how long to follow it.',
    'Note what you liked, so the next visit can repeat it or change it.',
    'Keep your receipt and any notes you were given, with the date of the visit.',
  ] },
  visit: { intro: 'After your visit, a few minutes of follow-up keeps the good parts easy to repeat.', items: [
    'Note what you enjoyed, so the next booking is easy to plan.',
    'Keep your receipt, with the date of the visit.',
    'If your group has changed, say so when you book again.',
  ] },
}

const QUESTIONS: Record<Kind, string[]> = {
  work: [
    'What exactly does the work include, and what does it leave out?',
    'How long is it expected to take, and what could change that?',
    'Who will be on site, and how can you reach them during the job?',
    'What happens if the plan changes once the work has started?',
    'Will the price be agreed before the work starts, or only afterwards?',
    'Is there anything you should move or prepare before the crew arrives?',
    'What should you check yourself once the work is done?',
    'How and when is payment expected?',
  ],
  appointment: [
    'What does the service include, and what costs extra?',
    'How long does it take from start to finish?',
    'Is there anything to do or to avoid before the appointment?',
    'What happens if you need to change or cancel the booking?',
    'How far ahead should you book?',
    'Will the price be confirmed before the service begins?',
    'What should you do afterwards, and for how long?',
    'How and when is payment expected?',
  ],
  visit: [
    'Is a booking needed, and how far ahead should you make it?',
    'What are the opening hours on the day you plan to come?',
    'Are there options for dietary needs?',
    'What happens if the booking changes or is cancelled?',
    'Is there parking or step-free access?',
    'Can the venue host a group, and is a deposit asked for?',
    'How and when is payment expected?',
  ],
}

export function prepare(f: Facts): string {
  const way = f.phone ? 'call or write' : f.email ? 'write' : 'get in touch'
  const intro = `A few details make a first conversation shorter and the answer more useful. Have these ready when you ${way}.`
  return `<section id="prepare" aria-labelledby="prepare-h"><div class="wrap split">
<div class="head"><h2 id="prepare-h">Before you ${f.phone ? 'call' : 'get in touch'}</h2><p>${esc(intro)}</p></div>
${li(PREPARE[kindOf(f)].map(esc))}
</div></section>`
}

export function afterWork(f: Facts): string {
  const a = AFTER[kindOf(f)]
  const items = [...a.items, `If something looks wrong, ${f.phone || f.email ? 'get in touch' : 'say so'} soon, while the details are fresh.`]
  return `<section id="after" aria-labelledby="after-h"><div class="wrap split">
<div class="head"><h2 id="after-h">After the visit</h2><p>${esc(a.intro)}</p></div>
${li(items.map(esc))}
</div></section>`
}

export function questions(f: Facts): string {
  const intro = `These apply to any ${trade(f)}. Ask them of ${bizName(f)} too, and keep the answers in writing.`
  return `<section id="questions" aria-labelledby="questions-h"><div class="wrap split">
<div class="head"><h2 id="questions-h">Questions worth asking any ${esc(trade(f))}</h2><p>${esc(intro)}</p></div>
${li(QUESTIONS[kindOf(f)].map(esc))}
</div></section>`
}

