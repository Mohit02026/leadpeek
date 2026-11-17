import { discover } from '../report/collect/website/discover'
import { candidateOrigins, resolveReachableOrigin } from '../report/collect/website/origin'
import type { Check } from './auditCheckKit'
import { fakeWeb, smallSite } from './auditFixtures'

// Host fallback order of resolveReachableOrigin and discover(), offline with fake hosts: https on the given
// host, https on its www twin, http on the given host, http on its twin. A connection failure moves on; a
// wall, a 403 or a 429 is an answer and never moves on.

const yes = async (): Promise<boolean> => true
const A = 'https://clinic.test'
const W = 'https://www.clinic.test'
const ok = { status: 200, body: 'User-agent: *\nAllow: /' }

export async function originTests(check: Check, out: (s: string) => void): Promise<void> {
  out('\nHost fallback (resolveReachableOrigin, discover)')
  check(candidateOrigins(A).join(' ') === `${A} ${W} http://clinic.test http://www.clinic.test`, 'candidate order: https apex, https www, http apex, http www')
  check(candidateOrigins(W).join(' ') === `${W} ${A} http://www.clinic.test http://clinic.test`, 'a www URL starts with www and tries the apex second')
  check(candidateOrigins('http://10.0.0.5/').length === 2, 'an IP address has no twin host')

  const one = await resolveReachableOrigin(A, fakeWeb({ [W]: ok }).get, { isPublic: yes })
  check(one.ok && one.origin === W && one.tried.map(t => t.origin).join() === `${A},${W}` && one.fallbacksTried.join() === W, 'https apex resets, https www answers: www is used, tried = apex then www')

  const web2 = fakeWeb({ 'http://www.clinic.test': { ...ok, finalUrl: 'https://www.clinic.test/robots.txt' } })
  const two = await resolveReachableOrigin(A, web2.get, { isPublic: yes })
  check(two.ok && two.origin === W && two.tried.length === 4 && two.fallbacksTried.length === 3, 'both https reset, plain http on www redirects to https www: that host is used, all four tried in order')
  check(two.ok && two.tried[2].origin === 'http://clinic.test' && two.tried[3].origin === 'http://www.clinic.test', 'http apex is tried before http www')

  const three = await resolveReachableOrigin(A, fakeWeb({ 'http://clinic.test': { ...ok, finalUrl: 'https://clinic.test/robots.txt' } }).get, { isPublic: yes })
  check(three.ok && three.origin === A && three.robots !== null, 'http apex redirecting to https apex: the https origin is used')

  const home = fakeWeb({ [A]: 'reset' }, { [`${A}/robots.txt`]: { status: 200, body: '' }, [`${A}/`]: { status: 200, body: '<html></html>' } })
  const homeOnly = await resolveReachableOrigin(A, async (u, o) => (u.endsWith('/robots.txt') ? { ...(await home.get(u, o)), httpStatus: null, failure: 'the connection timed out' } : home.get(u, o)), { isPublic: yes })
  check(homeOnly.ok && homeOnly.origin === A && homeOnly.robots === null, 'robots.txt fails but the homepage answers: that origin counts, no fallback needed')

  for (const [label, how] of [['403', { status: 403, body: 'Forbidden' }], ['429', { status: 429 }], ['bot wall', { status: 200, body: '<html><title>Just a moment...</title><body>Checking your browser before accessing</body></html>', contentType: 'text/html' }]] as const) {
    const web = fakeWeb({ [A]: how, [W]: ok })
    const r = await resolveReachableOrigin(A, web.get, { isPublic: yes })
    check(r.ok && r.origin === A && r.tried.length === 1 && !web.requests.some(u => u.startsWith(W)), `${label} on the apex is an answer: no fall-through to www or http`)
  }
  const walled = await discover(A, fakeWeb({ [A]: { status: 403, body: 'Forbidden' }, [W]: ok }).get, 100, { isPublic: yes })
  check(!walled.ok && /refused/.test(walled.reason) && /403/.test(walled.reason), 'discover reports the 403 as a refusal and never reads the twin host')

  const dead = await resolveReachableOrigin(A, fakeWeb({}).get, { isPublic: yes })
  check(!dead.ok && dead.tried.length === 4 && [A, W, 'http://clinic.test', 'http://www.clinic.test'].every(o => dead.reason.includes(o)) && /reset/.test(dead.reason), 'all four fail: the reason lists every origin tried with its failure')
  const noDns = await resolveReachableOrigin(A, fakeWeb({ [A]: ok }).get, { isPublic: async h => h === 'www.clinic.test' })
  check(!noDns.ok && noDns.tried[0].outcome.includes('does not resolve'), 'a host that does not resolve to a public address is not fetched')

  const site = smallSite('www.clinic.test', 6)
  const web = fakeWeb({ [W]: { status: 200, body: site[`${W}/robots.txt`].body } }, site)
  const found = await discover(A, web.get, 100, { isPublic: yes })
  check(found.ok && found.urls.length === 6 && found.urls.every(u => u.startsWith(W)), 'discover: apex resets, the sitemap is read from the www host', found.ok ? '' : found.reason)
  check(!web.requests.some(u => u.startsWith(`${A}/`) && u !== `${A}/robots.txt` && u !== `${A}/`), 'discover asks the dead apex only for robots.txt and the homepage')
  const none = await discover(A, fakeWeb({}).get, 100, { isPublic: yes })
  check(!none.ok && /Tried https:\/\/clinic\.test/.test(none.reason), 'discover with every host down: unavailable with the tried list')
}
