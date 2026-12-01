import { nearestPlace, resolvePlace } from '../../lib/usPlaces'

// Which city a location is searched in. A typed city is read through the bundled US place list (lib/usPlaces) before
// search_serp_locations is asked: a typo is corrected, a name that several states share is never guessed, and a name the list
// does not know goes through as typed (Google may know names the Census list does not). A profile with a map point and no
// street address (a service-area business) takes the nearest listed place when the typed city cannot be used.

export type TypedCity =
  | { use: 'canonical'; city: string; region: string; note: string | null }
  | { use: 'skip'; warning: string }
  | { use: 'as-typed' }

// The list is a US list: a run for another country keeps what was typed.
export function judgeTypedCity(city: string, region: string | null, countryCode: string, typedText: string): TypedCity {
  if (countryCode !== 'us') return { use: 'as-typed' }
  const r = resolvePlace(city, region)
  if (r.status === 'exact' || r.status === 'fuzzy') {
    const note = r.status === 'fuzzy' ? `read '${typedText}' as ${r.place.name}, ${r.place.stateName}` : null
    return { use: 'canonical', city: r.place.name, region: r.place.stateName, note }
  }
  if (r.status !== 'ambiguous') return { use: 'as-typed' }
  const states = [...new Set(r.candidates.map(c => c.state))].sort()
  // Several places of one state: Google's own list for "City, State" settles it, as it always did.
  if (states.length < 2) return { use: 'as-typed' }
  return { use: 'skip', warning: `city "${typedText}": more than one state has a place with this name (${states.join(', ')}); add the state. Its city searches are skipped` }
}

export interface CityFacts {
  typed: TypedCity | null
  city: string | null
  region: string | null
  addressCity: string | null
  profile: { city: string | null; region: string | null; address: string | null; countryCode: string | null; latitude: number | null; longitude: number | null } | null
}
export interface CityChoice { city: string | null; region: string | null; skip: boolean; notes: string[] }

// The notes that change which market the report speaks about are shown to the reader on the notes page; the rest stay in the run log.
const MARKET_NOTE = /nearest the profile map point|^profile map point is nearest|^read '/i
export function marketNote(w: string): string | null {
  if (!MARKET_NOTE.test(w)) return null
  const text = w.charAt(0).toUpperCase() + w.slice(1)
  return /[.!?]$/.test(text) ? text : `${text}.`
}


const label = (p: { name: string; state: string }): string => `${p.name}, ${p.state}`

function nearPoint(f: CityFacts, countryCode: string): ReturnType<typeof nearestPlace> {
  const p = f.profile
  if (countryCode !== 'us' || !p || p.city || p.address || p.latitude === null || p.longitude === null) return null
  return nearestPlace(p.latitude, p.longitude)
}

// A profile's own city wins as it always did. Otherwise the typed city, unless it cannot be used and the map point can.
export function chooseCity(f: CityFacts, countryCode: string): CityChoice {
  const p = f.profile
  if (p?.city) return { city: p.city, region: p.region ?? f.region, skip: false, notes: [] }
  const near = nearPoint(f, p?.countryCode ?? countryCode)
  const typed = f.typed
  if (near && typed?.use !== 'canonical') {
    const why = !f.city ? 'no city was given' : typed?.use === 'skip' ? `"${f.city}" is shared by several states` : `"${f.city}" is not in the US place list`
    return { city: near.name, region: near.stateName, skip: false, notes: [`${why}, and the profile lists no street address; searched ${label(near)}, the place nearest the profile map point. Add the city for a more accurate market`] }
  }
  if (typed?.use === 'canonical') {
    const notes = typed.note ? [typed.note] : []
    if (near && (near.name !== typed.city || near.stateName !== typed.region)) notes.push(`profile map point is nearest to ${label(near)}, searched ${typed.city}, ${typed.region}`)
    return { city: typed.city, region: p?.region ?? typed.region, skip: false, notes }
  }
  const city = f.city ?? f.addressCity
  return { city, region: p?.region ?? f.region, skip: typed?.use === 'skip' && !!f.city, notes: typed?.use === 'skip' ? [typed.warning] : [] }
}
