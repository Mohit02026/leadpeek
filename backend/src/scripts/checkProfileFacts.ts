import 'dotenv/config'
import pool from '../db/client'
import { parseProfile, parseReviews } from '../lib/seoParsers'
import type { SeoReportData } from '../lib/seoReport'
import { ProfileFacts, profileFacts } from '../pitch/profileFacts'

// Usage: npx ts-node --transpile-only --project tsconfig.json src/scripts/checkProfileFacts.ts
// Builds ProfileFacts for Juan & Only Plumber from the newest stored report in the
// local DB (fixture when none is reachable) and asserts the A3 expectations.

// Raw get_business_profile text for the fixture path (copied from the stored v4 report's section).
const PROFILE_TEXT = `Google Business Profile:
- title: Juan & Only Plumber
- category: Plumber (+ Drainage service)
- rating: 4.90 from 490 reviews
- rating breakdown: 5★ 472, 4★ 6, 3★ 0, 2★ 4, 1★ 8
- address: 1834 Ferguson Ln unit 1000, Austin, TX 78754
- phone: +1512-222-7311
- website: http://www.juanandonlyplumber.com/
- claimed: yes
- hours: mon 08:00-17:00 | tue 08:00-17:00 | wed 08:00-17:00 | thu 08:00-17:00 | fri 08:00-17:00 | sat 08:00-17:00 | sun closed`

// Rows copied from one live get_business_reviews answer (2026-11-14) for Juan & Only
// Plumber; the last three rows are synthetic and exist to exercise the drop rules.
const REVIEWS_TEXT = `Collected 8 reviews of 490 total.
# | when | rating | author | source | review | owner reply
1 | a week ago | 5 | Cody Wendelin | Google | Irving was INCREDIBLE!! Best plumbing experience I’ve ever had, in any state I’ve lived. Immediately earned my trust, and they’ve kept it! Thank you so much. | —
2 | 4 weeks ago | 5 | Larry Jones | Google | Irving did a great job. Very nice to work with. | —
3 | a month ago | 5 | Phil Silva | Google | Very fast and helpful! Was able to be seen the same day! | —
4 | a month ago | 5 | Denice Inigarida | Google | Juan and Luciono came out fast - took care of our leak - very friendly! Great service! | —
5 | a month ago | 1 | A.J. Johnson | Google | Terrible | —
6 | a month ago | 5 | Synthetic Truncated | Google | Irving did an amazing job. He worked about 3 hours to finally find a way to clear a very stopp… | —
7 | a month ago | 5 | Synthetic Rival | Google | Switched from Acme Plumbing and never looked back, these folks are great. | —`

interface StoredRow { report: SeoReportData; profile_text: string | null; version: number }

async function loadStored(): Promise<StoredRow | null> {
  try {
    const { rows } = await pool.query<StoredRow>(
      `SELECT report, sections->'profile'->>'text' AS profile_text, version FROM seo_reports
       WHERE domain='juanandonlyplumber.com' AND status IN ('complete','partial') AND report IS NOT NULL
       ORDER BY version DESC LIMIT 1`)
    return rows[0] ?? null
  } catch {
    process.stdout.write('DB not reachable; using the fixture report.\n')
    return null
  } finally {
    await pool.end().catch(() => undefined)
  }
}

function fixtureReport(): SeoReportData {
  return { domain: 'juanandonlyplumber.com', businessName: 'Juan & Only Plumber', profile: parseProfile(PROFILE_TEXT) } as SeoReportData
}

const failures: string[] = []
const expect = (label: string, ok: boolean) => { if (!ok) failures.push(label); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${label}\n`) }

async function main(): Promise<void> {
  const stored = await loadStored()
  const report: SeoReportData = stored ? { ...stored.report } : fixtureReport()
  process.stdout.write(stored ? `source: stored DB report v${stored.version} (live path for the profile)\n` : 'source: FIXTURE (live path not exercised)\n')
  if (stored?.profile_text) report.profile = parseProfile(stored.profile_text)
  if (!report.reviews) {
    report.reviews = parseReviews(REVIEWS_TEXT)
    process.stdout.write('reviews: stored report predates get_business_reviews; attached rows parsed from a saved live answer\n')
  }
  const facts = profileFacts(report)
  ProfileFacts.parse(facts)
  process.stdout.write(`${JSON.stringify(facts, null, 1)}\n`)

  expect('name', facts.name?.value === 'Juan & Only Plumber' && facts.name.source === 'google')
  expect('address', facts.address?.value.line === '1834 Ferguson Ln unit 1000' && facts.address.value.city === 'Austin' && facts.address.value.postcode === '78754')
  expect('phone', facts.phone?.value === '(512) 222-7311')
  expect('rating 4.9', facts.rating?.value === 4.9)
  expect('reviewCount 490', facts.reviewCount?.value === 490)
  expect('hours', facts.hours.map(h => h.value).join('; ') === 'Mon-Sat 8am-5pm; Sun closed')
  expect('categories', facts.categories.map(c => c.value).join() === 'Plumber,Drainage service')
  expect('>= 3 reviews with author and text', facts.reviews.length >= 3 && facts.reviews.every(r => r.value.author && r.value.text))
  const authors = facts.reviews.map(r => r.value.author)
  expect('1-star, truncated and rival reviews dropped', !authors.some(a => ['A.J. Johnson', 'Synthetic Truncated', 'Synthetic Rival'].includes(a)))
  expect('review text verbatim', facts.reviews.some(r => r.value.text === 'Irving did a great job. Very nice to work with.'))
  process.exit(failures.length ? 1 : 0)
}

main()
