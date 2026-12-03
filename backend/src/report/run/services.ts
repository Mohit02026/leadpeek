import { discover } from '../collect/website/discover'
import { makeGetter } from '../collect/website/http'
import type { Getter } from '../collect/website/http'
import { keepTerms, stripPageSuffix } from '../collect/termFilter'

// Default service list when the config gives none (no AI): the Google profile
// categories (primary ones are handled by collectTreatments as head terms; the
// extra categories join here) and service pages named in the site's sitemap.
// A page counts when its path is /<service folder>/<name>/ or a short top-level
// /<name>/ slug; the name is the slug as words. collectTreatments then drops
// navigation words and phrases with no search volume, so a stray slug costs one
// keyword in a call that is made anyway, not a wrong search.

const SERVICE_FOLDERS = new Set(['service', 'services', 'treatment', 'treatments', 'procedure', 'procedures', 'what-we-do', 'offerings', 'solutions', 'our-services', 'specialties'])
const SKIP_SEGMENTS = /^(blog|news|category|tag|author|page|wp-[a-z]+|feed|thank-you|thanks|home|sample-page|hello-world|privacy|disclaimer|accessibility|locations?|contact(-us)?|about(-us)?|team|careers?|reviews?|testimonials?|gallery|faqs?|privacy-policy|terms|sitemap|book(-now|ing)?|shop|cart|checkout|my-account|service-areas?|areas?-we-serve|coupons?|specials?|financing|promotions?|resources?|portfolio|projects?|press|media|videos?|pricing|login|search|request-a-quote)$/i
// A word anywhere in the slug that marks a thank-you page, a navigation page or a blog post ("spring plumbing prep",
// "water heater summer guests tips", "hidden water leak signs"). One such word and the slug is not a service.
const NOT_A_SERVICE = new Set([
  'thank', 'thanks', 'thankyou', 'confirmation', 'submitted', 'success', 'privacy', 'terms', 'policy', 'login', 'sitemap', 'contact', 'about', 'careers', 'areas',
  'prep', 'tips', 'tip', 'checklist', 'guide', 'guides', 'ideas', 'ways', 'signs', 'common', 'mistakes', 'facts', 'myths', 'issues',
  'how', 'why', 'what', 'when', 'vs', 'best', 'top', 'new', 'update', 'updates', 'summer', 'winter', 'spring', 'fall', 'autumn',
  'holiday', 'holidays', 'guests', 'season', 'seasonal', 'year', 'eco', 'friendly', 'hidden', 'fix', 'avoid', 'prevent', 'benefits', 'reasons', 'things', 'solutions',
])
// Marketing words in a service page's slug that are not part of the treatment name ("expert drain cleaning").
const FLUFF = new Set(['expert', 'experts', 'affordable', 'professional', 'local', 'trusted', 'reliable'])
const SERVICE_WORDS = new Set(['repair', 'repairs', 'install', 'installation', 'replacement', 'removal', 'cleaning', 'inspection', 'inspections', 'treatment', 'treatments', 'service', 'services', 'therapy', 'maintenance', 'restoration', 'remodel', 'remodeling'])
const MAX_NAMES = 16

// A stray "%" or a Latin-1 escape in a path ("/50%-off-laser/", "/caf%E9/") must not take the whole plan down: the raw segment is kept.
const decode = (seg: string): string => { try { return decodeURIComponent(seg) } catch { return seg } }

const words = (slug: string): string[] => slug.toLowerCase().split('-').filter(Boolean)
const stem = (w: string): string => (w.length >= 5 ? w.slice(0, 5) : w)

const stripPlaces = (parts: string[], places: Set<string>): string[] => parts.filter(w => !places.has(w) && !FLUFF.has(w))

// A site with page files (/services.html, /contact.php) names a page "services" or "contact" like any other; the extension is not a word.
// "index" and "default" are the folder's own page, not a page name.
const dropFileExtension = (seg: string): string => seg.replace(/\.(?:s?html?|php\d?|aspx?|jsp|cfm)$/i, '').replace(/^(?:index|default)$/i, '')

