import { cleanHtml } from '../fetchSite'
import type { Extraction } from '../types'
import { validateExtraction } from '../validateExtraction'

// Synthetic cases for the validator's drop rules. The golden responses were
// careful enough that few rules fire on them, so each rule is exercised here
// against one small page. Returns the names of cases that did not behave.

const URL = 'https://example-plumber.test/'
const HTML = `<html><head><title>Example Plumbing</title><meta name="description" content="Full review: Great work on our water heater, fast and tidy. Would hire again."></head><body>
<nav><a href="/">Home</a><a href="/services">Services</a><a href="/book">Book Now</a></nav>
<main><h2>Our Services</h2><ul><li>Water Heater Repair</li><li>Drain Cleaning</li><li>Plumber In Baton Rouge</li><li>Plumber In Zachary</li></ul>
<h2>Service Areas</h2><p>We serve Baton Rouge, Gonzales and Central.</p>
<p>Mon - Fri 8:00 am - 5:00 pm Sat - Sun Closed OU</p><p>Tuesday 7 AM-3</p><p>Saturday 9 am - 1 pm</p>
<p>"Great work on our water heater. Fast and tidy..." - Ana P.</p><p>"Lorem ipsum dolor sit amet." - John Doe</p></main></body></html>`

const it = <T>(value: T, quote: string, url = URL) => ({ value, quote, url })

const RAW: Extraction = {
  services: [
    it({ name: 'Water Heater Repair' }, 'Water Heater Repair'), it({ name: 'Water Heater Repairs' }, 'Water Heater Repair'),
    it({ name: 'Book Now' }, 'Home | Services | Book Now'), it({ name: 'Plumber In Baton Rouge' }, 'Plumber In Baton Rouge'),
    it({ name: 'Plumber In Zachary' }, 'Plumber In Zachary'), it({ name: 'Gas Line Repair' }, 'Gas Line Repair'),
    it({ name: 'Sewer Cleaning' }, 'Drain Cleaning'), it({ name: 'Drain Cleaning' }, 'Drain Cleaning', 'https://example-plumber.test/other'),
  ],
  areas: [it('Baton Rouge', 'We serve Baton Rouge, Gonzales and Central.'), it('Gonzales', 'We serve Baton Rouge, Gonzales and Central.')],
  hours: [it('Mon - Fri 8:00 am - 5:00 pm Sat - Sun Closed OU', 'Mon - Fri 8:00 am - 5:00 pm Sat - Sun Closed OU'), it('Tuesday 7 AM-3', 'Tuesday 7 AM-3'), it('Saturday 9 am - 1 pm', 'Saturday 9 am - 1 pm')],
  reviews: [
    it({ author: 'Ana P.', text: 'Great work on our water heater. Fast and tidy...' }, 'Great work on our water heater'),
    it({ author: 'John Doe', text: 'Lorem ipsum dolor sit amet.' }, 'Lorem ipsum dolor sit amet.'),
    it({ author: 'Bob', text: 'Best plumber ever, five stars.' }, 'Best plumber ever'),
  ],
}

export function selfTest(): string[] {
  const { extraction: e, trail } = validateExtraction(RAW, [cleanHtml(HTML, URL, 200)], { business: 'Example Plumbing', at: 'test' })
  const names = e.services.map(s => s.value.name)
  const fails: string[] = []
  const expect = (ok: boolean, name: string) => { if (!ok) fails.push(name) }
  expect(names.join('|') === 'Water Heater Repair', `services kept: ${names.join('|')}`)
  expect(e.areas.map(a => a.value).join('|') === 'Baton Rouge|Gonzales', 'areas kept')
  expect(e.hours.map(h => h.value).join('|') === 'Saturday 9 am - 1 pm', `hours kept: ${e.hours.map(h => h.value).join('|')}`)
  expect(e.reviews.map(r => r.value.text).join('|') === 'Great work on our water heater.', `reviews kept: ${e.reviews.map(r => r.value.text).join('|')}`)
  expect(trail.filter(t => t.kind === 'drop').length >= 10, `drops logged: ${trail.filter(t => t.kind === 'drop').length}`)
  return fails
}
