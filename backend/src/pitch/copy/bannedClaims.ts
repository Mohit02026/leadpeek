// Claims a page must not make unless Facts already says the same thing. Each
// entry carries the one-line reason. A claim quoted verbatim from Facts
// (tagline, licence, service names, review text) is removed from the text
// before this list runs, so only invented wording is matched.

// 'license': allowed when Facts has a licence on record (licensed, certified).
// 'phrase': allowed when the same figure or phrase is in Facts tagline or quotes.
export interface BannedClaim { id: string; re: RegExp; why: string; gate?: 'license' | 'phrase' }

const NUM = '\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety'

export const BANNED_CLAIMS: readonly BannedClaim[] = [
  { id: 'licensed', re: /\blicen[sc]ed\b/gi, gate: 'license', why: 'A licence is a checkable credential; only the Facts licence field can back it.' },
  { id: 'bonded', re: /\bbonded\b/gi, why: 'Bonding is a legal status that no source gives us.' },
  { id: 'insured', re: /\binsured\b/gi, why: 'Insurance cover is a legal status that no source gives us.' },
  { id: 'guarantee', re: /\bguarantee(?:d|s)?\b|\bmoney[- ]back\b/gi, why: 'A guarantee is a promise the business has not made to us.' },
  { id: 'warranty', re: /\bwarrant(?:y|ies)\b/gi, why: 'Warranty terms are a contract; we do not know them.' },
  { id: 'round-the-clock', re: /\b24\s*\/\s*7\b|\b24-7\b|\b24[- ]?(?:hours?|hrs?)\b|\btwenty[- ]four\b|\baround[- ]the[- ]clock\b|\bround[- ]the[- ]clock\b/gi, why: 'Opening hours must match the hours in Facts; 24/7 is the most common invented claim.' },
  { id: 'best', re: /\bbest\b/gi, why: 'A superlative nobody has measured.' },
  { id: 'number-one', re: /\bnumber\s+(?:one|1)\b|#\s?1\b|\bno\.\s?1\b/gi, why: 'A ranking nobody has measured.' },
  { id: 'top-rated', re: /\btop[- ](?:rated|ranked)\b|\bhighest[- ]rated\b/gi, why: 'A rating claim; only the Facts rating and count are real.' },
  { id: 'award-winning', re: /\baward[- ]winning\b|\bwon\s+awards?\b/gi, why: 'Awards are fabricated stats unless named in Facts.' },
  { id: 'certified', re: /\bcertified\b|\bcertifications?\b/gi, gate: 'license', why: 'A certification is a checkable credential; only the Facts licence field can back it.' },
  { id: 'years', re: new RegExp(`\\b(?:over|more than|nearly|almost|about)?\\s*(?:${NUM})\\+?[- ]?(?:years?|yrs?|decades?)\\b`, 'gi'), gate: 'phrase', why: 'Years in business is invented unless the tagline states the same figure.' },
  { id: 'since-year', re: /\b(?:since|est\.?|established|founded)\s+(?:in\s+)?(?:19|20)\d{2}\b/gi, gate: 'phrase', why: 'A founding year is invented unless the tagline states it.' },
  { id: 'decades', re: /\bdecades?\b|\b(?:for|in)\s+years\b|\byears\s+of\s+(?:experience|service|expertise)\b|\bgenerations?\b/gi, gate: 'phrase', why: 'Vague longevity claims need the same words in the tagline.' },
  { id: 'family-owned', re: /\b(?:family|locally)[- ](?:owned|operated|run)\b/gi, gate: 'phrase', why: 'Ownership is a fact about the business we have not been told.' },
  { id: 'free-estimate', re: /\bfree\s+(?:estimates?|quotes?|consultations?|inspections?|assessments?)\b/gi, gate: 'phrase', why: 'A price promise the business has not made to us; allowed only when Facts says it.' },
  { id: 'lowest-price', re: /\b(?:lowest|unbeatable|best)\s+(?:price|prices|pricing|rates?)\b|\bcheapest\b|\bprice[- ]match\b/gi, why: 'A price claim nobody has checked.' },
  { id: 'hundred-percent', re: /\b100\s?%|\b100\s+percent\b|\bone hundred percent\b/gi, why: 'An absolute stat nobody has measured.' },
  { id: 'trusted-by', re: /\btrusted\s+by\b/gi, why: 'Implies a client list we do not have.' },
  { id: 'superlative', re: /\b(?:premier|finest|unmatched|unrivou?led|unparalleled|second to none|world[- ]class|top[- ]notch)\b/gi, why: 'Puffery that could sit on any competitor page.' },
  { id: 'satisfaction', re: /\bsatisf(?:action|ied)\b/gi, why: 'A satisfaction claim is an unmeasured stat.' },
  { id: 'same-day', re: /\b(?:same|next)[- ]day\b/gi, why: 'A response-time promise the business has not made to us.' },
]

export interface ClaimContext { hasLicense: boolean; claimText: string }
export interface ClaimHit { id: string; text: string; why: string }

const norm = (s: string): string => s.toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim()
const QUALIFIER = /^(?:over|more than|nearly|almost|about)\s+/

function allowed(claim: BannedClaim, hit: string, ctx: ClaimContext): boolean {
  if (claim.gate === 'license') return ctx.hasLicense
  if (claim.gate === 'phrase') return ctx.claimText.includes(norm(hit).replace(QUALIFIER, ''))
  return false
}

export function findBannedClaims(text: string, ctx: ClaimContext): ClaimHit[] {
  const hits: ClaimHit[] = []
  for (const claim of BANNED_CLAIMS) {
    for (const m of text.matchAll(claim.re)) {
      const hit = m[0].trim()
      if (!allowed(claim, hit, ctx)) hits.push({ id: claim.id, text: hit, why: claim.why })
    }
  }
  return hits
}
