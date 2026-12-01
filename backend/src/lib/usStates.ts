// Google's city names carry the full state name ("McKinney,Collin County,Texas,United States"),
// so a "TX" typed into a form has to be spelled out before it can match one.
const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}

const BY_NAME = new Map(Object.values(STATES).map(n => [n.toLowerCase(), n]))
const squash = (s: string): string => s.trim().replace(/\s+/g, ' ')

// A state typed as "tn", "TN", "tennessee" or "Tennessee" -> "Tennessee"; null when it is none of them.
export const knownState = (raw: string): string | null => STATES[squash(raw).toUpperCase()] ?? BY_NAME.get(squash(raw).toLowerCase()) ?? null

export const stateName = (raw: string): string => knownState(raw) ?? raw.trim()

export const STATE_CODES: string[] = Object.keys(STATES)
const CODE_BY_NAME = new Map(Object.entries(STATES).map(([code, name]) => [name.toLowerCase(), code]))

// "tn", "Tennessee" or "D.C." -> the two-letter code; null when it is no US state (or DC).
export const stateAbbr = (raw: string): string | null => {
  const name = knownState(raw.replace(/\./g, ''))
  return name ? CODE_BY_NAME.get(name.toLowerCase()) ?? null : null
}

const COUNTRY = /^(usa|us|u\.s\.a?\.?|united states( of america)?)$/i

// "Knoxville, tn" typed into a city box: the city and, when the tail is a state, the state spelled out. A tail that is no state
// ("Paris, France") is kept as typed, as the form always did. A state given on its own always wins over the tail.
export function placeOf(city: string | null | undefined, region?: string | null): { city?: string; region?: string } {
  const parts = (city ?? '').split(',').map(squash).filter(Boolean)
  while (parts.length > 1 && COUNTRY.test(parts[parts.length - 1])) parts.pop()
  const given = region?.trim() ? stateName(region) : undefined
  if (!parts.length) return given ? { region: given } : {}
  if (parts.length === 1) return { city: parts[0], ...(given ? { region: given } : {}) }
  const state = knownState(parts[parts.length - 1].replace(/\s+\d{5}(-\d{4})?$/, ''))
  if (given) return { city: state ? parts[0] : squash(city ?? ''), region: given }
  return { city: parts[0], region: state ?? parts[1] }
}
