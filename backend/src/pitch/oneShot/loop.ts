import aman from '../references/aman.json'
import houseOfHoney from '../references/house-of-honey.json'
import kinfolk from '../references/kinfolk.json'
import oatly from '../references/oatly.json'
import posterHouse from '../references/poster-house.json'
import remedyPlace from '../references/remedy-place.json'
import { recordUsage } from '../../ai/pitchJson'
import { costOf } from '../../ai/pitchSpend'
import type { Facts } from '../types'
import type { LocalRenderer } from '../qa/localRenderer'
import { measurePage } from '../../scripts/loopMeasure'
import type { LoopCtx, Measured } from '../../scripts/loopMeasure'

// The one-shot page loop as a library: one model call writes the page from locked facts, images and the phone action;
// code measures it; one repair call fixes what was measured; code measures again. No file or env reads here: the caller
// supplies the client, the extracted design record and the screenshots, and a dollar cap for this run.

export const MODEL = 'claude-opus-5-5'
const MAX_TOKENS = 30000
const TIME_LIMIT_MS = 8 * 60_000
const REFERENCES = [aman, remedyPlace, kinfolk, houseOfHoney, posterHouse, oatly] as Array<Record<string, any>>

type Mime = 'image/png' | 'image/jpeg'
export type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: Mime; data: string } }
export const img = (b: Buffer, mime: Mime = 'image/png'): Block => ({ type: 'image', source: { type: 'base64', media_type: mime, data: b.toString('base64') } })

// From the client's SEO report: on-page problems to fix on the new page, and what already works and must not be lost.
export interface ReportNotes { fixes: Array<{ finding: string; fix: string }>; keep: string[] }
export interface LoopClient { facts: Facts; anchors: Record<string, any>; tel: string; name: string; trade: string; logo: string | null; ctx: LoopCtx; report: ReportNotes | null }
export interface CallStat { label: string; inTok: number; outTok: number; stop: string; usd: number }
export interface LoopResult { html: string; measured: Measured; first: Measured; calls: CallStat[]; usd: number; page1: string; page2: string | null }

function plain(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(plain)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if ('value' in o && ('source' in o || 'quote' in o)) return plain(o.value)
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, plain(x)]))
  }
  return v
}
const clip = (s: unknown, n: number): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

const referencesBlock = (): string => REFERENCES.map(j => {
  const hero = (j.hero ?? {}) as { pattern?: string; notes?: string }
  return `- ${j.name} (${j.url})\n  hero: ${hero.pattern}. ${clip(hero.notes, 420)}\n  rhythm: ${clip(j.rhythm, 380)}\n  signature: ${clip(j.signatureInteraction, 260)}\n  why it feels expensive: ${clip(j.whyExpensive, 300)}`
}).join('\n')

export const SYSTEM = `You are a senior art director and front-end designer. You write one complete, self-contained HTML page. Your reply is only the HTML document, starting with <!doctype html>, with no markdown fences and no commentary before or after it.`

export function clientFrom(facts: Facts, anchors: Record<string, any>, video: string | null = null, report: ReportNotes | null = null): LoopClient {
  const digits = String((plain(facts) as Record<string, any>).phone).replace(/\D/g, '')
  const tel = '+' + (digits.length === 10 ? '1' + digits : digits)
  const url: string | null = anchors.wordmark?.imageUrl ?? null
  // a logo file has "logo" in its name; a photo thumbnail picked up as a wordmark does not count
  const logo = url && /logo|wordmark|brand/i.test(url.split('/').pop() ?? '') ? url : null
  return { facts, anchors, tel, name: facts.business.name.value, trade: facts.business.trade, logo, report, ctx: { logo, telDigits: digits.slice(-10), accentHex: anchors.accentHex ?? null, allowedIframe: video ? video.split('?')[0] : null } }
}

// The report's findings as a prompt block. Locked rules and the head tags code adds always win over a fix.
function reportBlock(r: ReportNotes | null): string {
  if (!r || (!r.fixes.length && !r.keep.length)) return ''
  const fixes = r.fixes.slice(0, 10).map(f => `- ${clip(f.finding, 160)}: ${clip(f.fix, 240)}`).join('\n')
  const keep = r.keep.slice(0, 8).map(k => `- ${clip(k, 160)}`).join('\n')
  return `\nFIXES FROM THE CLIENT'S SEO REPORT. These problems were measured on the client's current site. Make the new page solve each one where a single page can. The LOCKED rules above, the SEO rules and the head tags that code adds (robots, canonical, social tags, JSON-LD) win over any fix below, so skip a fix that would break them.\n${fixes || '- none'}\n${keep ? `Already working on the current site, keep it:\n${keep}\n` : ''}`
}

