import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Tiny assertion kit shared by the audit check scripts.
export type Check = (ok: boolean, what: string, note?: string) => void

export const out = (s: string): void => { process.stdout.write(`${s}\n`) }
export const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-${name}-`))

export function makeCheck(): { check: Check; failures: () => number } {
  let n = 0
  return { check: (ok, what, note = '') => { if (!ok) n++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }, failures: () => n }
}
