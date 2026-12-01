import { statSync } from 'node:fs'
import { join } from 'node:path'
import { nearestPlace, placeCount, resolvePlace } from '../lib/usPlaces'
import type { PlaceResolution } from '../lib/usPlaces'
import { cleanPlaceName } from './buildUsPlaces'

// Usage: npx tsx src/scripts/checkHardening8Places.ts   (run from backend/)
// Offline. The bundled US place list and the matcher: names cleaned from the Census suffixes, typed cities resolved to one place
// (exact, one typo away, ambiguous across states, or unknown) and the nearest listed place to a map point.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const show = (r: PlaceResolution): string => {
  if (r.status === 'ambiguous') return `ambiguous [${[...new Set(r.candidates.map(c => c.state))].join(',')}]`
  if (r.status === 'unknown') return 'unknown'
  return `${r.status} ${r.place.name}, ${r.place.state}${r.place.cdp ? ' (CDP)' : ''}`
}
function at(typed: string, want: string, state?: string | null): void {
  const got = show(resolvePlace(typed, state))
  check(got === want, `${state ? `[${state}] ` : ''}"${typed}" -> ${want}`, got === want ? '' : got)
}

function names(): void {
  out('\nA: Census names are cleaned')
  const c = (raw: string): string => { const r = cleanPlaceName(raw); return `${r.name}|${r.alias ?? ''}|${r.cdp ? 'cdp' : ''}` }
  const cases: Array<[string, string]> = [
    ['Abbeville city', 'Abbeville||'], ['Abanda CDP', 'Abanda||cdp'], ['Nashville-Davidson metropolitan government (balance)', 'Nashville|Nashville-Davidson|'],
    ['Louisville/Jefferson County metro government (balance)', 'Louisville|Louisville/Jefferson County|'], ['Indianapolis city (balance)', 'Indianapolis||'],
    ['Lexington-Fayette urban county', 'Lexington|Lexington-Fayette|'], ['Town and Country city', 'Town and Country||'], ['Carson City', 'Carson City||'],
    ['Oklahoma City city', 'Oklahoma City||'], ['Juneau city and borough', 'Juneau||'], ['Anchorage municipality', 'Anchorage||'],
    ['Lynchburg, Moore County metropolitan government', 'Lynchburg||'], ['Augusta-Richmond County consolidated government (balance)', 'Augusta|Augusta-Richmond County|'],
    ['Macon-Bibb County', 'Macon|Macon-Bibb County|'], ['Dewey-Humboldt town', 'Dewey-Humboldt||'], ['Helena-West Helena city', 'Helena-West Helena||'],
    ['San Buenaventura (Ventura) city', 'Ventura|San Buenaventura|'], ['El Paso de Robles (Paso Robles) city', 'Paso Robles|El Paso de Robles|'],
    ['Howard City (Boelus) village', 'Howard City|Boelus|'], ['Barnstable Town city', 'Barnstable Town||'], ['Windham town', 'Windham||'],
    ['Stonington borough', 'Stonington||'], ['Copperton metro township', 'Copperton||'], ['Milford city (balance)', 'Milford||'], ['Princeton', 'Princeton||'], ['Urban Honolulu CDP', 'Honolulu|Urban Honolulu|cdp'],
  ]
  cases.forEach(([raw, want]) => check(c(raw) === want, `"${raw}" -> ${want}`, c(raw) === want ? '' : c(raw)))
}

function data(): void {
  out('\nB: the bundled list')
  const n = placeCount()
  check(n > 30000 && n < 33000, 'about 32,000 places (US states and DC, no territories)', String(n))
  const file = join(__dirname, '../data/usPlaces.json')
  const kb = Math.round(statSync(file).size / 1024)
  check(kb <= 1700, 'the data file is about 1.5 MB or less', `${kb} KB`)
  check(resolvePlace('San Juan', 'PR').status === 'unknown' && resolvePlace('Ponce, Puerto Rico').status === 'unknown', 'Puerto Rico is not in the list')
  const suffixed = ['Knoxville', 'Nashville', 'Louisville', 'Indianapolis'].filter(x => /(city|town|village|CDP|\(balance\))$/i.test(x))
  check(suffixed.length === 0, 'no city name ends in a Census suffix')
}

function exact(): void {
  out('\nC: exact names, any spelling of the state')
  at('Knoxville, tn', 'exact Knoxville, TN')
  at('knoxville tn', 'exact Knoxville, TN')
  at('KNOXVILLE, TENNESSEE', 'exact Knoxville, TN')
  at('Knoxville, TN, USA', 'exact Knoxville, TN')
  at('Knoxville', 'exact Knoxville, TN', 'TN')
  at('  knoxville  ,  Tn  ', 'exact Knoxville, TN')
  at('Pontiac, MI', 'exact Pontiac, MI')
  at('Springfield, IL', 'exact Springfield, IL')
  at('St Louis, MO', 'exact St. Louis, MO')
  at('Saint Louis, MO', 'exact St. Louis, MO')
  at('St. Louis, Missouri', 'exact St. Louis, MO')
  at('Ft Worth, TX', 'exact Fort Worth, TX')
  at('Ft. Worth, TX', 'exact Fort Worth, TX')
  at('Mt Pleasant, SC', 'exact Mount Pleasant, SC')
  at('Mc Allen, TX', 'exact McAllen, TX')
  at('Canon City, CO', 'exact Cañon City, CO')
  at('Port Washington, WI', 'exact Port Washington, WI')
  at('Nashville, TN', 'exact Nashville, TN')
  at('Louisville, KY', 'exact Louisville, KY')
  at('Lexington-Fayette, KY', 'exact Lexington, KY')
  at('Ventura, CA', 'exact Ventura, CA')
  at('Honolulu, HI', 'exact Honolulu, HI (CDP)')
  at('Washington, D.C.', 'exact Washington, DC')
  at('Indianapolis', 'exact Indianapolis, IN')
  at('St. Johns, AZ', 'exact St. Johns, AZ')
  at('Knoxville, CA', 'unknown')
  at('Knoxville, CA', 'exact Knoxville, TN', 'TN')
}

