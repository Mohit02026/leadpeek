// Sector taxonomy for the reference selector. A reference has a sector (what the site itself
// is: wellness, clinical, hospitality ...) and suits the client trades of that sector. A client
// trade maps to its sector the same way. Same sector = in-trade; anything else = outside the
// trade, which the picks must include at least once. Keywords match whole words, case-insensitive.

export interface Sector { id: string; keywords: RegExp; trades: readonly string[]; moods: readonly string[] }

export const SECTORS: readonly Sector[] = [
  { id: 'wellness', keywords: /\b(spa|spas|massage|facial|skin ?care|skincare|wellness|sauna|yoga|pilates|beauty|cosmetic|salon|hair|nails?|aesthetic|aesthetics|derm\w*|med ?spa|retreat)\b/i,
    trades: ['spa', 'massage', 'salon', 'beauty', 'wellness', 'yoga', 'esthetician', 'medspa'], moods: ['calm', 'luxurious', 'editorial', 'warm'] },
  { id: 'clinical', keywords: /\b(dental|dentist|orthodont\w*|chiropract\w*|physio\w*|physical therapy|medical|health|doctor|therap\w*|clinic|hospital|vet|veterinar\w*)\b/i,
    trades: ['chiropractor', 'dentist', 'physio', 'clinic', 'veterinarian', 'therapist', 'doctor'], moods: ['calm', 'clinical', 'warm', 'honest'] },
  { id: 'hospitality', keywords: /\b(hotel|hotels|resort|restaurant|cafe|coffee|bar|bistro|food|bakery|catering|inn|stay|dining|kitchen|brewery|winery)\b/i,
    trades: ['restaurant', 'cafe', 'hotel', 'caterer', 'bakery', 'bar'], moods: ['warm', 'editorial', 'playful', 'luxurious'] },
  { id: 'home-trades', keywords: /\b(plumb\w*|electric\w*|hvac|roof\w*|paint\w*|construction|carpent\w*|landscap\w*|clean\w*|renovat\w*|contractor|builders?|pool|fence|garage|remodel\w*|flooring)\b/i,
    trades: ['plumber', 'electrician', 'painter', 'roofer', 'landscaper', 'cleaner', 'contractor', 'hvac', 'builder', 'carpenter'], moods: ['honest', 'bold', 'minimal', 'technical'] },
  { id: 'professional', keywords: /\b(law|lawyer|attorney|legal|account\w*|consult\w*|financ\w*|insurance|realtor|real estate|advisor|advisory|firm)\b/i,
    trades: ['lawyer', 'accountant', 'consultant', 'real-estate', 'insurance', 'advisor'], moods: ['minimal', 'honest', 'editorial'] },
  { id: 'creative', keywords: /\b(photograph\w*|architect\w*|interiors?|gallery|film|events?|wedding\w*|florist|flowers)\b/i,
    trades: ['photographer', 'event-planner', 'architect', 'interior-designer', 'florist', 'videographer'], moods: ['editorial', 'minimal', 'playful'] },
  { id: 'fitness', keywords: /\b(fitness|gym|crossfit|training|sport|sports|climb\w*|athletic)\b/i,
    trades: ['gym', 'personal-trainer', 'fitness', 'martial-arts'], moods: ['bold', 'energetic', 'honest'] },
]

export const GENERAL = 'general'

const slugWords = (s: string): string => s.toLowerCase().replace(/[-_]+/g, ' ')

export function sectorOfTrade(trade: string): string {
  const t = trade.toLowerCase()
  const hit = SECTORS.find(s => s.trades.includes(t)) ?? SECTORS.find(s => s.keywords.test(slugWords(t)))
  return hit?.id ?? GENERAL
}

// The sector of a reference site from its title, domain and gallery tags. The first sector that
// matches wins, in the order above (wellness before creative, so "beauty studio" is wellness).
export function sectorOfText(text: string): string {
  return SECTORS.find(s => s.keywords.test(text))?.id ?? GENERAL
}

export const tradesOfSector = (sector: string): readonly string[] => SECTORS.find(s => s.id === sector)?.trades ?? []

export function moodsOfTrade(trade: string): readonly string[] {
  return SECTORS.find(s => s.id === sectorOfTrade(trade))?.moods ?? []
}
