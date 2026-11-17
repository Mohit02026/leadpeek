import { EstimateRequest } from '../services/seoRunConfig'
import { resolveSector, sectorDiffers } from '../lib/sector'

// Usage: npx ts-node --transpile-only src/scripts/checkSector.ts
// Offline check of the optional business type: no database, no OpenSEO, no network.
// Exit 1 on any failed case.

let failed = 0
function expect<T>(name: string, got: T, want: T): void {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failed += 1
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`}\n`)
}

expect('estimate accepts a missing business type', EstimateRequest.safeParse({ url: 'https://example.com' }).success, true)
expect('estimate accepts a blank business type', EstimateRequest.safeParse({ url: 'https://example.com', businessType: '  ' }).success, true)
expect('estimate rejects a one-letter business type', EstimateRequest.safeParse({ url: 'https://example.com', businessType: 'x' }).success, false)

expect('typed sector is kept', resolveSector('Dentist', 'Medical spa', 'Clinic'), 'Dentist')
expect('blank sector takes the profile category', resolveSector('', 'Medical spa', 'Dentist'), 'Medical spa')
expect('blank sector with no profile takes the lead category', resolveSector('', null, 'Dentist'), 'Dentist')
expect('blank profile category falls to the lead category', resolveSector('', '  ', 'Dentist'), 'Dentist')
expect('nothing known gives the generic label', resolveSector('', null, null), 'Local business')
expect('whitespace only gives the generic label', resolveSector('   ', '', ''), 'Local business')

expect('hint off: sector shares a word', sectorDiffers('Hair salon', ['Hair removal service']), false)
expect('hint off: auto-filled sector is a category', sectorDiffers('Medical spa', ['Medical spa', 'Day spa']), false)
expect('hint off: no profile categories', sectorDiffers('Plumber', []), false)
expect('hint off: no word of 4+ letters to compare', sectorDiffers('Spa', ['Medical spa']), false)
expect('hint on: no shared word', sectorDiffers('Plumber', ['Medical spa', 'Day spa']), true)
expect('hint on: a 3-letter word does not count as shared', sectorDiffers('Spa clinic', ['Medical spa']), true)
expect('hint on: unrelated sector', sectorDiffers('Laser clinic', ['Medical spa']), true)

if (failed > 0) {
  process.stdout.write(`${failed} case(s) failed\n`)
  process.exit(1)
}
process.stdout.write('all sector cases passed\n')