export function prompt1(c: LoopClient): string {
  const { facts, anchors, tel, name, trade, logo } = c
  const f = plain(facts) as Record<string, any>
  const photos = [...(f.photos?.hero ? [{ ...f.photos.hero, role: 'hero' }] : []), ...(f.photos?.supporting ?? []).map((p: Record<string, unknown>) => ({ ...p, role: 'supporting' }))]
  const photoList = photos.map((p: any, i: number) => `P${i + 1} | ${p.role} | ${p.url} | ${p.width}x${p.height} | ${clip(p.alt, 120)}`).join('\n')
  const data = {
    business: f.business, phone: { display: f.phone, tel: 'tel:' + tel }, address: f.address, hours: f.hours,
    googleRating: f.rating, googleReviewCount: f.reviewCount,
    treatments: (f.services ?? []).map((s: { name: string }) => s.name),
    reviews: (f.reviews ?? []).map((r: { author: string; text: string }) => ({ author: r.author, text: r.text })),
    about: f.highlights,
  }
  return `Design and write a one-page website concept for the business below. Facts, images and the phone action are LOCKED: use them exactly as given. Everything else is yours: concept, structure, section order, layout, typography, colour, motion, interaction and tone.

Aim for something unmistakably designed and unconventional, not a typical ${trade} template: choose one distinctive idea and carry it through, and include two or three signature moments (for example oversized type, an unusual image treatment, a scroll-driven reveal, a physical-feeling interaction) that a top studio would be proud of. Keep performance light (inline vanilla JavaScript only, no libraries) and keep every piece of content readable without JavaScript.

LOCKED 1. FACTS. The only source of content.
- Never invent or imply any number, price, name, credential, award, year, claim, guarantee, result, before/after, hour or testimonial that is not in the data. No superlatives such as "best", "leading" or "award-winning" unless the data says so.
- Reviews: quote verbatim with the author name exactly as given. A contiguous excerpt is fine; never reword. The rating and review count are from Google; say so where you show them.
- If a fact you would like is missing, leave it out. Write headlines and labels from the facts only.
<facts>
${JSON.stringify(data, null, 1)}
</facts>

LOCKED 2. IMAGES. The only images on the page. Use each URL exactly as given, with descriptive alt text (125 characters or fewer) and numeric width and height attributes. No other image, stock photo, illustration of people, emoji or external image service. You may crop, scale, mask, overlay and animate them. Shapes made with CSS or inline SVG are allowed if they are not people.
${photoList}
Logo (white on transparent, so it only shows on dark or photo grounds; on a light ground use style="background:none;filter:brightness(0)"): ${logo ?? 'none: set the business name as a text wordmark'}

LOCKED 3. THE ONLY ACTION IS CALLING. No forms, booking buttons, email, social links, navigation menu or outbound links. Every action is a link with href="tel:${tel}" (shown as ${f.phone}). Show the number early and again at the end.

COLOUR: YOURS TO JUDGE. Evidence from the client's current site (screenshot attached; do not copy its layout): ground ${anchors.groundHex}, text ${anchors.textHex}, buttons ${anchors.actionHex}, accent ${anchors.accentHex}. Photography treatment: ${anchors.photoTreatment ?? 'unknown'}; tone words: ${(anchors.tone ?? []).join(', ') || 'none found'}. Use whatever palette works best for your concept, but it must still feel like this brand and keep WCAG AA contrast for text. Right after <head> add one HTML comment stating your palette and why, in one line.

SEO RULES for the body. Follow strictly; code checks them.
- Exactly one h1 that names the trade and the city; headings in order; semantic header, main, section and footer.
- Title (60 characters or fewer) and meta description (155 or fewer) with the trade and city. Write only these two in the head plus charset, viewport and the font link: code adds robots, canonical, Open Graph, Twitter, favicon and JSON-LD, so do not add them.
- The business name, address and phone appear as real text exactly as in the facts.
- The first image has loading="eager" fetchpriority="high"; every later image has loading="lazy".
- Label the page near the end: "Redesign concept for ${name}. Not the live site."
${reportBlock(c.report)}
CRAFT. Outcomes we measure after you write.
- Text never covers a person's face or the treated area of a photo. Where type meets a photo, use a plain area or a solid panel, and set object-position so faces stay clear.
- Side-by-side columns end at similar heights, or the shorter one is sticky on purpose. Avoid large empty areas (over about 160px) unless they are intended.
- One spacing rhythm: pick a small set of section paddings and reuse them.
- No default browser links or comma-separated lists; style every link and list on purpose.
- The first screen on a phone shows the name, the number and an image or striking type.

REFERENCES. Real sites with strong layouts, torn down by us. Use them for layout, rhythm and motion ideas only; never copy colours, fonts, wording, imagery or distinctive artwork. Use several, one or none.
${referencesBlock()}

Now design and write the page. Keep the file under about 1000 lines.`
}

