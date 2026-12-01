// Is a search result a listing site (a directory, review platform, social network, news or blog roundup) rather than a
// business? Two tests, neither tied to one sector: the domain's own name is on a short list of sites that list or rank other
// businesses, or the page title has the shape of a roundup ("Top 10 vets in Pontiac", "Plumbers near me", "Directory of ...").
// A business whose own name holds "Best" or "Top" ("Best Plumbing Co") is not flagged: the superlative must come with a
// number, or lead a title that ends in "in <place>".

const STEMS: ReadonlySet<string> = new Set([
  // review, directory and lead-generation sites in every trade
  'yelp', 'mapquest', 'yellowpages', 'superpages', 'manta', 'bbb', 'angi', 'angieslist', 'homeadvisor', 'thumbtack', 'nextdoor',
  'tripadvisor', 'groupon', 'trustpilot', 'birdeye', 'threebestrated', 'expertise', 'porch', 'houzz', 'networx', 'buildzoom', 'bark',
  'foursquare', 'citysearch', 'cylex', 'hotfrog', 'merchantcircle', 'chamberofcommerce', 'consumeraffairs', 'sitejabber', 'glassdoor', 'indeed',
  // health and beauty
  'healthgrades', 'vitals', 'zocdoc', 'webmd', 'ratemds', 'doximity', 'realself', 'fresha', 'vagaro', 'booksy', 'styleseat',
  'carecredit', 'wellnessliving', 'practo', 'psychologytoday', 'campsite',
  // social networks, forums and video
  'facebook', 'instagram', 'tiktok', 'youtube', 'reddit', 'pinterest', 'linkedin', 'twitter', 'quora', 'tumblr',
  // news, magazines, encyclopaedias, blog platforms
  'usnews', 'forbes', 'wikipedia', 'nytimes', 'washingtonpost', 'cnn', 'yahoo', 'msn', 'buzzfeed', 'medium', 'substack', 'patch', 'blogspot',
  // med spa listing sites already seen in live runs
  'bestinhood', 'medspastandard', 'thecliniccompass', 'hairremovalnear', 'medspanear', 'medspascout', 'verityaesthetics', 'trustanalytica',
])
// One letter or two: only the site's own name counts ("x.com"), never a label deeper in some business's address.
const SHORT_STEMS: ReadonlySet<string> = new Set(['x'])

const SEPARATOR = /\s+[|\-–—·:]\s+/
// The first segment of a roundup title: "Best Vets in Pontiac, MI", "The 10 best med spas".
const SUPERLATIVE_IN_PLACE = /^(?:the\s+)?(?:top|best)\s+(?:\d+\s+)?.+?\s+in\s+\S/i
const NUMBERED = /^(?:the\s+)?(?:(?:top|best)\s+\d+|\d+\s+(?:best|top))\b/i
// A number then listicle wording ("8 Houston Med Spas That Gave Us the Glow-Up", "7 Places to Try"): a business that starts with a number ("24 Hour Plumbing") has none of these words.
const NUMBERED_LIST = /^\d{1,2}\s+.*\b(?:that|you|your|to|places|ways|reasons|spots|options|favorites|picks|ranked|worth|must|our)\b/i
const ROUNDUP_WORDS = /\bnear me\b|\bdirectory\b|\brankings?\b|\bcompar(?:e|ed|es|ison)\b|\breviews?\b|\blist of\b/i

export function isListingTitle(title: string | null | undefined): boolean {
  const t = (title ?? '').trim()
  if (!t) return false
  const head = t.split(SEPARATOR)[0] ?? t
  return NUMBERED.test(head) || NUMBERED_LIST.test(head) || SUPERLATIVE_IN_PLACE.test(head) || ROUNDUP_WORDS.test(t)
}

// Labels of the host without its public suffix: "health.usnews.com" -> ["health", "usnews"].
function labelsOf(domain: string): string[] {
  const parts = domain.toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split('.').filter(Boolean)
  return parts.slice(0, Math.max(1, parts.length - 1))
}

// A name that says what the site is: "contractorsranked", "medspareviews", "vetdirectory".
const LISTING_LABEL = /^.{4,}(?:ranked|rankings|reviews|directory|listings|compass)$/

export function isListingDomain(domain: string): boolean {
  const labels = labelsOf(domain)
  const site = labels[labels.length - 1] ?? ''
  return SHORT_STEMS.has(site) || labels.some(l => STEMS.has(l) || LISTING_LABEL.test(l))
}

export const isListingSite = (domain: string, title?: string | null): boolean => isListingDomain(domain) || isListingTitle(title)
