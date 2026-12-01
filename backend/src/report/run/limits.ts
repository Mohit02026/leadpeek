// The one limit on re-sending in the report pipeline: nothing is retried more than twice (three attempts in all), for any reason.
// A site with a lower limit of its own keeps it; attemptsFor() only ever lowers a number.
export const MAX_RETRIES = 2
export const MAX_ATTEMPTS = MAX_RETRIES + 1

export const attemptsFor = (retries: number): number => 1 + Math.max(0, Math.min(retries, MAX_RETRIES))

// An answer that asking again cannot change: OpenSEO refused the arguments, or the thing asked for does not exist.
const FINAL_MESSAGE = /input validation error|invalid arguments|expected string to have|too small: expected|too big: expected|\bnot found\b|unknown tool|not allowed in a report run/i

// `deterministic`: a 4xx the gateway sent (OpenSeoTransportError). `final`: the transport already decided not to send this again.
export function isDeterministicFailure(e: unknown): boolean {
  if (!(e instanceof Error)) return false
  return (e as { deterministic?: boolean }).deterministic === true || FINAL_MESSAGE.test(e.message)
}

const STOPPED = new Set(['CapExceeded', 'RunStopped', 'ForbiddenTool', 'ReplayMiss'])

// True when no later attempt at the same request can do better, so the caller stops instead of using its remaining attempts.
export function isFinalFailure(e: unknown): boolean {
  return e instanceof Error && (STOPPED.has(e.name) || (e as { final?: boolean }).final === true || isDeterministicFailure(e))
}

const REQUIRED_TEXT = new Set(['keyword', 'locationName', 'prompt', 'businessName', 'query', 'url', 'cid', 'auditId'])
const REQUIRED_LISTS = new Set(['keywords', 'queries'])

// The path of the first required string that is blank or required list that is empty, or null. The tool would answer such a call with a
// validation error, so it is never sent.
export function emptyRequiredArg(value: unknown, at = ''): string | null {
  if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) { const hit = emptyRequiredArg(v, `${at}.${i}`); if (hit) return hit }
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  for (const [k, v] of Object.entries(value)) {
    const path = at ? `${at}.${k}` : k
    if (typeof v === 'string' && REQUIRED_TEXT.has(k) && v.trim() === '') return path
    if (Array.isArray(v) && REQUIRED_LISTS.has(k) && v.length === 0) return path
    const hit = typeof v === 'object' ? emptyRequiredArg(v, path) : null
    if (hit) return hit
  }
  return null
}

// What a run has seen fail, per identical request. A request is refused (the stored error is thrown again, nothing is sent) once its failure
// is final, or once it has failed MAX_ATTEMPTS times: this is the run-wide ceiling behind every stage's own retry loop.
export class FailureLedger {
  private readonly seen = new Map<string, { error: unknown; count: number; final: boolean }>()

  note(key: string, error: unknown): void {
    const before = this.seen.get(key)
    this.seen.set(key, { error, count: (before?.count ?? 0) + 1, final: isFinalFailure(error) })
  }

  check(key: string): void {
    const s = this.seen.get(key)
    if (s && (s.final || s.count >= MAX_ATTEMPTS)) throw s.error
  }
}