// "Beat it" prompt: prompt 1 without the craft list (code measures those), plus the page to beat as extracted code facts.
export function prompt3(c: LoopClient, dna: string, video: string | null = null): string {
  let t = prompt1(c).replace(/CRAFT\. Outcomes[\s\S]*?\n\nREFERENCES\./, 'REFERENCES.')
  if (video) {
    const asset = `OPTIONAL ASSET: the client's own looping hero video (background embed): ${video}
You may use it, only as a background iframe in the first section, with a still photo from the list underneath as the fallback, a title attribute, and the src set from JavaScript after the page has loaded. Never load it when prefers-reduced-motion is set. The page must look excellent without it. No other external embeds.

`
    t = t.replace('LOCKED 3. THE ONLY ACTION', asset + 'LOCKED 3. THE ONLY ACTION')
  }
  const target = `THE PAGE TO BEAT. This is the client's current homepage. Below is its design DNA, extracted by code from the live page (stack, brand tokens, section structure, runtime animations, libraries, and a list of GAPS code could not determine) and screenshots of it. Where the DNA lists a gap, infer it from the screenshots and let your design reflect what you see. The screenshots may show a video or slider area as dark or blank.
Your page must visibly beat it for the same visitor, in the first three seconds and all the way down: stronger hierarchy and typographic confidence, better use of photography, more distinctive and better-timed motion (vanilla JavaScript, light), and one clear action instead of its many competing ones. Learn from what works in it. Do not copy its markup, wording or layout; beat them.

${dna}

`
  return t.replace('REFERENCES.', target + 'REFERENCES.')
}

export interface Budget { capUsd: number; spentUsd: number }

// One streamed model call. Refuses to start when the worst case (input plus the full output allowance) would pass this run's cap.
export async function callModel(label: string, system: string, content: Block[], budget: Budget, log: (s: string) => void = () => undefined): Promise<{ text: string; inTok: number; outTok: number; stop: string; usd: number }> {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set')
  const chars = content.reduce((n, b) => n + (b.type === 'text' ? b.text.length : 6000), 0)
  const worst = (chars / 3.6) * 4 / 1e6 + MAX_TOKENS * 20 / 1e6
  if (budget.spentUsd + worst > budget.capUsd) throw new Error(`worst case for ${label} ($${worst.toFixed(2)}) would pass the $${budget.capUsd.toFixed(2)} cap`)
  const t0 = Date.now()
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    signal: AbortSignal.timeout(TIME_LIMIT_MS),
    body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, stream: true, system, messages: [{ role: 'user', content }] }),
  })
  if (!res.ok || !res.body) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = '', text = '', inTok = 0, outTok = 0, stop = ''
  for (;;) {
    let chunk: Awaited<ReturnType<typeof reader.read>>
    try { chunk = await reader.read() } catch {
      stop = 'aborted: time limit'; outTok = outTok || Math.ceil(text.length / 3.5)
      log('time limit reached, keeping the partial page')
      break
    }
    if (chunk.done) break
    buf += dec.decode(chunk.value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1)
      if (!line.startsWith('data:')) continue
      const ev = JSON.parse(line.slice(5)) as { type: string; message?: { usage?: { input_tokens?: number } }; delta?: { type?: string; text?: string; stop_reason?: string }; usage?: { output_tokens?: number } }
      if (ev.type === 'message_start') inTok = ev.message?.usage?.input_tokens ?? 0
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') text += ev.delta.text ?? ''
      if (ev.type === 'message_delta') { outTok = ev.usage?.output_tokens ?? outTok; stop = ev.delta?.stop_reason ?? stop }
    }
  }
  const usd = costOf({ model: MODEL, inputTokens: inTok, outputTokens: outTok })
  recordUsage({ stage: label, model: MODEL, inputTokens: inTok, outputTokens: outTok, ms: Date.now() - t0, cached: false })
  return { text, inTok, outTok, stop, usd }
}

