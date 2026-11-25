import { DEMB_LITE_JS } from '../qa/dembLiteBundle'
import type { MotionLibsProbe } from '../qa/probeMotionLibs'
import { MOTION_LIBS_JS } from '../qa/probeMotionLibs'
import { DNA_JS } from '../../scripts/extractSiteDna'
import { runPlaywright } from './apify'
import { mergeDna } from './mergeDna'
import type { Coverage } from './mergeDna'

// Reads a client's live homepage through Apify's Playwright Scraper actor and its residential proxy, so the visit comes from a
// residential address and not Railway's datacentre range. One visit returns the design record (Dembrandt tokens + our structure
// and motion probes) and five screenshots at fixed depths. A challenge page is reported, never worked around.

type Any = Record<string, any>

// Our probes run first: the Dembrandt bundle freezes animations at the end, which would erase the motion they measure.
// The bundle is joined by concatenation, not a template literal, because its source contains backticks.
const PAGE_FUNCTION = `async function pageFunction(context) {
  const { page, request, response } = context;
  const DembLite = (function () {` + DEMB_LITE_JS + `; return DembLite; })();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(2500);
  const status = response ? (typeof response.status === 'function' ? response.status() : response.status) : null;
  const title = await page.title();
  const bodyChars = await page.evaluate(() => document.body ? document.body.innerText.length : 0);
  const dna = await page.evaluate(${JSON.stringify(DNA_JS)}).catch((e) => ({ error: String(e).slice(0, 200) }));
  const motion = await page.evaluate(${JSON.stringify(MOTION_LIBS_JS)}).catch((e) => ({ error: String(e).slice(0, 200) }));
  const docH = await page.evaluate(() => document.documentElement.scrollHeight);
  const shots = [];
  for (const f of [0, 0.18, 0.4, 0.62, 0.85]) {
    const y = Math.round(f * Math.max(0, docH - 900));
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(700);
    shots.push({ y, b64: (await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64') });
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const tokens = await DembLite.runTokens(page).catch((e) => ({ error: String(e).slice(0, 200) }));
  return { url: request.url, status, title, bodyChars, dna, motion, tokens, shots };
}`

export interface Extraction {
  dna: string; cov: Coverage; shots: Array<{ y: number; jpg: Buffer }>; usd: number
  http: number | null; bodyChars: number; apifyRunId: string; raw: { tokens: Any | null; ours: Any | null; motion: Any | null }
}

export async function extractSite(token: string, url: string, log: (s: string) => void = () => undefined): Promise<Extraction> {
  const r = await runPlaywright(token, PAGE_FUNCTION, [url], { memoryMb: 4096, timeoutSecs: 420, pageFunctionSecs: 170 })
  log(`apify run ${r.runId} ${r.status}`)
  const { items, usd, runId } = r
  const it = items[0]
  if (!it) throw new Error(`apify run ${r.status} returned no page (usage $${usd.toFixed(3)}): ${r.failure ?? 'the site may have refused the visit'}`)
  if (it.status && it.status >= 400) throw new Error(`the site answered HTTP ${it.status} to the Apify visit (usage $${usd.toFixed(3)})`)
  const ok = (x: Any | undefined): Any | null => (x && !x.error ? x : null)
  const { md, cov } = mergeDna(url, ok(it.tokens), ok(it.dna), ok(it.motion) as MotionLibsProbe | null)
  const shots = ((it.shots ?? []) as Array<{ y: number; b64: string }>).map(s => ({ y: s.y, jpg: Buffer.from(s.b64, 'base64') }))
  return { dna: md, cov, shots, usd, http: it.status ?? null, bodyChars: it.bodyChars ?? 0, apifyRunId: runId, raw: { tokens: ok(it.tokens), ours: ok(it.dna), motion: ok(it.motion) } }
}
