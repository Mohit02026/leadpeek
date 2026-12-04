import { CapExceeded } from './session'
import { gone } from './types'
import type { Note, Page, Progress, StageName, StageState } from './types'
import type { Unavailable } from '../types'
import { plainReason } from '../collect/reason'
import { clientReason } from './clientReason'

// Runs one stage and turns any failure into an `unavailable` section with an honest
// reason. A failed stage never aborts the report; the cap is reported by name.

export class Notes {
  readonly list: Note[] = []
  readonly warnings: string[] = []
  add(page: Page, text: string): void { this.list.push({ page, text }); this.warnings.push(`p${page}: ${text}`) }
  log(text: string): void { this.warnings.push(text) }
  // A collector's own warning (a row it had to drop). Shown on the page as one summarising caveat.
  readonly dropped = new Map<Page, string[]>()
  warn(page: Page, message: string): void { this.dropped.set(page, [...(this.dropped.get(page) ?? []), message]); this.warnings.push(`p${page}: ${message}`) }
}

export const reasonOf = (e: unknown): string => {
  if (e instanceof CapExceeded) return `The call cap (${e.cap}) was reached before this could be collected.`
  const msg = clientReason(plainReason(e, 400))
  return `It could not be collected (${msg.replace(/\s+/g, ' ').slice(0, 160)}).`
}

export interface Runner {
  emit(stage: StageName, state: StageState, detail?: string): void
  section<T extends { status: string }>(stage: StageName, fn: () => Promise<T | Unavailable>): Promise<T | Unavailable>
}

// A step that is not a stage of its own (it builds a section from answers already collected). A throw there must cost that
// section only, never the answers the other stages paid for.
export function sectionOf<T extends { status: string }>(fn: () => T | Unavailable): T | Unavailable {
  try { return fn() } catch (e) { return gone(reasonOf(e)) }
}

export function makeRunner(onProgress?: (p: Progress) => void): Runner {
  const emit = (stage: StageName, state: StageState, detail = ''): void => onProgress?.({ stage, state, detail })
  return {
    emit,
    async section(stage, fn) {
      emit(stage, 'running')
      try {
        const r = await fn()
        emit(stage, r.status === 'unavailable' ? 'unavailable' : 'done', 'reason' in r ? String((r as Unavailable).reason) : '')
        return r
      } catch (e) {
        const reason = reasonOf(e)
        emit(stage, 'unavailable', reason)
        return gone(reason)
      }
    },
  }
}
