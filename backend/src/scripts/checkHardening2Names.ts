import type { CollectContext } from '../report/collect/context'
import { buildOtherNames, collectOtherNames, lookupTitles, type Discovery, type LocalRow, type SerpItem, type SerpSet } from '../report/collect/otherNames'
import { pickRival } from '../report/collect/profiles'
import type { DoorRow } from '../report/collect/rankings'
import { isOk } from '../report/types'
import { glowContext, replay } from './checkBacklinks'
import { makeStub } from './checkLocations'

// Usage: npx tsx src/scripts/checkHardening2Names.ts
// Hardening batch 2, offline: the other-names collector leaves the client's own listings out (k), matches street numbers whole (l),
// says what it dropped or could not read (f, m), and the rival pick leaves the client out (n).

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

const row = (title: string, cid: string | null, phone: string | null, address: string | null = null, rank: number | null = 3): LocalRow => ({ rank, title, address, phone, cid, reviews: 10 })
const item = (title: string, description = '', type = 'organic'): SerpItem => ({ type, rank: 1, organicRank: 4, title, domain: 'yelp.com', description })
const names = (r: ReturnType<typeof buildOtherNames>): string[] => (isOk(r) ? r.items.map(i => i.name) : [])

function siblings(ctx: CollectContext): void {
  out('\n== k: the client\'s own locations are not other names')
  const [a, b] = ctx.locations
  if (!a || !b) throw new Error('fixture needs two locations')
  const sibling = row(b.profileTitle, b.cid, a.phone, b.address)
  const real = row('Glow Spa Houston Old', '999', a.phone, '5 Elm St')
  const d: Discovery = { doors: [{ locationId: a.id, keyword: 'med spa', rows: [row(a.profileTitle, a.cid, a.phone, a.address), sibling, real] }], serps: [], profiles: [] }
  const r = buildOtherNames(d, ctx)
  check(JSON.stringify(names(r)) === JSON.stringify(['Glow Spa Houston Old']), `a sibling location sharing the phone is not a duplicate profile (${JSON.stringify(names(r))})`)
  const pack: SerpSet = { locationId: a.id, kind: 'phone', keyword: a.phone ?? '', items: [item(b.profileTitle, '', 'local_pack')] }
  const viaPhone = buildOtherNames({ doors: [], serps: [pack], profiles: [sibling] }, ctx)
  check(names(viaPhone).length === 0, 'a sibling found through the phone search is not a duplicate profile either')
  check(lookupTitles(ctx, [], [pack]).length === 0, 'a sibling title in the phone pack is not looked up (one paid call saved)')
  const other: SerpSet = { ...pack, items: [item('Glow Spa Houston Old', '', 'local_pack')] }
  check(lookupTitles(ctx, [], [other]).length === 1, 'an unknown pack title is still looked up')
}

function streets(ctx: CollectContext): void {
  out('\n== l: a street number matches whole')
  const c = ctx.locations[1]
  if (!c) throw new Error('fixture needs a second location')
  const serp = (text: string): SerpSet => ({ locationId: c.id, kind: 'address', keyword: 'x', items: [item('Old Spa - CLOSED', `Permanently closed. ${text}`)] })
  const wrong = buildOtherNames({ doors: [], serps: [serp('17153 Colleyville Blvd, Colleyville')], profiles: [] }, ctx)
  const right = buildOtherNames({ doors: [], serps: [serp('7153 Colleyville Blvd, Colleyville')], profiles: [] }, ctx)
  check(names(wrong).length === 0, 'a closed listing at 17153 is not the client\'s door at 7153')
  check(names(right).includes('Old Spa'), 'a closed listing at 7153 still is')
}

async function notes(ctx: CollectContext): Promise<void> {
  out('\n== f, m: what was dropped or not read is said')
  const [a] = ctx.locations
  if (!a) throw new Error('fixture needs a location')
  const many = Array.from({ length: 8 }, (_, i) => row(`Glow ${['Alpha', 'Bravo', 'Cedar', 'Delta', 'Ember', 'Fable', 'Grove', 'Haven'][i]} Studio`, `10${i}`, `(555) 000-000${i}`, `${i + 1} Oak St`))
  const r = buildOtherNames({ doors: [{ locationId: a.id, keyword: 'med spa', rows: many }], serps: [], profiles: [] }, ctx)
  check(isOk(r) && r.items.length === 6 && (r.notes ?? []).some(n => /2 more/.test(n)), `m: names cut off at 6 are counted in a note (${isOk(r) ? JSON.stringify(r.notes) : 'unavailable'})`)
  const base: Discovery = { doors: [{ locationId: a.id, keyword: 'med spa', rows: [row(a.profileTitle, a.cid, a.phone)] }], serps: [], profiles: [] }
  const unread = buildOtherNames(base, ctx, { referringDomains: null })
  check(isOk(unread) && (unread.notes ?? []).some(n => /referring domains/.test(n)), 'f: referring domains "not read" is a note, not an empty list')
  const read = buildOtherNames(base, ctx, { referringDomains: [] })
  check(isOk(read) && !(read.notes ?? []).some(n => /referring domains/.test(n)), 'f: an empty list that was read gives no such note')
  const dead = replay({ get_serp_results: () => { throw new Error('stubbed provider failure') } })
  const sec = await collectOtherNames({ ...ctx, session: dead }, { doorSerps: base.doors, referringDomains: [] })
  check(isOk(sec) && (sec.notes ?? []).some(n => /web SERP/.test(n)), `m: a failed search reaches the section's notes (${isOk(sec) ? JSON.stringify(sec.notes) : 'unavailable'})`)
}

function rivals(ctx: CollectContext): void {
  out('\n== n: the rival is never the client')
  const door = (title: string, cid: string | null, reviews: number): DoorRow => ({ rank: 2, title, cid, rating: 4.5, reviews, ratingDistribution: null, phone: null, address: null, domain: null, category: null, additionalCategories: [], isClaimed: null, latitude: null, longitude: null } as DoorRow)
  const own = { cids: new Set(ctx.locations.map(l => l.cid)), host: 'glowmedspa.com', names: [ctx.company.name, ...ctx.locations.map(l => l.profileTitle)] }
  const pick = pickRival([door('Glow Medspa Houston', null, 900), door('Glow Medspa', '777', 800), door('NakedMD', '555', 100)], own)
  check(pick?.title === 'NakedMD', `a null-cid row or a duplicate listing named like the client is not the rival (${pick?.title})`)
  const keep = pickRival([door('Glow Medical Aesthetics', '888', 300), door('NakedMD', '555', 100)], own)
  check(keep?.title === 'Glow Medical Aesthetics', 'a different business with a similar start is still a rival')
}

async function main(): Promise<void> {
  const ctx = await glowContext(makeStub().session)
  siblings(ctx)
  streets(ctx)
  await notes(ctx)
  rivals(ctx)
  out(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}` : '\nPASS all checks')
  process.exit(fails.length ? 1 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`); process.exit(1) })
