import type { Facts } from '../types'

// Check-only: the two stress variants of one site's Facts. SHORT keeps 3
// services and drops reviews and areas. LONG pads to 14+ services, 12 reviews
// and 10 areas with plain filler (long review text, one long email, one very
// long service name, one unbreakable string) to push every layout.

const page = <T>(value: T, url: string): { value: T; source: 'page'; url: string } => ({ value, source: 'page', url })

export function shortVariant(f: Facts): Facts {
  return { ...f, services: f.services.slice(0, 3), reviews: [], areas: [] }
}

const SERVICE_POOL = [
  'Routine maintenance visits', 'Written estimates', 'Site inspections', 'Repairs and replacements', 'New installations', 'Upgrades to older systems',
  'Troubleshooting and diagnosis', 'Planning and scheduling', 'Follow-up visits', 'Seasonal checks', 'Work for homes', 'Work for businesses',
  'Complete inspection, diagnosis and written report for older properties and multi-unit buildings with shared systems',
  'Consultations by phone', 'Clean-up after the work is finished', 'Advice on materials and options',
]

const AREA_POOL = ['Oakdale', 'Riverside', 'Fairview', 'Lakeview', 'Hillcrest', 'Maple Heights', 'Westbrook', 'Eastgate', 'Pinecrest', 'Cedar Grove']
const AUTHORS = ['Jordan P.', 'Priya Raman', 'Marcus and Dee', 'Helen O.', 'Tomasz K.', 'Alicia Brooks', 'R. Fontaine', 'Sam Whitfield', 'Nadia H.', 'Chris Delacroix-Armstrong', 'Beth', 'The Okafor family']

const SENTENCES = [
  'We called on a weekday morning and someone picked up straight away and listened to the whole story before answering.',
  'The person who came out explained each step, showed us what had gone wrong, and left the place tidier than they found it.',
  'It took a little longer than we expected, but we were told why at the time and nothing came as a surprise on the day.',
  'Our neighbours asked who we had used and we were happy to pass on the name and the number.',
  'Everything was done the way it was described, and the follow-up call a few days later was a nice touch.',
  'There were a couple of questions afterwards and they were answered patiently and in plain language every time.',
]

function reviewText(i: number): string {
  const n = 3 + (i % 4)
  const body = Array.from({ length: n }, (_, k) => SENTENCES[(i + k) % SENTENCES.length]).join(' ')
  return i === 3 ? `${body} Full write-up at https://example.org/customer-stories/2024/a-very-long-path-with-no-breaks-at-all/index.html` : body
}

function fillReviews(f: Facts): Facts['reviews'] {
  const url = f.business.url
  const have = f.reviews.slice(0, 12)
  const extra = Array.from({ length: 12 - have.length }, (_, i) => page({ author: AUTHORS[i % AUTHORS.length], text: reviewText(i) }, url))
  return [...have, ...extra]
}

function fillServices(f: Facts): Facts['services'] {
  const names = new Set(f.services.map(s => s.value.name.toLowerCase()))
  const extra = SERVICE_POOL.filter(n => !names.has(n.toLowerCase())).map(n => page({ name: n }, f.business.url))
  const need = Math.max(0, 14 - f.services.length)
  return [...f.services, ...extra.slice(0, need)]
}

function fillAreas(f: Facts): Facts['areas'] {
  const have = new Set(f.areas.map(a => a.value.toLowerCase()))
  const extra = AREA_POOL.filter(a => !have.has(a.toLowerCase())).map(a => page(a, f.business.url))
  return [...f.areas, ...extra].slice(0, Math.max(10, f.areas.length))
}

export function longVariant(f: Facts): Facts {
  const email = page('customer.service.department.east-side@a-rather-long-company-domain-name.example.com', f.business.url)
  return { ...f, email, services: fillServices(f), reviews: fillReviews(f), areas: fillAreas(f) }
}
