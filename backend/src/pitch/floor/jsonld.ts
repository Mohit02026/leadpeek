import type { Facts } from '../types'
import { parseHours } from '../qa/hours'
import { addressView, bizName, floorSocials } from './text'

// JSON-LD from Facts only. Left out on purpose: rating and review markup (the
// client would be marking up its own reviews), geo, price range, founding
// date, logo and image. Hours are listed only for lines the reader can turn
// into an exact day and time range.

const SCHEMA_TYPE: Array<[RegExp, string]> = [
  [/electric/i, 'Electrician'], [/plumb/i, 'Plumber'], [/paint/i, 'HousePainter'], [/roof/i, 'RoofingContractor'],
  [/hvac|heating|cooling|air condition/i, 'HVACBusiness'], [/photograph/i, 'Photographer'], [/chiropract/i, 'Chiropractor'],
  [/locksmith/i, 'Locksmith'], [/massage|spa\b/i, 'HealthAndBeautyBusiness'], [/salon|hair/i, 'HairSalon'],
]

export const schemaType = (trade: string): string => SCHEMA_TYPE.find(([re]) => re.test(trade))?.[1] ?? 'LocalBusiness'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hhmm = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

// "Mon-Sat 8am-5pm; Sundays closed" gives one entry; a part with a comma or a
// second time range is skipped because the entry would be wrong.
function hoursSpec(f: Facts): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  for (const line of f.hours) {
    for (const part of line.value.split(';').filter(p => !p.includes(','))) {
      const claims = parseHours(part)
      if (claims.length !== 1) continue
      const c = claims[0]
      out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: c.days.split('').map(d => DAYS[+d]), opens: hhmm(c.open), closes: hhmm(c.close) })
    }
  }
  return out
}

function postal(f: Facts): Record<string, unknown> | null {
  const a = f.address?.value
  if (!a) return null
  const v = addressView(f)
  return {
    '@type': 'PostalAddress', ...(v.street ? { streetAddress: a.line } : {}),
    ...(a.city ? { addressLocality: a.city } : {}), ...(a.region ? { addressRegion: a.region } : {}), ...(a.postcode ? { postalCode: a.postcode } : {}),
  }
}

export function jsonLd(f: Facts): string {
  const hours = hoursSpec(f)
  const addr = postal(f)
  const node: Record<string, unknown> = {
    '@context': 'https://schema.org', '@type': schemaType(f.business.trade), name: bizName(f), url: f.business.url,
    ...(f.phone ? { telephone: f.phone.value } : {}),
    ...(f.email ? { email: f.email.value } : {}),
    ...(addr ? { address: addr } : {}),
    ...(hours.length ? { openingHoursSpecification: hours } : {}),
    ...(f.areas.length ? { areaServed: f.areas.map(a => a.value) } : {}),
    ...(floorSocials(f).length ? { sameAs: floorSocials(f).map(s => s.url) } : {}),
  }
  return JSON.stringify(node).replace(/</g, '\\u003c')
}
