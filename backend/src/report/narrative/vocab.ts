// Trade vocabulary. Each family lists words that only make sense for one kind of business, and the signals that show the client is
// that kind of business. The writer (model or template) may use a family's word only when the client's own data shows one of the
// family's signals, or uses that exact word. So a plumber's report never talks about treatments, a restaurant's never about patients,
// and a med spa's still can. Words and signals are lowercase stems; a trailing "s" or "es" is matched automatically.
// To cover a new kind of business, add a family. To cover more of an existing one, add to its lists; nothing else changes.

export interface Family { label: string; words: string[]; signals: string[] }

export const FAMILIES: Family[] = [
  {
    label: 'a clinic, spa or similar practice',
    words: [
      'treatment', 'patient', 'procedure', 'consultation', 'clinician', 'practitioner', 'physician', 'doctor', 'nurse', 'injector', 'injectable',
      'botox', 'filler', 'laser', 'facial', 'peel', 'microneedling', 'skincare', 'aesthetic', 'cosmetic', 'dermal', 'dermatology', 'dermatologist',
      'medspa', 'med spa', 'therapy', 'therapist', 'diagnosis', 'prescription', 'symptom', 'surgery', 'surgeon', 'orthodontic', 'braces',
      'whitening', 'implant', 'hygienist', 'chiropractor', 'massage', 'acupuncture', 'rehab', 'rehabilitation',
    ],
    signals: [
      'spa', 'clinic', 'medical', 'medicine', 'aesthetic', 'dental', 'dentist', 'orthodont', 'doctor', 'physician', 'health', 'therapy', 'therapist',
      'skin', 'derma', 'salon', 'wellness', 'care', 'chiropract', 'physio', 'massage', 'acupunct', 'optom', 'vision', 'veterinar', 'hospital',
      'surgery', 'surgeon', 'beauty', 'cosmetic', 'laser', 'botox', 'injectable', 'rehab', 'nurse', 'treatment', 'patient',
    ],
  },
  {
    label: 'a restaurant, cafe or other food business',
    words: ['menu', 'dish', 'dining', 'diner', 'reservation', 'chef', 'cuisine', 'brunch', 'takeout', 'appetizer', 'entree', 'cocktail', 'happy hour', 'tasting'],
    signals: [
      'restaurant', 'cafe', 'café', 'coffee', 'bar', 'grill', 'grille', 'pizza', 'pizzeria', 'kitchen', 'bistro', 'bakery', 'eatery', 'food', 'tavern',
      'pub', 'brewery', 'diner', 'steakhouse', 'sushi', 'taco', 'burger', 'bbq', 'catering', 'deli', 'cantina', 'noodle', 'ramen', 'dining', 'menu',
    ],
  },
  {
    label: 'a home-service or building trade',
    words: ['plumber', 'plumbing', 'electrician', 'electrical', 'roofer', 'roofing', 'hvac', 'furnace', 'drain', 'water heater', 'contractor', 'remodel', 'handyman', 'call-out', 'callout', 'job site'],
    signals: [
      'plumb', 'electric', 'roof', 'hvac', 'heating', 'cooling', 'air conditioning', 'contractor', 'remodel', 'construction', 'handyman', 'landscap',
      'lawn', 'paving', 'concrete', 'fence', 'flooring', 'painting', 'pest', 'locksmith', 'mover', 'moving', 'garage', 'septic', 'siding', 'gutter',
      'window', 'cleaning', 'junk', 'plumber', 'contractor',
    ],
  },
  {
    label: 'a law firm or legal practice',
    words: ['attorney', 'lawyer', 'legal', 'litigation', 'verdict', 'settlement', 'lawsuit', 'counsel', 'paralegal', 'defendant', 'plaintiff'],
    signals: ['law', 'attorney', 'lawyer', 'legal', 'esq', 'injury', 'litigation', 'counsel', 'paralegal', 'notary'],
  },
  {
    label: 'a gym or fitness studio',
    words: ['gym', 'workout', 'trainer', 'personal training', 'membership'],
    signals: ['gym', 'fitness', 'yoga', 'pilates', 'crossfit', 'training', 'boxing', 'martial', 'cycling', 'barre', 'workout', 'trainer'],
  },
  {
    label: 'an auto business',
    words: ['vehicle', 'mechanic', 'oil change', 'tire', 'brake', 'collision', 'dealership', 'transmission'],
    signals: ['auto', 'car', 'tire', 'brake', 'mechanic', 'motor', 'collision', 'dealership', 'garage', 'truck', 'detail', 'vehicle'],
  },
  {
    label: 'a real estate or mortgage business',
    words: ['realtor', 'buyer', 'seller', 'mortgage', 'escrow', 'open house'],
    signals: ['realty', 'real estate', 'realtor', 'properties', 'homes', 'broker', 'mortgage', 'title', 'escrow'],
  },
  {
    label: 'a pet business',
    words: ['pet', 'groom', 'grooming', 'kennel', 'boarding', 'puppy', 'kitten'],
    signals: ['pet', 'vet', 'veterinar', 'animal', 'dog', 'cat', 'groom', 'kennel', 'paws'],
  },
  {
    label: 'a school, tutor or childcare business',
    words: ['student', 'tutor', 'curriculum', 'enrollment', 'classroom', 'tuition'],
    signals: ['school', 'academy', 'tutor', 'learning', 'preschool', 'daycare', 'childcare', 'education', 'college', 'montessori'],
  },
]

const esc = (s: string): string => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')
// "treatment" matches treatment and treatments; "water heater" matches water heaters. A signal matches inside a longer word ("plumb"
// inside "plumbing"), a vocabulary word only as a whole word.
const alt = (words: string[]): string => words.map(esc).join('|')
export const wordRe = (words: string[], flags = 'gi'): RegExp => new RegExp(`\\b(${alt(words)})(?:s|es)?\\b`, flags)

// words: global, for matchAll. signals: not global (test() on a global regex keeps state), and a substring match.
export interface CompiledFamily { label: string; words: RegExp; signals: RegExp }
export const COMPILED: CompiledFamily[] = FAMILIES.map(f => ({ label: f.label, words: wordRe(f.words), signals: new RegExp(`(${alt(f.signals)})`, 'i') }))

// Every vocabulary word and signal of every family, for tests that build a business with none of them (signals as substrings).
export const ALL_VOCAB = new RegExp(`${wordRe(FAMILIES.flatMap(f => f.words), '').source}|(${alt([...new Set(FAMILIES.flatMap(f => f.signals))])})`, 'gi')
