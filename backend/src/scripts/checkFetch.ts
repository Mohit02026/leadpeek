import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { cleanHtml, normalise, pickPages } from '../pitch/fetchSite'
import { PLACEHOLDER } from '../pitch/fetch/text'
import { CleanPage } from '../pitch/types'

// Usage: npx ts-node --transpile-only src/scripts/checkFetch.ts
// Offline check for stage A1. Runs cleanHtml over every saved golden page,
// validates each result with the CleanPage schema, prints a per-host summary,
// and asserts the card's done-when conditions. Exit 1 on any failure.

const GOLDEN = process.env.PITCH_GOLDEN_DIR ?? path.resolve(__dirname, '../../../research/pitch-pipeline/golden')
const out = (s: string) => process.stdout.write(`${s}\n`)
const Index = z.array(z.object({ file: z.string(), url: z.string().url(), status: z.number().int().nullable().optional() }))
const failures: string[] = []
const check = (ok: boolean, msg: string) => { if (!ok) failures.push(msg) }

interface Row { host: string; pages: CleanPage[]; flags: string[] }

function runHost(host: string): Row {
  const dir = path.join(GOLDEN, host, 'pages')
  const index = Index.parse(JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')))
  const flags: string[] = []
  const pages = index.map(e => {
    const page = cleanHtml(fs.readFileSync(path.join(dir, e.file), 'utf8'), e.url, e.status ?? null)
    if (!page.blocks.some(b => b.tag === 'main')) flags.push(`0 main blocks: ${e.file} (${page.status})`)
    return page
  })
  return { host, pages, flags }
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function summary(r: Row): string {
  const kinds = [...new Set(r.pages.map(p => p.kind))].join(',')
  const chars = sum(r.pages.map(p => sum(p.blocks.filter(b => b.tag !== 'nav').map(b => b.text.length))))
  const home = r.pages[0]
  return `${r.host.padEnd(34)} pages=${r.pages.length} home=${home.status} kinds=[${kinds}] chars=${chars} links=${sum(r.pages.map(p => p.links.length))} images=${sum(r.pages.map(p => p.images.length))} jsonld=${sum(r.pages.map(p => p.jsonld.length))}`
}

function assertHost(r: Row): void {
  check(r.pages[0].status === 'ok', `${r.host}: homepage status ${r.pages[0].status}, expected ok`)
  check(r.pages[0].kind === 'home', `${r.host}: first page kind ${r.pages[0].kind}, expected home`)
  check(r.pages[0].blocks.some(b => b.tag === 'main'), `${r.host}: homepage has no main text block`)
  for (const p of r.pages) {
    const texts = [...p.blocks.map(b => b.text), ...p.links.map(l => `${l.href} ${l.text}`), ...p.images.map(i => `${i.src} ${i.alt}`)]
    const bad = texts.find(t => PLACEHOLDER.test(t) || /&(?:amp|lt|gt);/.test(t))
    check(!bad, `${r.host}: placeholder or undecoded text survived on ${p.url}: ${bad?.slice(0, 80)}`)
    const pick = pickPages(p)
    check(pick.length <= 8 && pick[0] === p.url, `${r.host}: pickPages broken for ${p.url}`)
  }
  const picked = pickPages(r.pages[0])
  const host = (u: string) => new URL(u).hostname.replace(/^www\./, '')
  check(picked.every(u => host(u) === host(r.pages[0].url)), `${r.host}: pickPages returned an off-site url`)
  check(new Set(picked).size === picked.length, `${r.host}: pickPages returned duplicates`)
  out(`  picked: ${picked.map(u => new URL(u).pathname).join('  ')}`)
}

const CHALLENGE_HTML = '<!DOCTYPE html><html lang="en-US"><head><title>Just a moment...</title><meta http-equiv="refresh" content="390"></head><body><div class="main-wrapper" role="main"><h1 class="zone-name-title h1">example.com</h1><h2 id="challenge-running">Checking if the site connection is secure</h2><noscript>Enable JavaScript and cookies to continue</noscript></div><script>window._cf_chl_opt={cvId:"3"};</script><script src="/cdn-cgi/challenge-platform/h/g/orchestrate/chl_page/v1"></script></body></html>'

function syntheticChecks(): void {
  const blocked = cleanHtml(CHALLENGE_HTML, 'https://example.com/', 403)
  check(blocked.status === 'blocked', `challenge fixture (403) status ${blocked.status}, expected blocked`)
  check(cleanHtml(CHALLENGE_HTML, 'https://example.com/', 200).status === 'blocked', 'challenge fixture served as 200 must still be blocked')
  check(blocked.blocks.length === 0, 'blocked page must carry no text blocks')
  const shell = '<html><head><title>App</title></head><body><div id="root"></div><noscript>You need to enable JavaScript to run this app.</noscript><script src="/a.js"></script></body></html>'
  check(cleanHtml(shell, 'https://example.com/', 200).status === 'needs-js', 'app shell must be needs-js')
  check(cleanHtml('<html><body><h1>Not found</h1><p>Nothing here.</p></body></html>', 'https://example.com/x', 404).status === 'error', '404 must be error')
  check(cleanHtml('', 'https://example.com/', 200).status === 'error', 'empty body must be error')
  const long = `<html><body><main><h1>Real page</h1><p>${'Plumbing repairs in Austin. '.repeat(30)}</p><p>Lorem ipsum dolor sit amet</p></main></body></html>`
  const real = cleanHtml(`${long}<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script>`, 'https://example.com/', 200)
  check(real.status === 'ok', `real page with passive Cloudflare script must be ok, got ${real.status}`)
  check(!real.blocks.some(b => /lorem/i.test(b.text)), 'lorem ipsum block must be stripped')
}

// Label/value joining (B2 weak spot: hours split over two blocks).
function hoursJoinChecks(): void {
  const dl = '<main><h2>Hours</h2><dl><div><dt>Mon - Fri</dt><dd><time>8:00 am</time> - <time>5:00 pm</time></dd></div><div><dt>Sat - Sun</dt><dd>Closed</dd></div></dl></main>'
  const table = '<main><table><tr><td>Monday</td><td>9am - 5pm</td></tr><tr><td>Tuesday</td><td>9am - 5pm</td></tr><tr><td>Wednesday</td><td>Closed</td></tr><tr><td>Thursday</td><td>Closed</td></tr></table></main>'
  const divs = '<main><div>Mon:</div><div>7:30 AM-3 PM</div><div>Tue</div><p>Call us anytime.</p><div>Sun</div></main>'
  const texts = (h: string) => cleanHtml(`<html><body>${h}</body></html>`, 'https://example.com/', 200).blocks.map(b => b.text)
  const a = texts(dl), b = texts(table), c = texts(divs)
  check(a.includes('Mon - Fri 8:00 am - 5:00 pm') && a.includes('Sat - Sun Closed'), `dl hours not joined: ${a.join(' / ')}`)
  check(b.includes('Monday 9am - 5pm') && b.includes('Tuesday 9am - 5pm') && b.includes('Wednesday Closed') && b.includes('Thursday Closed'), `table hours not joined (repeats must survive): ${b.join(' / ')}`)
  check(c.includes('Mon: 7:30 AM-3 PM') && c.includes('Tue') && c.includes('Sun') && c.includes('Call us anytime.'), `div hours/labels wrong: ${c.join(' / ')}`)
  check(!texts('<main><p>Sat</p><p>Sunrise yoga is back</p></main>').includes('Sat Sunrise yoga is back'), 'a label must not join a non-time block')
}

function unitChecks(): void {
  check(normalise('It\u2019s\u00A0a \u201Cgood\u201D\u2013day\u2014ok\u2026\n  \tx') === 'It\'s a "good"-day-ok... x', 'normalise output mismatch')
  check(normalise('9 AM\uFFFD1PM') === '9 AM-1PM', 'normalise must map U+FFFD to a dash')
  check(normalise('Case STAYS') === 'Case STAYS', 'normalise must not change case')
  const html = '<html><head><title>Hi &amp; Bye | Acme</title><meta name="description" content="Fix &amp; fit"><meta property="og:image" content="/img/og.jpg"><meta property="og:site_name" content="Acme"><script type="application/ld+json">{"@graph":[{"@type":"Plumber","name":"Acme"}]}</script></head><body><header><nav><ul><li><a href="/services">Services</a></li><li><a href="/about">About</a></li></ul></nav></header><main><h2>Our work</h2><img data-src="/p/a.jpg" src="data:image/gif;base64,AAA" alt="A &quot;job&quot;"><p>Caf&eacute; &#8217;s <b>bold</b>text &amp;amp; more</p><p>Call <a href="tel:+15551234567">555-1234</a></p></main><footer><p>&copy; 2026 Acme</p></footer></body></html>'
  const p = cleanHtml(html, 'https://acme.com/', 200)
  check(p.title === 'Hi & Bye | Acme' && p.meta.description === 'Fix & fit' && p.meta.ogImage === 'https://acme.com/img/og.jpg' && p.meta.ogSiteName === 'Acme', 'title or meta wrong')
  check(p.jsonld.length === 1 && p.jsonld[0]['name'] === 'Acme', 'json-ld @graph not flattened')
  check(p.blocks.some(b => b.tag === 'nav' && b.text === 'Services | About'), 'nav block wrong')
  check(p.blocks.some(b => b.tag === 'footer' && b.text === '\u00A9 2026 Acme'), 'footer block wrong')
  check(p.images.length === 1 && p.images[0].src === 'https://acme.com/p/a.jpg' && p.images[0].nearestHeading === 'Our work' && p.images[0].alt === 'A "job"' && p.images[0].tag === 'main', `image wrong: ${JSON.stringify(p.images)}`)
  check(p.links.some(l => l.href === 'tel:+15551234567' && l.tag === 'main'), 'tel link missing')
  const kinds: Array<[string, string]> = [['https://a.com/', 'home'], ['https://a.com/service-areas', 'areas'], ['https://a.com/reviews/review-by-ashley', 'reviews'], ['https://a.com/about-us', 'about'], ['https://a.com/contact-us', 'contact'], ['https://a.com/our-work', 'gallery'], ['https://a.com/plumbing-services-austin-tx', 'services'], ['https://a.com/blog/x', 'other']]
  for (const [u, k] of kinds) { const got = cleanHtml('<p>hello world</p>', u, 200).kind; check(got === k, `kind of ${u}: ${got}, expected ${k}`) }
}

function main(): void {
  const hosts = fs.readdirSync(GOLDEN, { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join(GOLDEN, d.name, 'pages', 'index.json'))).map(d => d.name).sort()
  check(hosts.length === 10, `expected 10 golden hosts, found ${hosts.length}`)
  for (const host of hosts) {
    const row = runHost(host)
    out(summary(row))
    for (const f of row.flags) out(`  FLAG ${f}`)
    assertHost(row)
  }
  syntheticChecks()
  hoursJoinChecks()
  unitChecks()
  out(failures.length ? `\nFAILED (${failures.length})\n${failures.map(f => `- ${f}`).join('\n')}` : '\nOK: all checks passed')
  process.exit(failures.length ? 1 : 0)
}

main()
