// What may count as a lookalike business name in an AI answer or a name list (bug 2, log BUGS).
// A person's first name or a bare brand word ("Juan" for "Juan & Only Plumber") is a mention of the
// client, not another business. Shared by the AI check (page 8) and the other-names collector (page 5).
// Which words are generic comes from the business's own categories and services (tradeWords.ts), not a fixed list.

import { DEFAULT_VOCAB, distinctWords, wordsOf, type NameVocab } from './tradeWords'

const FILLER = new Set(['the', 'and', 'of', 'a', 'an'])
const MIN_STEM = 3
const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export const nameWords = (name: string): string[] => name.toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(w => w && !FILLER.has(w))

// One-word business names that carry their own suffix ("Glowmedspa", "Acmeplumbing"); a plain word does not.
const hasSuffix = (word: string, vocab: NameVocab): boolean => vocab.longWords().some(s => word.length >= s.length + MIN_STEM && word.endsWith(s))

// The first meaningful word of any client name, alone and not in the known-name list.
export function isBareFirstWord(name: string, clientNames: readonly string[]): boolean {
  const w = nameWords(name)
  return w.length === 1 && clientNames.some(c => nameWords(c)[0] === w[0])
}

// Business name = two or more words, or one word with a business suffix, or a name an earlier collector
// saw as a business (SERP rows, door rows, profiles). A bare first word of the client never counts, nor a plain place name.
export function isBusinessName(name: string, clientNames: readonly string[], known: readonly string[] = [], vocab: NameVocab = DEFAULT_VOCAB): boolean {
  if (isBareFirstWord(name, clientNames) || vocab.isPlaceName(name)) return false
  const w = nameWords(name)
  if (w.length >= 2) return true
  return w.length === 1 && (hasSuffix(w[0], vocab) || known.some(k => compact(k) === compact(name)))
}

// The words of a name that can identify the business: local place words are cut unless nothing else is left.
export const identityWords = (name: string, vocab: NameVocab): string[] => distinctWords(wordsOf(name).filter(w => w.length >= MIN_STEM && !FILLER.has(w)), vocab)

// The first identity word of a name equals the first of one of the client's names ("Glow Medical Aesthetics" vs "Glow MedSpa").
// "Bloomfield Open Hunt" does not share a brand with "Bloomfield Pointe Animal Clinic": Bloomfield is the place.
export function sharesBrandWord(name: string, clientNames: readonly string[], vocab: NameVocab = DEFAULT_VOCAB): boolean {
  const lead = identityWords(name, vocab)[0]
  return lead !== undefined && clientNames.some(c => identityWords(c, vocab)[0] === lead)
}
