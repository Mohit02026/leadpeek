import fs from 'node:fs'
import path from 'node:path'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { hardFacts } from '../pitch/hardFacts'
import { composeFacts } from '../pitch/ingest/compose'
import { buildLedger } from '../pitch/ingest/ledger'
import { loadTrialInput } from '../pitch/trial/inputs'

// Offline check of the ingestion pieces on the day spa's saved pages: the code-built ledger finds
// the same on-page gaps as the hand-written one, and the composer reconciles Google over the page.
//   npx ts-node --transpile-only src/scripts/checkIngest.ts
const HOST = 'www.lessencedayspa.com'
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const { facts, ledger: hand } = loadTrialInput(HOST)
const dir = path.join(GOLDEN, HOST)
const index = JSON.parse(fs.readFileSync(path.join(dir, 'pages', 'index.json'), 'utf8')) as Array<{ url: string; file: string; status?: number }>
const raw = index.filter(r => r.status === 200 || r.status == null).map(r => ({ url: r.url, html: fs.readFileSync(path.join(dir, 'pages', r.file), 'utf8') }))
const rows = buildLedger(facts, raw[0].html, '01-home.html')
process.stdout.write(rows.map(r => `   ${r.id}. ${r.finding}`).join('\n') + '\n')
const finds = (re: RegExp): boolean => rows.some(r => re.test(r.finding))
check(finds(/H1/), 'ledger: finds the H1 problem')
check(finds(/Title/), 'ledger: finds the title problem')
check(finds(/tel:/), 'ledger: finds the missing tel link')
check(finds(/schema/i), 'ledger: finds the schema problem')
check(finds(/Canonical/i), 'ledger: finds the http canonical')
check(rows.every(r => r.scope === 'On-page') && rows.map(r => r.id).join() === rows.map((_, i) => i + 1).join(), 'ledger: On-page rows with sequential ids')
check(rows.length >= hand.filter(r => r.scope === 'On-page').length - 1, `ledger: ${rows.length} rows vs ${hand.filter(r => r.scope === 'On-page').length} hand On-page rows`)

const hard = hardFacts(raw)
const base = { name: "L'essence Day Spa & Salon", trade: 'day spa', city: 'Reno', url: 'https://www.lessencedayspa.com/', hard, extraction: { services: [], areas: [], hours: [], reviews: [] }, photos: { hero: null, supporting: [], trail: [] } }
const plain = composeFacts({ ...base, google: null })
check(plain.business.domain === 'lessencedayspa.com' && plain.unknowns.includes('hero photo'), 'compose: domain and unknowns without a Google profile')
const google = { phone: '(775) 000-1111', address: '3362 Lakeside Ct, Reno, NV 89509', rating: 4.8, reviews: 120 }
const withG = composeFacts({ ...base, google })
check(!hard.phone || withG.phone?.source !== 'google', "compose: the client's own site phone wins over Google (policy)")
check(!hard.phone || withG.conflicts.some(c => c.field === 'phone' && c.rejected[0]?.source === 'google'), 'compose: the Google phone is logged as the rejected alternative')
const googleFirst = composeFacts({ ...base, google, phonePolicy: 'google' })
check(googleFirst.phone?.source === 'google' && googleFirst.phone.value === '(775) 000-1111', "compose: phonePolicy 'google' still lets Google win")
const noSitePhone = composeFacts({ ...base, hard: { ...hard, phone: null }, google })
check(noSitePhone.phone?.source === 'google', 'compose: Google phone is used when the site shows none')
check(withG.rating?.source === 'google' && withG.reviewCount?.value === 120, 'compose: Google rating and review count are used')
check(withG.address?.source === 'google', 'compose: the Google address is parsed and used')
process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
