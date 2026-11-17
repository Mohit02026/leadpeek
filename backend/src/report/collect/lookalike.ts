// What may count as a lookalike business name in an AI answer or a name list (bug 2, log BUGS).
// A person's first name or a bare brand word ("Juan" for "Juan & Only Plumber") is a mention of the
// client, not another business. Shared by the AI check (page 8) and the other-names collector (page 5).

const FILLER = new Set(['the', 'and', 'of', 'a', 'an'])
const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')
// One-word business names that carry their own suffix ("Glowmedspa", "Acmeplumbing"); a plain word does not.
const SUFFIX = /.{3,}(medspa|spa|clinic|plumbing|plumbers|llc|inc|company)$/

export const nameWords = (name: string): string[] => name.toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(w => w && !FILLER.has(w))

// The first meaningful word of any client name, alone and not in the known-name list.
export function isBareFirstWord(name: string, clientNames: readonly string[]): boolean {
  const w = nameWords(name)
  return w.length === 1 && clientNames.some(c => nameWords(c)[0] === w[0])
}

// Business name = two or more words, or one word with a business suffix, or a name an earlier collector
// saw as a business (SERP rows, door rows, profiles). A bare first word of the client never counts.
export function isBusinessName(name: string, clientNames: readonly string[], known: readonly string[] = []): boolean {
  if (isBareFirstWord(name, clientNames)) return false
  const w = nameWords(name)
  if (w.length >= 2) return true
  return w.length === 1 && (SUFFIX.test(w[0]) || known.some(k => compact(k) === compact(name)))
}
