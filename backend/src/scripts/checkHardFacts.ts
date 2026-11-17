import { plain } from '../lib/siteContent'
import { hardFacts } from '../pitch/hardFacts'
import type { HardFacts } from '../pitch/hardFacts'
import { listFixtures } from '../pitch/golden/fixtures'
import { loadHtml } from '../pitch/golden/legacyStage'
import { gradePhone } from '../pitch/golden/grade'
import { readTruth } from '../pitch/golden/truth'

// Done-when for card A2: primary phone grade C on 7 of the 8 sample sites, no
// fax number returned as a phone, no junk social, every quote verbatim.

const SAMPLE = new Set([
  'columbuspregnancymassage.com', 'www.conwayelectric.com', 'www.trianglecrc.com', 'www.lessencedayspa.com',
  'www.americanplumbingla.com', 'www.stephen.photography', 'crystalclearpainting.com', 'www.circleofeventsfresno.com',
])
const JUNK_SOCIAL = /\/tr\b|[?&]ev=|sharer|\/intent\/|\/embed\/|video_id|fbml|\/p\/|\/posts\//i
const PHONE = /(?:\(\d{3}\)\s*|\d{3}[ .-])\d{3}[ .-]\d{4}/g
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

function faxNumbersIn(pages: Array<{ html: string }>): Set<string> {
  const out = new Set<string>()
  for (const p of pages) for (const m of plain(p.html).matchAll(new RegExp(`\\bfax\\b\\W{0,15}(${PHONE.source})`, 'gi'))) out.add(m[1].replace(/\D/g, '').slice(-10))
  return out
}

function badQuotes(f: HardFacts, pages: Array<{ url: string; html: string }>): string[] {
  const html = new Map(pages.map(p => [p.url, squash(p.html)]))
  const items = [f.name, f.ogSiteName, f.phone, f.address, f.rating, f.reviewCount, ...f.otherPhones, ...f.emails, ...f.hours, ...f.areaServed, ...f.socials]
  return items.flatMap(i => (i && i.quote && i.url && !html.get(i.url)?.includes(squash(i.quote)) ? [`${i.url} :: ${i.quote.slice(0, 50)}`] : []))
}

interface Row { host: string; sample: boolean; grade: string; primary: string; truth: string; others: number; fax: string[]; junk: string[]; quotes: string[]; dropped: number; socials: number }

function check(host: string, fx: ReturnType<typeof listFixtures>['fixtures'][number]): Row {
  const pages = loadHtml(fx)
  const f = hardFacts(pages)
  const truth = readTruth(fx.expected.truth)
  const faxes = faxNumbersIn(pages)
  const returned = [f.phone, ...f.otherPhones].filter((p): p is NonNullable<typeof p> => !!p).map(p => p.value.slice(-10))
  return {
    host, sample: SAMPLE.has(host),
    grade: f.phone ? gradePhone([f.phone.value], truth.phones) : truth.phones.length ? 'M' : 'N',
    primary: f.phone?.value ?? '-', truth: truth.phones.map(p => p.replace(/\D/g, '').slice(-10)).join('/') || '-',
    others: f.otherPhones.length,
    fax: returned.filter(p => faxes.has(p)),
    junk: f.socials.map(s => s.value).filter(s => JUNK_SOCIAL.test(s)),
    quotes: badQuotes(f, pages), dropped: f.dropped.length, socials: f.socials.length,
  }
}

const pad = (s: string | number, n: number) => String(s).padEnd(n)

function main(): void {
  const listing = listFixtures()
  const rows = listing.fixtures.map(fx => check(fx.host, fx))
  const out = [`${pad('host', 32)}${pad('grade', 7)}${pad('primary', 13)}${pad('truth', 24)}${pad('others', 8)}${pad('social', 8)}${pad('drops', 7)}fax/junk/quotes`]
  for (const r of rows) out.push(`${pad(r.host, 32)}${pad(r.grade + (r.sample ? '' : '*'), 7)}${pad(r.primary, 13)}${pad(r.truth, 24)}${pad(r.others, 8)}${pad(r.socials, 8)}${pad(r.dropped, 7)}${r.fax.length}/${r.junk.length}/${r.quotes.length}`)
  const sample = rows.filter(r => r.sample)
  const good = sample.filter(r => r.grade === 'C').length
  const faxBad = rows.filter(r => r.fax.length), junkBad = rows.filter(r => r.junk.length), quoteBad = rows.filter(r => r.quotes.length)
  const ok = good >= 7 && !faxBad.length && !junkBad.length && !quoteBad.length && !listing.invalid.length
  out.push('', `* not one of the 8 sample sites (not counted)`, `phone grade C: ${good}/${sample.length} (need 7)`,
    `fax returned as phone: ${faxBad.length} fixtures`, `junk social: ${junkBad.length} fixtures`, `quotes not verbatim: ${quoteBad.map(r => r.quotes.join(' | ')).join(' | ') || 0}`,
    ok ? 'PASS' : 'FAIL')
  process.stdout.write(`${out.join('\n')}\n`)
  process.exitCode = ok ? 0 : 1
}

main()
