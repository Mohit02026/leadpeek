// Search terms read from a site's pages and a Google profile are not all services. These rules drop the ones that would spend paid
// searches on nothing: page furniture ("our story", "meet our team"), the business's own name, generic category fillers
// ("service establishment", "fishy business") and bare generic words ("cat", "home"). Terms the user typed never pass through here.

// Never part of a service name, wherever they sit in the term.
const FURNITURE = new Set(['html', 'htm', 'php', 'aspx', 'about', 'story', 'meet', 'blog', 'faq', 'faqs', 'gallery', 'reviews', 'review', 'testimonials', 'testimonial', 'careers', 'career', 'privacy', 'policy', 'policies'])
// Real service names contain these ("home inspection", "contact lenses"), so they drop a term only when nothing else is left in it.
const WEAK_FURNITURE = new Set(['home', 'contact', 'team', 'services', 'service', 'terms', 'menu', 'our', 'us', 'the', 'and', 'with', 'for'])
const FILLER = new Set(['service establishment', 'business', 'company', 'local business', 'organization', 'organisation', 'establishment', 'service', 'services', 'office'])
const FILLER_END = new Set(['business', 'establishment', 'organization', 'organisation'])
const BARE = new Set(['cat', 'dog', 'pet', 'pets', 'home', 'animal', 'animals', 'house', 'shop', 'store', 'local'])
// Page-furniture words a site names its pages with. A term made only of these is no service ("offer" from an /offers page), whatever its volume.
const GENERIC = new Set(['offer', 'offers', 'special', 'specials', 'contact', 'about', 'blog', 'team', 'reviews', 'testimonials', 'financing', 'gallery', 'book', 'appointment', 'consultation', 'sale', 'deal', 'deals', 'promo', 'promotions'])
// Words a page adds after the service's name ("breast augmentation results"). Not "recovery", "cost" or "surgery": people search those.
const PAGE_SUFFIXES = ['before and after', 'results', 'journey', 'profile', 'gallery', 'photos', 'pictures'].map(s => s.split(' '))
// Words that describe any business in a trade; they are not what makes a business name its own.
const COMMON = new Set(['animal', 'animals', 'clinic', 'clinics', 'hospital', 'veterinary', 'veterinarian', 'center', 'centre', 'group', 'company', 'services', 'service', 'care', 'health', 'medical', 'dental', 'family', 'local', 'professional', 'associates', 'solutions', 'east', 'west', 'north', 'south', 'central'])
const SERVICE_WORDS = new Set(['repair', 'repairs', 'install', 'installation', 'replacement', 'removal', 'cleaning', 'inspection', 'inspections', 'treatment', 'treatments', 'therapy', 'maintenance', 'restoration', 'remodel', 'remodeling', 'surgery', 'control', 'grooming', 'boarding', 'training', 'whitening', 'extraction', 'extractions'])
const MIN_NAME_CHARS = 6

export interface TermRules {
  // The business's own names: the typed or domain name and every Google profile title.
  names?: string[]
  // Longest term kept; longer ones are too specific to have a search volume.
  maxWords?: number
  // A Google category the business is listed under (a real trade can be short: spa, gym) rather than a name read from a page.
  listed?: boolean
}

// "Our Story", "Cat Services", "Grooming" -> the words a visitor would search; the same trimming normalizeService does.
export function coreWords(raw: string): string[] {
  const s = raw.toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(our|all|the)\s+/, '').replace(/\s+(services?|treatments?|procedures?|options?)$/, '')
  return s ? s.split(' ') : []
}

const trailingSuffixLength = (w: string[]): number => {
  const hit = PAGE_SUFFIXES.find(s => s.length <= w.length && s.every((x, i) => w[w.length - s.length + i] === x))
  return hit ? hit.length : 0
}

// "Breast Augmentation Results" -> "breast augmentation". A term with no suffix comes back as given; a term that is only a suffix comes back empty.
export function stripPageSuffix(raw: string): string {
  const original = coreWords(raw)
  let w = original
  for (let n = trailingSuffixLength(w); n > 0; n = trailingSuffixLength(w)) w = w.slice(0, -n)
  return w.length === original.length ? raw : w.join(' ')
}

const compact = (words: string[]): string => words.join('')

// "Bloomfield Pointe & Animal Clinic East" is the name and each part of it ("bloomfield pointe", "animal clinic east").
function nameForms(names: string[]): string[] {
  return names.flatMap(n => [n, ...n.split(/\s(?:&|and|-|–|—|\||\/)\s/i)])
    .map(n => compact(coreWords(n))).filter(f => f.length >= MIN_NAME_CHARS)
}

function brandTokens(names: string[]): Set<string> {
  return new Set(names.flatMap(n => coreWords(n)).filter(w => w.length >= 5 && !COMMON.has(w) && !SERVICE_WORDS.has(w)))
}

// The term is a name, starts one ("bloomfield pointe"), or holds one; or it carries a word only that business uses and no service word.
function isNameTerm(words: string[], names: string[]): boolean {
  const c = compact(words)
  if (nameForms(names).some(f => c === f || c.includes(f) || (c.length >= MIN_NAME_CHARS && f.startsWith(c)))) return true
  const brand = brandTokens(names)
  return words.some(w => brand.has(w)) && !words.some(w => SERVICE_WORDS.has(w))
}

// The reason a term must not be searched, or null when it may be.
export function junkReason(raw: string, rules: TermRules = {}): string | null {
  const w = coreWords(raw)
  const text = w.join(' ')
  if (!w.length) return 'empty'
  if (w.length === 1 && w[0].length <= 3 && !rules.listed) return 'a word of 3 letters or fewer'
  if (w.length === 1 && BARE.has(w[0])) return 'a generic word'
  if (w.every(x => GENERIC.has(x))) return 'a generic word'
  if (w.some(x => FURNITURE.has(x)) || w.every(x => FURNITURE.has(x) || WEAK_FURNITURE.has(x))) return 'a page heading'
  if (FILLER.has(text) || FILLER_END.has(w[w.length - 1])) return 'a generic category'
  if (rules.maxWords && w.length > rules.maxWords) return 'too specific'
  if (rules.names?.length && isNameTerm(w, rules.names)) return 'the business name'
  return null
}

export const keepTerms = (terms: string[], rules: TermRules = {}): string[] => terms.filter(t => junkReason(t, rules) === null)
