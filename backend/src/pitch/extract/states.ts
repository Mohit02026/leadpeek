// US states for telling a branch label ("Tulsa, OK", "Cedar Rapids, Iowa")
// from the business's own state.

const NAMES = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|DC District of Columbia'

const BY_NAME = new Map<string, string>()
const CODES = new Set<string>()
for (const entry of NAMES.split('|')) {
  const code = entry.slice(0, 2)
  CODES.add(code)
  BY_NAME.set(entry.slice(3).toLowerCase(), code)
}

// "NC" and "North Carolina" (any case) give "NC"; lower-case "or" or "in" are words, not states.
export function stateCode(s: string): string | null {
  const t = s.trim()
  if (/^[A-Z]{2}$/.test(t) && CODES.has(t)) return t
  return BY_NAME.get(t.toLowerCase()) ?? null
}

// "Raleigh, NC" -> { city: "Raleigh", state: "NC" }; no usable state -> state null.
export function parseHome(city: string): { city: string; state: string | null } {
  const i = city.lastIndexOf(',')
  if (i < 0) return { city: city.trim(), state: null }
  return { city: city.slice(0, i).trim(), state: stateCode(city.slice(i + 1)) }
}
