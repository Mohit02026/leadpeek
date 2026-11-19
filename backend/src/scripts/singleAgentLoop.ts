import fs from 'node:fs'
import path from 'node:path'
import { ledgerEntries, recordUsage } from '../ai/pitchJson'
import { assertUnderCap, capUsd, spentUsd } from '../ai/pitchSpend'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { captureId } from '../pitch/concept/load'
import { loadTrialInput } from '../pitch/trial/inputs'
import type { Facts } from '../pitch/types'
import { measurePage } from './loopMeasure'
import type { LoopCtx, Measured } from './loopMeasure'

// Two-call loop: AI writes the page, code measures it, AI repairs the measured defects once, code measures again.
//   npx tsx src/scripts/singleAgentLoop.ts <outDir> [--dry | --measure-only <page.html>]
// Live needs ANTHROPIC_API_KEY, PITCH_MAX_USD and PITCH_USAGE_LOG. Each call stops after 8 minutes or 30000 output tokens.

const ROOT = path.resolve(__dirname, '../../..')
const PIPE = path.join(ROOT, 'research/pitch-pipeline')
const MODEL = 'claude-opus-5-5'
const MAX_TOKENS = 30000
const TIME_LIMIT_MS = 8 * 60_000
const REFS = ['aman', 'remedy-place', 'kinfolk', 'house-of-honey', 'poster-house', 'oatly']

type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: 'image/png'; data: string } }
const img = (b: Buffer): Block => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: b.toString('base64') } })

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

function referencesBlock(): string {
  return REFS.map(id => {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend/src/pitch/references', `${id}.json`), 'utf8')) as Record<string, unknown>
    const hero = (j.hero ?? {}) as { pattern?: string; notes?: string }
    return `- ${j.name} (${j.url})\n  hero: ${hero.pattern}. ${clip(hero.notes, 420)}\n  rhythm: ${clip(j.rhythm, 380)}\n  signature: ${clip(j.signatureInteraction, 260)}\n  why it feels expensive: ${clip(j.whyExpensive, 300)}`
  }).join('\n')
}

const SYSTEM = `You are a senior art director and front-end designer. You write one complete, self-contained HTML page. Your reply is only the HTML document, starting with <!doctype html>, with no markdown fences and no commentary before or after it.`

const HOST = process.env.LOOP_HOST ?? 'numaspa.com'

// Everything that differs between clients, in one place.
function loadClient(): { facts: Facts; anchors: Record<string, any>; tel: string; name: string; trade: string; logo: string | null; ctx: LoopCtx } {
  const { facts } = loadTrialInput(HOST)
  const anchors = JSON.parse(fs.readFileSync(path.join(PIPE, 'brand', `${captureId(HOST)}.anchors.json`), 'utf8')) as Record<string, any>
  const digits = String((plain(facts) as Record<string, any>).phone).replace(/\D/g, '')
  const tel = '+' + (digits.length === 10 ? '1' + digits : digits)
  const url: string | null = anchors.wordmark?.imageUrl ?? null
  // a logo file has "logo" in its name; a photo thumbnail picked up as a wordmark does not count
  const logo = url && /logo|wordmark|brand/i.test(url.split('/').pop() ?? '') ? url : null
  const video = process.env.LOOP_VIDEO ?? null
  return { facts, anchors, tel, name: facts.business.name.value, trade: facts.business.trade, logo, ctx: { logo, telDigits: digits.slice(-10), accentHex: anchors.accentHex ?? null, allowedIframe: video ? video.split('?')[0] : null } }
}