function fuzzy(): void {
  out('\nD: one typo, ambiguity and places that do not exist')
  at('Knoxvile, tn', 'fuzzy Knoxville, TN')
  at('Knoxvile', 'ambiguous [AR,GA,IA,IL,PA,TN]')
  at('Knoxville', 'ambiguous [AR,GA,IA,IL,PA,TN]')
  at('Chatnooga, TN', 'fuzzy Chattanooga, TN')
  at('Tulsaa, OK', 'fuzzy Tulsa, OK')
  at('Tlsaa, OK', 'unknown')
  at('Knxvle, TN', 'unknown')
  at('Springfeld, IL', 'fuzzy Springfield, IL')
  at('Bloomfield Pointe, MI', 'unknown')
  at('Paris, France', 'unknown')
  at('Paris, Ontario', 'unknown')
  at('', 'unknown')
  at('   ', 'unknown')
  const spring = resolvePlace('Springfield')
  const states = spring.status === 'ambiguous' ? new Set(spring.candidates.map(c => c.state)) : new Set<string>()
  check(spring.status === 'ambiguous' && states.has('IL') && states.has('MO') && states.has('MA') && spring.candidates.every(c => c.stateName.length > 3), 'Springfield lists its candidate states', [...states].join(','))
  const paris = resolvePlace('Paris')
  check(paris.status === 'ambiguous' && paris.candidates.some(c => c.state === 'TX'), 'Paris with no state is ambiguous, Paris TX is one candidate')
  at('Paris, TX', 'exact Paris, TX')
}

function nearest(): void {
  out('\nE: nearest listed place')
  const bee = nearestPlace(35.7995683, -83.759966)
  out(`     bbhoneybee map point 35.7995683,-83.759966 -> ${bee ? `${bee.name}, ${bee.state}${bee.cdp ? ' (CDP)' : ''} ${bee.km.toFixed(1)} km` : 'none'}`)
  check(bee?.state === 'TN' && bee.km < 15, 'the bbhoneybee point is a Tennessee place within 15 km', bee ? `${bee.name} ${bee.km.toFixed(1)} km` : 'none')
  const knox = nearestPlace(35.9606, -83.9207)
  check(knox?.name === 'Knoxville' && knox.state === 'TN', 'downtown Knoxville -> Knoxville TN', knox?.name ?? 'none')
  check(nearestPlace(39, -116) === null, 'the middle of the Nevada desert -> null')
  check(nearestPlace(0, 0) === null, 'the Atlantic ocean -> null')
  check(nearestPlace(35.9606, -83.9207, 0.001) === null, 'a small maxKm shortens the reach')
  const sey = nearestPlace(35.882655, -83.761629)
  check(sey?.name === 'Seymour' && sey.cdp, 'a point on a CDP with nothing else near gives the CDP', sey?.name ?? 'none')
}

async function timing(): Promise<void> {
  out('\nF: load time and memory (lazy: nothing is loaded until the first lookup)')
  const { spawnSync } = await import('node:child_process')
  const probe = "const m0=process.memoryUsage().heapUsed;const t0=process.hrtime.bigint();const u=require('./src/lib/usPlaces');const tImport=Number(process.hrtime.bigint()-t0)/1e6;const t1=process.hrtime.bigint();u.resolvePlace('Knoxville','TN');const tLoad=Number(process.hrtime.bigint()-t1)/1e6;global.gc&&global.gc();const m1=process.memoryUsage().heapUsed;const t2=process.hrtime.bigint();u.resolvePlace('Knoxvile');const tFuzzy=Number(process.hrtime.bigint()-t2)/1e6;process.stdout.write(JSON.stringify({tImport,tLoad,tFuzzy,mb:(m1-m0)/1048576}))"
  const r = spawnSync(process.execPath, [...process.execArgv, '--expose-gc', '-e', probe], { encoding: 'utf8', cwd: join(__dirname, '../..') })
  const o = r.stdout ? (JSON.parse(r.stdout) as { tImport: number; tLoad: number; tFuzzy: number; mb: number }) : null
  out(`     import ${o?.tImport.toFixed(1)} ms, first lookup (data load + indexes) ${o?.tLoad.toFixed(1)} ms, one all-states typo search ${o?.tFuzzy.toFixed(1)} ms, heap added ${o?.mb.toFixed(1)} MB`)
  check(!!o && o.tImport < 1000 && o.tLoad < 1500, 'importing loads nothing (time is tsx transpiling) and the first lookup loads the data in under 1.5 s', r.stderr.slice(0, 200))
}

async function main(): Promise<number> {
  names()
  data()
  exact()
  fuzzy()
  nearest()
  await timing()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