const pathSegments = (u: string): string[] => {
  try { return new URL(u).pathname.split('/').filter(Boolean).map(decode).map(dropFileExtension).filter(Boolean) } catch { return [] }
}

// Tier 0 = a page inside a service folder. Tier 1 = a short top-level slug that names a service (a service word,
// or a word of one of the Google profile categories). Tier 2 = any other short, clean top-level slug.
// Thank-you, navigation and blog-style slugs are skipped in every tier.
export function serviceNamesFromUrls(urls: string[], cities: string[], categories: string[] = []): string[] {
  const places = new Set(['tx', ...cities.flatMap(c => c.toLowerCase().split(/\s+/))])
  const catStems = new Set(categories.flatMap(c => words(c.toLowerCase().replace(/\s+/g, '-')).filter(w => w.length >= 4).map(stem)))
  const tiers: string[][] = [[], [], []]
  for (const u of urls) {
    const segs = pathSegments(u)
    if (!segs.length || segs.some(s => SKIP_SEGMENTS.test(s))) continue
    const folder = segs.length === 2 && SERVICE_FOLDERS.has(segs[0].toLowerCase())
    const flat = segs.length === 1
    const all = words(segs[segs.length - 1])
    if ((!folder && !flat) || all.some(w => NOT_A_SERVICE.has(w))) continue
    // Counted after city and marketing words are gone; a long flat slug is usually a blog post.
    const parts = stripPlaces(all, places)
    if (parts.length < 1 || parts.length > (folder ? 5 : 4)) continue
    const named = parts.some(w => SERVICE_WORDS.has(w) || catStems.has(stem(w)))
    tiers[folder ? 0 : named ? 1 : 2].push(parts.join(' '))
  }
  return [...new Set(tiers.flat())].slice(0, MAX_NAMES)
}

// A site that cannot be read is a warning, never an empty plan: the profile categories still make a list.
async function namesFromSite(siteUrl: string, categories: string[][], cities: string[], get: Getter, warnings: string[]): Promise<string[]> {
  try {
    const found = await discover(siteUrl, get, 200)
    if (found.ok) return serviceNamesFromUrls(found.urls, cities, categories.flat())
    warnings.push(`service pages could not be read from the site (${found.reason}); only Google profile categories were used`)
  } catch (e) {
    warnings.push(`service pages could not be read from the site (${e instanceof Error ? e.message : 'unknown error'}); only Google profile categories were used`)
  }
  return []
}

export interface ServiceSources { services: string[]; fromSite: number; fromProfiles: number; warnings: string[] }

// Longest service name read from a page: a longer one ("fracture repair bone plating") is too specific to have a search volume.
const MAX_SITE_WORDS = 3

// Page headings, the business's own name, generic fillers and bare generic words are not services. A page name is also held to
// MAX_SITE_WORDS and to the business name; a Google category is a service the business listed itself, so only the generic rules apply.
// A page-name suffix ("results", "gallery") is cut first, so "rhinoplasty profile" and "rhinoplasty" collapse to one name.
// Order is kept: the site's names first, then the profile's extra categories.
export function combineServices(fromSite: string[], fromProfiles: string[], names: string[], nearTown: (term: string) => boolean = () => false): string[] {
  // A page named after a neighbouring town ("gilbert med spa") is where the business works, not a service.
  const site = keepTerms(fromSite.map(stripPageSuffix), { names, maxWords: MAX_SITE_WORDS }).filter(t => !nearTown(t))
  return [...new Set([...site, ...keepTerms(fromProfiles, { listed: true })])]
}

// categories: every Google category of every location, primary first. names: what the business is called (typed name and profile titles).
export async function deriveServices(siteUrl: string, categories: string[][], cities: string[], get: Getter = makeGetter(), names: string[] = [], nearTown?: (term: string) => boolean): Promise<ServiceSources> {
  const warnings: string[] = []
  const fromProfiles = categories.flatMap(c => c.slice(1))
  const fromSite = await namesFromSite(siteUrl, categories, cities, get, warnings)
  const services = combineServices(fromSite, fromProfiles, names, nearTown)
  return { services, fromSite: fromSite.length, fromProfiles: fromProfiles.length, warnings }
}
