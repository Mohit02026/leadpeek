import { createHash } from 'node:crypto'

// Deterministic tie-breaking. Two clients with equal inputs get different
// orders because the seed comes from the client's domain, and one client gets
// the same order on every run, so the replay cache stays valid.

export const seedOf = (domain: string): string => domain.trim().toLowerCase().replace(/^www\./, '')

// A stable 32-bit rank for one item under one seed.
export function seededRank(seed: string, id: string): number {
  return createHash('sha256').update(`${seed}\n${id}`).digest().readUInt32BE(0)
}

export const bySeed = (seed: string) => (a: string, b: string): number =>
  seededRank(seed, a) - seededRank(seed, b) || a.localeCompare(b)
