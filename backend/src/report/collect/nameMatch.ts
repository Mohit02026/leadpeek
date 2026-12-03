// Business-name comparison shared by the profile lookups. Google writes "Glow Med Spa" where an owner types
// "Glow MedSpa", and "Málaga" where a form says "Malaga", so words alone are too strict.

const STOP = new Set(['the', 'and', 'llc', 'inc'])
const MIN_SHARE = 0.6
const MIN_SQUASH = 6

export const fold = (s: string): string => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const nameWords = (s: string): string[] => fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w))

// Lower case, accents and punctuation removed, single spaces: the form names are compared in.
export const norm = (s: string): string => fold(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

// Letters and digits only, so word breaks do not matter.
export const squash = (s: string): string => fold(s).replace(/[^a-z0-9]+/g, '')

// Most of the name's words appear in the title, or one name contains the other once spaces are gone.
export function namesMatch(title: string, name: string): boolean {
  const want = nameWords(name)
  if (!want.length) return false
  const have = new Set(nameWords(title))
  if (want.filter(w => have.has(w)).length / want.length >= MIN_SHARE) return true
  const [a, b] = [squash(title), squash(want.join(' '))]
  return Math.min(a.length, b.length) >= MIN_SQUASH && (a.includes(b) || b.includes(a))
}
