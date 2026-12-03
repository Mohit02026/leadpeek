import { profileLabel } from '../report/collect/profiles'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkProfileLabel.ts </dev/null
// Pure check of the page 6 profile label: the full company name, never its first word.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, got: string): void => {
  if (!ok) failures++
  out(`${ok ? 'ok  ' : 'FAIL'}  ${what}  (got "${got}")`)
}

function main(): number {
  const single = (name: string): string => profileLabel(name, 'Houston', 1)
  const multi = (name: string, place: string): string => profileLabel(name, place, 2)

  const a = single('Aesthetic Surgery Institute')
  check(a === 'Aesthetic Surgery Institute', 'single location keeps the full name', a)

  const g = single('Glow Medspa')
  check(g === 'Glow Medspa', 'single location with two words is not cut to "Glow"', g)

  const m = multi('Aesthetic Surgery Institute', 'Houston')
  check(m === 'Aesthetic Surgery Institute Houston', 'two locations add the location label', m)

  const dup = multi('Aesthetic Surgery Houston', 'houston')
  check(dup === 'Aesthetic Surgery Houston', 'location already in the name is not repeated (case-insensitive)', dup)

  const roth = single('Dr. Roth Plastic Surgery')
  check(roth === 'Dr. Roth Plastic Surgery', 'Dr. name stays whole', roth)

  const padded = single('  Glow Medspa  ')
  check(padded === 'Glow Medspa', 'surrounding spaces are trimmed', padded)

  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

process.exit(main())