export const strip = (t: string): string => t.replace(/^```(?:html)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
export const report = (m: Measured): string => (m.defects.length ? m.defects.map(d => `- [${d.code}] ${d.where}: ${d.detail}`).join('\n') : '(no defects measured)')

// Steps the caller can show: 'write', 'check', 'repair', 'recheck'. onStep(key, detailOfPrevious) is called as each begins
// ('end' closes the last one), so a screen can show where the run is and how long each step took.
export type LoopStep = 'write' | 'check' | 'repair' | 'recheck' | 'end'
export interface LoopInput { client: LoopClient; dna: string; targetShots: Array<{ y: number; jpg: Buffer }>; video?: string | null; renderer: LocalRenderer; workDir: string; budget: Budget; log?: (s: string) => void; onStep?: (step: LoopStep, detailOfPrevious?: string) => Promise<void> }

export async function runLoop(i: LoopInput): Promise<LoopResult> {
  const log = i.log ?? (() => undefined)
  const step = async (s: LoopStep, prev?: string): Promise<void> => { await i.onStep?.(s, prev) }
  const budget = { ...i.budget }
  const calls: CallStat[] = []
  const callNote = (): string => { const c = calls[calls.length - 1]; return `${c.outTok.toLocaleString('en-US')} tokens · $${c.usd.toFixed(2)}` }
  const call = async (label: string, content: Block[]): Promise<string> => {
    const c = await callModel(label, SYSTEM, content, budget, log)
    budget.spentUsd += c.usd
    calls.push({ label, inTok: c.inTok, outTok: c.outTok, stop: c.stop, usd: c.usd })
    log(`${label}: ${c.inTok} in, ${c.outTok} out, stop ${c.stop}, $${c.usd.toFixed(3)}`)
    return strip(c.text)
  }
  const first: Block[] = [{ type: 'text', text: prompt3(i.client, i.dna, i.video ?? null) }, ...i.targetShots.flatMap((s, n) => [{ type: 'text', text: `Screenshot ${n + 1} of the page to beat (offset ${s.y}px):` } as Block, img(s.jpg, 'image/jpeg')])]
  await step('write')
  const page1 = await call('loop-write', first)
  await step('check', callNote())
  const m1 = await measurePage(page1, i.client.facts, i.renderer, `${i.workDir}/work1`, i.client.ctx)
  log(`measured page 1: ${m1.defects.length} defects`)
  const usd = (): number => calls.reduce((s, c) => s + c.usd, 0)
  const found = (n: number): string => (n ? `${n} defect${n === 1 ? '' : 's'} found` : 'no defects found')
  if (!m1.defects.length) { await step('end', found(0)); return { html: m1.finalHtml, measured: m1, first: m1, calls, usd: usd(), page1, page2: null } }
  await step('repair', found(m1.defects.length))
  const flaggedY = new Set(m1.slices.filter(s => s.flagged).map(s => s.y))
  const chosen = m1.slices.filter((s, n) => flaggedY.has(s.y) || n === 0 || n % Math.max(1, Math.floor(m1.slices.length / 4)) === 0).slice(0, 7)
  const repair: Block[] = [
    { type: 'text', text: `Here is the page you wrote, then measurements from our checks, then screenshots of it at 1440px wide (each shows 900px of the page; the label gives its offset from the top).\n\nMEASURED DEFECTS. Fix every one of these and change nothing else. Keep the concept, copy, images, palette, structure and motion. Keep all LOCKED rules and SEO rules from before. Do not add head tags that code adds.\n${report(m1)}\n\nReturn the full corrected HTML document only.\n\nYOUR PAGE:\n${page1}` },
    ...chosen.flatMap(s => [{ type: 'text', text: `Screenshot at offset ${s.y}px${s.flagged ? ' (a defect was measured here)' : ''}:` } as Block, img(s.png)]),
  ]
  const page2 = await call('loop-repair', repair)
  await step('recheck', callNote())
  const m2 = await measurePage(page2, i.client.facts, i.renderer, `${i.workDir}/work2`, i.client.ctx)
  log(`measured page 2: ${m2.defects.length} defects`)
  await step('end', m2.defects.length ? `${m2.defects.length} defect${m2.defects.length === 1 ? '' : 's'} left` : 'no defects left')
  return { html: m2.finalHtml, measured: m2, first: m1, calls, usd: usd(), page1, page2 }
}
