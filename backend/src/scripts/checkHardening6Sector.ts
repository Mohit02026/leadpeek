import { extractContent } from '../lib/siteContent'
import { hardFacts } from '../pitch/hardFacts'
import { schemaType } from '../pitch/build/jsonld'

// Usage: npx tsx src/scripts/checkHardening6Sector.ts   (run from backend/)
// Offline. The generation path must treat any sector alike: the schema.org type comes from the trade whatever its
// capitalisation, and a business name in the site's own JSON-LD is read for any local-business type, not a fixed list.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

function schemaTypes(): void {
  // What the table gave before must not change.
  const before: Array<[string, string]> = [
    ['electrician', 'Electrician'], ['plumber', 'Plumber'], ['painter', 'HousePainter'], ['chiropractor', 'Chiropractor'],
    ['spa', 'DaySpa'], ['massage', 'HealthAndBeautyBusiness'], ['photographer', 'ProfessionalService'], ['event-planner', 'ProfessionalService'],
  ]
  for (const [trade, type] of before) check(schemaType(trade) === type, `"${trade}" still maps to ${type}`, schemaType(trade))
  const cases: Array<[string, string]> = [
    ['Plumber', 'Plumber'], ['  PLUMBER ', 'Plumber'], ['Electrician', 'Electrician'], ['Spa', 'DaySpa'], ['Day spa', 'DaySpa'],
    ['Dentist', 'Dentist'], ['Dental clinic', 'Dentist'], ['Veterinarian', 'VeterinaryCare'], ['Veterinary hospital', 'VeterinaryCare'],
    ['HVAC contractor', 'HVACBusiness'], ['Roofer', 'RoofingContractor'], ['Roofing contractor', 'RoofingContractor'], ['Med spa', 'HealthAndBeautyBusiness'],
    ['Nail salon', 'NailSalon'], ['Hair salon', 'HairSalon'], ['Lawyer', 'LegalService'], ['Locksmith', 'Locksmith'], ['Pregnancy massage', 'HealthAndBeautyBusiness'],
    ['Painting contractor', 'HousePainter'], ['Event planner', 'ProfessionalService'], ['Auto repair shop', 'AutoRepair'],
  ]
  for (const [trade, type] of cases) check(schemaType(trade) === type, `"${trade}" maps to ${type}`, schemaType(trade))
  for (const t of ['Wholesaler', 'local business', '', 'Distributor']) check(schemaType(t) === 'LocalBusiness', `"${t}" has no better type and stays LocalBusiness`, schemaType(t))
}

const page = (ld: unknown, head = ''): string =>
  `<html><head><title>x</title>${head}<script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><h1>Home</h1><p>Call (555) 123-4567</p></body></html>`

const nameFromHard = (type: string | string[]): string | null =>
  hardFacts([{ url: 'https://example.test/', html: page({ '@context': 'https://schema.org', '@type': type, name: 'Rose Corner', telephone: '(555) 123-4567' }) }]).name?.value ?? null

const nameFromContent = (type: string): string | null =>
  extractContent(page({ '@context': 'https://schema.org', '@type': type, name: 'Rose Corner', telephone: '(555) 123-4567' }), 'https://example.test/').name

function names(): void {
  const types = ['Dentist', 'VeterinaryCare', 'Locksmith', 'Florist', 'Bakery', 'LegalService', 'AccountingService', 'TattooParlor', 'HealthClub',
    'ChildCare', 'Pharmacy', 'MedicalBusiness', 'HVACBusiness', 'DaySpa', 'HairSalon', 'NailSalon', 'AutoRepair', 'RoofingContractor', 'Optician',
    'MovingCompany', 'InsuranceAgency', 'FinancialService', 'DryCleaningOrLaundry', 'Hotel', 'Notary', 'Library', 'EmploymentAgency', 'TravelAgency']
  for (const t of types) {
    check(nameFromHard(t) === 'Rose Corner', `hardFacts reads the name from a ${t} node`, String(nameFromHard(t)))
    check(nameFromContent(t) === 'Rose Corner', `siteContent reads the name from a ${t} node`, String(nameFromContent(t)))
  }
  check(nameFromHard(['Thing', 'Florist']) === 'Rose Corner', 'a node with several types is read when one of them is a local business')
  // Nodes that are not the business must never supply its name.
  for (const t of ['Person', 'Offer', 'Service', 'WebSite', 'Brand', 'Product', 'Event']) {
    check(nameFromHard(t) === null, `hardFacts does not take the name from a ${t} node`, String(nameFromHard(t)))
  }
}

function main(): number {
  schemaTypes()
  names()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

try { process.exit(main()) } catch (e) { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) }
