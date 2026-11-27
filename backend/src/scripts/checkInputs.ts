import { NOT_A_SITE_MESSAGE, normalizeUrl, notBusinessSite } from '../lib/publicUrl'
import { parseRunConfig } from '../report/run/config'
import { siteMismatchNote } from '../report/run/setup'

// Usage: npx tsx src/scripts/checkInputs.ts
// What may be typed in as the business website. A report run on gmail.com once audited Gmail, printed Gmail's backlinks as the client's
// and finished "complete"; nothing checked the address. These are the addresses that must be refused, the real sites that must still pass,
// and the case where the Google profile lists another site than the one the report runs on.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }

const REFUSED = [
  'gmail.com', 'https://gmail.com', 'https://www.gmail.com/', 'GMAIL.COM', 'http://mail.gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com',
  'https://www.facebook.com/enduringwellness', 'm.facebook.com/x', 'instagram.com/clinic', 'https://linkedin.com/company/x', 'linktr.ee/clinic', 'yelp.com/biz/x',
  'https://www.google.com/maps/place/x', 'https://maps.google.com', 'https://g.page/x', 'https://goo.gl/maps/abc', 'bit.ly/x', 'tiktok.com/@x',
]
const ALLOWED = [
  'juanandonlyplumber.com', 'https://www.glowmedspa.com', 'https://enduringfacialbodywellness.com/?utm_source=googlemaps', 'notgmail.com', 'gmail.com.au', 'mygmail.net',
  'https://sites.google.com/view/clinic', 'https://clinic.business.site', 'facebookcoffee.com', 'xray.com', 'https://clinic.wixsite.com/home', 'linkedinstitute.org',
]

for (const u of REFUSED) {
  const url = normalizeUrl(u)
  check(url !== null && notBusinessSite(url.hostname), `refused: ${u}`)
}
for (const u of ALLOWED) {
  const url = normalizeUrl(u)
  check(url !== null && !notBusinessSite(url.hostname), `allowed: ${u}`)
}

const cfg = (url: string): unknown => ({ company: { name: 'Enduring Facial and Body Wellness', url }, locations: [] })
check((() => { try { parseRunConfig(cfg('https://gmail.com')); return false } catch (e) { return e instanceof Error && e.message.includes(NOT_A_SITE_MESSAGE) } })(), 'a run config on gmail.com is rejected with the plain message')
check((() => { try { parseRunConfig(cfg('https://enduringfacialbodywellness.com')); return true } catch { return false } })(), 'a run config on the real site is accepted')

check(siteMismatchNote('enduringfacialbodywellness.com', ['https://enduringfacialbodywellness.com/?utm_source=googlemaps']) === null, 'no note when the profile lists the same site')
check(siteMismatchNote('enduringfacialbodywellness.com', ['https://www.enduringfacialbodywellness.com/']) === null, 'www and the bare domain are the same site')
check(siteMismatchNote('book.clinic.com', ['https://clinic.com/']) === null, 'a subdomain of the listed site is the same site')
check(siteMismatchNote('iglowus.com', []) === null, 'no note when the profile lists no website')
check(siteMismatchNote('iglowus.com', ['not a url']) === null, 'an unreadable listed address gives no note')
const note = siteMismatchNote('iglowus.com', ['https://www.iglowskins.com/'])
check(note !== null && note.includes('iglowskins.com') && note.includes('iglowus.com') && !note.includes('www.'), `a different listed site gives a note naming both (${note ?? 'none'})`)
check(siteMismatchNote('a.com', ['https://a.com/', 'https://b.com/']) === null, 'one matching location is enough')

process.stdout.write(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}\n` : '\nPASS all checks\n')
process.exit(fails.length ? 1 : 0)
