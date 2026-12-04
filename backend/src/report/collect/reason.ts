import { ZodError } from 'zod'
import { clientReason } from '../run/clientReason'

// A failure in words a reader of the report can follow. A rejected answer shape is a ZodError whose message is a JSON dump of the
// schema issues; that must never reach a page or a caveat.
// By name as well as by class: two copies of the library (a tool loading both builds) give errors that fail instanceof.
const isZodError = (e: unknown): boolean => e instanceof ZodError || (e instanceof Error && e.name === 'ZodError')

export function plainReason(e: unknown, max = 200): string {
  if (isZodError(e)) return 'the answer did not have the expected shape'
  // Every caller prints this in a report or caveat, so a raw engine error is swapped for a plain sentence here, once.
  return clientReason((e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').trim()).slice(0, max)
}
