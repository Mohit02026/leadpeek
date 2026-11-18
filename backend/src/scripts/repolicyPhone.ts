import fs from 'node:fs'
import path from 'node:path'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { hardFacts } from '../pitch/hardFacts'
import { formatPhone } from '../pitch/profileFacts'
import { Facts } from '../pitch/types'

// Applies the phone policy to an ingested client without any network or model: the number the client's own
// website shows wins; the number it replaces is logged as the rejected alternative in facts.conflicts.
//   npx ts-node --transpile-only src/scripts/repolicyPhone.ts numaspa.com
const host = process.argv[2]
if (!host) { process.stdout.write('usage: repolicyPhone.ts <host>\n'); process.exit(1) }
const dir = path.join(GOLDEN, host)
const index = JSON.parse(fs.readFileSync(path.join(dir, 'pages', 'index.json'), 'utf8')) as Array<{ url: string; file: string; status?: number }>
const raw = index.filter(r => r.status === 200 || r.status == null).map(r => ({ url: r.url, html: fs.readFileSync(path.join(dir, 'pages', r.file), 'utf8') }))
const site = hardFacts(raw).phone
const facts = Facts.parse(JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'), 'utf8')))
if (!site) { process.stdout.write('the saved pages show no phone; facts unchanged\n'); process.exit(0) }
const chosen = { ...site, value: formatPhone(site.value) }
const digits = (s: string): string => s.replace(/\D/g, '').slice(-10)
const was = facts.phone
if (was && digits(was.value) === digits(chosen.value)) { process.stdout.write(`already the site number: ${was.value}\n`); process.exit(0) }
const conflicts = facts.conflicts.filter(c => c.field !== 'phone')
if (was) conflicts.push({ field: 'phone', chosen: chosen.value, rejected: [{ value: was.value, source: was.source }], reason: "the client's own website number is shown (policy)" })
const next = Facts.parse({ ...facts, phone: chosen, conflicts })
fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(next, null, 2))
process.stdout.write(`phone: ${was?.value ?? 'none'} (${was?.source ?? '-'}) -> ${chosen.value} (${chosen.source}); conflicts ${JSON.stringify(next.conflicts.filter(c => c.field === 'phone'))}\n`)
