import fs from 'node:fs'
import path from 'node:path'
import { Teardown } from '../types'
import { loadReferences } from '../director/library'

// The full reference library: the hand-written teardowns plus the code-derived ones.
// Code-derived teardowns live in references-auto/ next to the hand ones (AUTO_REFS_DIR overrides).

export const AUTO_REFERENCE_DIR = process.env.AUTO_REFS_DIR ?? path.resolve(__dirname, '../references-auto')

export function loadAutoReferences(dir: string = AUTO_REFERENCE_DIR): Teardown[] {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => Teardown.parse(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))))
}

export function loadLibrary(autoDir: string = AUTO_REFERENCE_DIR): Teardown[] {
  const hand = loadReferences()
  const ids = new Set(hand.map(t => t.id))
  return [...hand, ...loadAutoReferences(autoDir).filter(t => !ids.has(t.id))]
}
