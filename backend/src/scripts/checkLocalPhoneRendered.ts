import { localPhoneDefect } from '../report/collect/website/defects/localPhone'
import type { RenderedRead } from '../report/collect/website/renderedRead'
import type { LocationPages, LocationRef, PageFacts } from '../report/collect/website/types'

// Usage: npx ts-node --transpile-only src/scripts/checkLocalPhoneRendered.ts
// Offline: the localPhone defect when the plain read shows no phone on any page, with and without a browser re-read.

let failed = 0
const check = (ok: boolean, label: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  if (!ok) failed++
}

const PROFILE = '(713) 783-2000'
const WRONG = '(833) 456-9633'
const HOST = 'https://ex.com'

const loc: LocationRef = { id: 'houston', city: 'Houston', region: 'Texas', phone: PROFILE, hasProfile: true }

const page = (path: string, phones: string[]): PageFacts => ({
  url: `${HOST}${path}`,
  path,
  title: 'Page',
  status: 'ok',
  httpStatus: 200,
  redirected: false,
  words: 400,
  bodyHash: null,
  headings: ['Houston'],
  phones,
  schemaTypes: [],
  localBusinessTypes: [],
  links: [],
})

// The location page is the only page with a phone slot, so it is the page judged for the profile phone.
function run(pages: PageFacts[], renderedRead?: RenderedRead): ReturnType<typeof localPhoneDefect> {
  const locationPages: LocationPages = new Map([['houston', pages.find(p => p.path === '/houston/') ?? null]])
  return localPhoneDefect({ pages, locations: [loc], locationPages, renderedRead })
}

function main(): void {
  const noPhones = [page('/', []), page('/houston/', [])]
  check(run(noPhones, 'not-needed').status === 'unchecked', 'no phone on any readable page, renderedRead not-needed -> unchecked')
  check(run(noPhones, 'failed').status === 'unchecked', 'no phone on any readable page, renderedRead failed -> unchecked')
  check(run(noPhones, 'done').status === 'found', 'no phone on any readable page, renderedRead done -> found')
  check(run(noPhones)?.status === 'unchecked', 'renderedRead undefined behaves like not-needed -> unchecked')

  const unchecked = run(noPhones, 'failed')
  check(unchecked.note === 'No phone number could be read on any page, and the pages may need JavaScript to show one, so the site was not judged.' && unchecked.evidence === null, 'the unchecked outcome carries the plain note and no evidence')

  const profileShown = [page('/', []), page('/houston/', [PROFILE])]
  check(run(profileShown, 'failed').status === 'clear', 'a readable page shows the profile phone -> clear whatever renderedRead is')
  check(run(profileShown, 'not-needed').status === 'clear', 'a readable page shows the profile phone -> clear with not-needed too')

  const otherPhone = [page('/', [WRONG]), page('/houston/', [WRONG])]
  check(run(otherPhone, 'not-needed').status === 'found', 'a readable page shows only a different phone -> found as before')
  check(run(otherPhone, 'failed').status === 'found', 'a different phone shown, browser read failed -> still found')

  console.log(failed === 0 ? 'checkLocalPhoneRendered: all checks passed' : `checkLocalPhoneRendered: ${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

main()