function prompt1(): { text: string; anchors: Record<string, unknown> } {
  const { facts, anchors, tel, name, trade, logo } = loadClient()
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
  const text = `Design and write a one-page website concept for the business below. Facts, images and the phone action are LOCKED: use them exactly as given. Everything else is yours: concept, structure, section order, layout, typography, colour, motion, interaction and tone.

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

CRAFT. Outcomes we measure after you write.
- Text never covers a person's face or the treated area of a photo. Where type meets a photo, use a plain area or a solid panel, and set object-position so faces stay clear.
- Side-by-side columns end at similar heights, or the shorter one is sticky on purpose. Avoid large empty areas (over about 160px) unless they are intended.
- One spacing rhythm: pick a small set of section paddings and reuse them.
- No default browser links or comma-separated lists; style every link and list on purpose.
- The first screen on a phone shows the name, the number and an image or striking type.

REFERENCES. Real sites with strong layouts, torn down by us. Use them for layout, rhythm and motion ideas only; never copy colours, fonts, wording, imagery or distinctive artwork. Use several, one or none.
${referencesBlock()}

Now design and write the page. Keep the file under about 1000 lines.`
  return { text, anchors }
}

// "Beat it" prompt: prompt 1 without the craft list (code measures those), plus the page to beat as extracted code facts.
// LOOP_VIDEO optionally names the client's own background video embed the model may use.
function prompt3(dna: string): string {
  let t = prompt1().text
  t = t.replace(/CRAFT\. Outcomes[\s\S]*?\n\nREFERENCES\./, 'REFERENCES.')
  const video = process.env.LOOP_VIDEO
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

async function callModel(label: string, system: string, content: Block[]): Promise<{ text: string; inTok: number; outTok: number; stop: string }> {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set')
  const cap = capUsd()
  if (cap === null) throw new Error('set PITCH_MAX_USD: this trial refuses to run without a spend cap')
  assertUnderCap(ledgerEntries())
  const chars = content.reduce((n, b) => n + (b.type === 'text' ? b.text.length : 6000), 0)
  const worst = (chars / 3.6) * 4 / 1e6 + MAX_TOKENS * 20 / 1e6
  if (spentUsd(ledgerEntries()) + worst > cap) throw new Error(`worst case for ${label} ($${worst.toFixed(2)}) would pass the $${cap.toFixed(2)} cap`)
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
  let buf = '', text = '', inTok = 0, outTok = 0, stop = '', lastDot = 0
  for (;;) {
    let chunk: Awaited<ReturnType<typeof reader.read>>
    try { chunk = await reader.read() } catch {
      stop = 'aborted: time limit'; outTok = outTok || Math.ceil(text.length / 3.5)
      process.stderr.write('\ntime limit reached, keeping the partial page\n')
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
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { text += ev.delta.text ?? ''; if (text.length - lastDot > 8000) { lastDot = text.length; process.stderr.write('.') } }
      if (ev.type === 'message_delta') { outTok = ev.usage?.output_tokens ?? outTok; stop = ev.delta?.stop_reason ?? stop }
    }
  }
  process.stderr.write('\n')
  recordUsage({ stage: label, model: MODEL, inputTokens: inTok, outputTokens: outTok, ms: Date.now() - t0, cached: false })
  return { text, inTok, outTok, stop }
}

const strip = (t: string): string => t.replace(/^```(?:html)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
const report = (m: Measured): string => (m.defects.length ? m.defects.map(d => `- [${d.code}] ${d.where}: ${d.detail}`).join('\n') : '(no defects measured)')

async function main(): Promise<void> {
  const [outDir, flag, arg] = process.argv.slice(2)
  if (!outDir) { console.log('usage: singleAgentLoop.ts <outDir> [--dry | --measure-only <page.html>]'); process.exit(1) }
  fs.mkdirSync(outDir, { recursive: true })
  const { facts, ctx } = loadClient()
  const r = new LocalRenderer()
  try {
    if (flag === '--measure-only') {
      const m = await measurePage(fs.readFileSync(path.resolve(arg), 'utf8'), facts, r, path.join(outDir, 'work'), ctx)
      console.log(report(m)); console.log(m.notes.join('\n')); console.log(`seo failures ${m.seoFailures}`)
      return
    }
    const beat = process.env.LOOP_MODE === 'beat'
    const dnaFile = process.env.LOOP_DNA ?? path.join(PIPE, 'trial2/exp/beat-1/dna.md')
    const p = beat ? { text: prompt3(fs.readFileSync(dnaFile, 'utf8')) } : prompt1()
    fs.writeFileSync(path.join(outDir, 'prompt1.txt'), p.text)
    console.log(`prompt 1: ${p.text.length} chars${beat ? ' (beat mode)' : ''} for ${HOST}`)
    if (flag === '--dry') return
    const home = path.join(PIPE, 'brand', `${captureId(HOST)}.png`)
    // screenshots of the live page to beat, taken by code in one visit
    let targetShots: Array<{ y: number; b64: string }> = []
    if (beat) {
      const url = facts.business.url
      const docH = (await r.probeUrl<number>(url, 1440, 'document.documentElement.scrollHeight')) ?? 4000
      const ys = [0, 0.18, 0.4, 0.62, 0.85].map(f => Math.round(f * Math.max(0, docH - 900)))
      const shots = await r.screenshotsUrl(url, 1440, 900, ys)
      targetShots = shots.map((s, i) => ({ y: [...ys].sort((a, b) => a - b)[i], b64: s.base64 }))
      targetShots.forEach(s => fs.writeFileSync(path.join(outDir, `target-${s.y}.png`), Buffer.from(s.b64, 'base64')))
    }
    const first: Block[] = [{ type: 'text', text: p.text }, ...(beat ? targetShots.flatMap((s, i) => [{ type: 'text', text: `Screenshot ${i + 1} of the page to beat (offset ${s.y}px):` } as Block, img(Buffer.from(s.b64, 'base64'))]) : fs.existsSync(home) ? [img(fs.readFileSync(home))] : [])]
    const c1 = await callModel('loop-write', SYSTEM, first)
    const html1 = strip(c1.text)
    fs.writeFileSync(path.join(outDir, 'page-1.html'), html1)
    console.log(`call 1: ${c1.inTok} in, ${c1.outTok} out, stop ${c1.stop}`)
    const m1 = await measurePage(html1, facts, r, path.join(outDir, 'work1'), ctx)
    fs.writeFileSync(path.join(outDir, 'measure-1.txt'), `${report(m1)}\n\n${m1.notes.join('\n')}\nseo failures ${m1.seoFailures}\n`)
    console.log(`measured page 1: ${m1.defects.length} defects\n${report(m1)}\n${m1.notes.join('\n')}`)
    if (!m1.defects.length) { fs.writeFileSync(path.join(outDir, 'final.html'), m1.finalHtml); return }
    const flaggedY = new Set(m1.slices.filter(s => s.flagged).map(s => s.y))
    const chosen = m1.slices.filter((s, i) => flaggedY.has(s.y) || i === 0 || i % Math.max(1, Math.floor(m1.slices.length / 4)) === 0).slice(0, 7)
    const repair: Block[] = [
      { type: 'text', text: `Here is the page you wrote, then measurements from our checks, then screenshots of it at 1440px wide (each shows 900px of the page; the label gives its offset from the top).\n\nMEASURED DEFECTS. Fix every one of these and change nothing else. Keep the concept, copy, images, palette, structure and motion. Keep all LOCKED rules and SEO rules from before. Do not add head tags that code adds.\n${report(m1)}\n\nReturn the full corrected HTML document only.\n\nYOUR PAGE:\n${html1}` },
      ...chosen.flatMap(s => [{ type: 'text', text: `Screenshot at offset ${s.y}px${s.flagged ? ' (a defect was measured here)' : ''}:` } as Block, img(s.png)]),
    ]
    const c2 = await callModel('loop-repair', SYSTEM, repair)
    const html2 = strip(c2.text)
    fs.writeFileSync(path.join(outDir, 'page-2.html'), html2)
    console.log(`call 2: ${c2.inTok} in, ${c2.outTok} out, stop ${c2.stop}`)
    const m2 = await measurePage(html2, facts, r, path.join(outDir, 'work2'), ctx)
    fs.writeFileSync(path.join(outDir, 'measure-2.txt'), `${report(m2)}\n\n${m2.notes.join('\n')}\nseo failures ${m2.seoFailures}\n`)
    fs.writeFileSync(path.join(outDir, 'final.html'), m2.finalHtml)
    console.log(`measured page 2: ${m2.defects.length} defects\n${report(m2)}\n${m2.notes.join('\n')}`)
  } finally { r.close() }
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
