import fs from 'node:fs'
import path from 'node:path'
import { ledgerEntries, recordUsage } from '../ai/pitchJson'
import { assertUnderCap, capUsd, spentUsd } from '../ai/pitchSpend'
import { loadTrialInput } from '../pitch/trial/inputs'

// One-shot trial: a single model call gets only our facts, palette, images and a few reference notes, and writes the whole page.
//   npx tsx src/scripts/singleAgentTrial.ts <outDir> [--dry]
// --dry writes prompt.txt and prints its size without calling the API. Live needs ANTHROPIC_API_KEY, PITCH_MAX_USD and PITCH_USAGE_LOG.

const ROOT = path.resolve(__dirname, '../../..')
const PIPE = path.join(ROOT, 'research/pitch-pipeline')
const MODEL = 'claude-opus-5-5'
// Hard limits: an output ceiling (worst case about $0.62 at $20 per million), a wall-clock limit that stops the stream, and a required spend cap.
const MAX_TOKENS = 30000
const TIME_LIMIT_MS = 8 * 60_000
const REFS = ['aman', 'remedy-place', 'kinfolk', 'house-of-honey', 'poster-house', 'oatly']

// Drops provenance wrappers ({ value, source, quote, url }) so the model sees plain facts.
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

function userPrompt(): string {
  const { facts } = loadTrialInput('numaspa.com')
  const anchors = JSON.parse(fs.readFileSync(path.join(PIPE, 'brand/numaspa-com.anchors.json'), 'utf8')) as Record<string, unknown> & { wordmark?: { imageUrl?: string | null } }
  const f = plain(facts) as Record<string, any>
  const photos = [...(f.photos?.hero ? [{ ...f.photos.hero, role: 'hero' }] : []), ...(f.photos?.supporting ?? []).map((p: Record<string, unknown>) => ({ ...p, role: 'supporting' }))]
  const photoList = photos.map((p: any, i: number) => `P${i + 1} | ${p.role} | ${p.url} | ${p.width}x${p.height} | ${clip(p.alt, 160)}`).join('\n')
  const data = {
    business: f.business, phone: { display: f.phone, tel: 'tel:+17578000756' }, address: f.address, hours: f.hours,
    googleRating: f.rating, googleReviewCount: f.reviewCount,
    treatments: (f.services ?? []).map((s: { name: string }) => s.name),
    reviews: (f.reviews ?? []).map((r: { author: string; text: string }) => ({ author: r.author, text: r.text })),
    about: f.highlights,
  }
  const palette = { ground: anchors.groundHex, text: anchors.textHex, action: anchors.actionHex, accent: anchors.accentHex }
  return `Build a one-page website concept for the business below. Everything marked LOCKED comes from the client and must be used exactly as given. Everything else is yours: structure, section order, layout, type, motion, interaction, art direction and tone. Be bold. Make something a top studio would be proud of and that does not look like a typical med spa template.

LOCKED 1. FACTS. This is the only source of content. Use no other facts.
- Never invent or imply any number, price, name, credential, award, year, claim, guarantee, result, before/after, hour or testimonial that is not in the data. No superlatives such as "best", "leading" or "award-winning" unless the data says so.
- Reviews: quote verbatim, with the author name exactly as given. You may use a contiguous excerpt of a review; never reword it. The rating and review count are from Google; say so if you show them.
- If a fact you would like is not provided, leave it out. Write headlines and short labels from the facts only.
<facts>
${JSON.stringify(data, null, 1)}
</facts>

LOCKED 2. PALETTE. The client's brand colours:
${JSON.stringify(palette)}
Use only these colours and tints or shades made by mixing them with each other, with white or with black. No other hues. Contrast must stay readable (WCAG AA for text).
Client fonts: body Jost (on Google Fonts); display Ethnic Serif (not available). You may use Jost; choose any other typefaces from Google Fonts for display.

LOCKED 3. IMAGES. These are the only images on the page. Use each URL exactly as given, with a descriptive alt text and numeric width and height attributes. Do not use any other image, stock photo, illustration of people, emoji or external image service. You may crop, scale, overlay, mask or animate them. Decorative shapes made with CSS or inline SVG are allowed if they are not people.
${photoList}
Logo (white version on a transparent background, so it only shows on dark or photo grounds; on a light ground set style="background:none;filter:brightness(0)" to show it black): ${anchors.wordmark?.imageUrl ?? 'none'}

LOCKED 4. THE ONLY ACTION IS CALLING. The page has no forms, no booking buttons, no email, no social links, no navigation menu and no outbound links. Every action is a tel: link to ${f.phone}. Show the phone number early and again at the end.

TECHNICAL RULES
- One self-contained HTML file: inline CSS and inline vanilla JavaScript. Google Fonts through a <link> are allowed. No other external scripts, styles or libraries.
- All text content is in the HTML at load and readable with JavaScript off; scripts only enhance. Respect prefers-reduced-motion with a calm fallback. No horizontal scroll from 360px to 1920px wide.
- Include a <title>, a meta description, lang="en", a single <h1> that names the trade and the city, real headings and alt text. Use semantic HTML.
- Label the page near the end: "Redesign concept for Numa Spa. Not the live site."
- Keep the file under about 900 lines.

REFERENCES. Real sites with strong layouts, torn down by us. Use them for layout, rhythm and motion ideas only. Never copy their colours, fonts, wording, imagery or distinctive artwork. You may use several, one, or none.
${referencesBlock()}

Now design and write the page.`
}

async function callOpus(system: string, user: string): Promise<{ text: string; inTok: number; outTok: number; stop: string }> {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set')
  const cap = capUsd()
  if (cap === null) throw new Error('set PITCH_MAX_USD: this trial refuses to run without a spend cap')
  assertUnderCap(ledgerEntries())
  const worst = (user.length / 3.6) * 4 / 1e6 + MAX_TOKENS * 20 / 1e6
  if (spentUsd(ledgerEntries()) + worst > cap) throw new Error(`worst case $${worst.toFixed(2)} would pass the $${cap.toFixed(2)} cap; raise the cap or cut MAX_TOKENS`)
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    signal: AbortSignal.timeout(TIME_LIMIT_MS),
    body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, stream: true, system, messages: [{ role: 'user', content: user }] }),
  })
  if (!res.ok || !res.body) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = '', text = '', inTok = 0, outTok = 0, stop = '', lastDot = 0
  for (;;) {
    let chunk: Awaited<ReturnType<typeof reader.read>>
    try { chunk = await reader.read() } catch (e) {
      // time limit hit: keep what was written and estimate the usage
      process.stderr.write(`\n${e instanceof Error ? e.name : 'error'}: time limit reached, keeping the partial page\n`)
      return { text, inTok, outTok: outTok || Math.ceil(text.length / 3.5), stop: 'aborted: time limit' }
    }
    const { done, value } = chunk
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line.startsWith('data:')) continue
      const ev = JSON.parse(line.slice(5)) as { type: string; message?: { usage?: { input_tokens?: number } }; delta?: { type?: string; text?: string; stop_reason?: string }; usage?: { output_tokens?: number } }
      if (ev.type === 'message_start') inTok = ev.message?.usage?.input_tokens ?? 0
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { text += ev.delta.text ?? ''; if (text.length - lastDot > 8000) { lastDot = text.length; process.stderr.write('.') } }
      if (ev.type === 'message_delta') { outTok = ev.usage?.output_tokens ?? outTok; stop = ev.delta?.stop_reason ?? stop }
    }
  }
  process.stderr.write('\n')
  return { text, inTok, outTok, stop }
}

async function main(): Promise<void> {
  const [outDir, flag] = process.argv.slice(2)
  if (!outDir) { console.log('usage: singleAgentTrial.ts <outDir> [--dry]'); process.exit(1) }
  fs.mkdirSync(outDir, { recursive: true })
  const user = userPrompt()
  fs.writeFileSync(path.join(outDir, 'prompt.txt'), `SYSTEM:\n${SYSTEM}\n\nUSER:\n${user}`)
  console.log(`prompt: ${user.length} chars (about ${Math.round(user.length / 3.6)} tokens)`)
  if (flag === '--dry') return
  const t0 = Date.now()
  const r = await callOpus(SYSTEM, user)
  recordUsage({ stage: 'single-agent', model: MODEL, inputTokens: r.inTok, outputTokens: r.outTok, ms: Date.now() - t0, cached: false })
  fs.writeFileSync(path.join(outDir, 'raw.txt'), r.text)
  const html = r.text.replace(/^```(?:html)?\s*/i, '').replace(/\s*```\s*$/, '').trim()
  fs.writeFileSync(path.join(outDir, 'single-1.html'), html)
  console.log(`done: ${r.inTok} in, ${r.outTok} out, stop ${r.stop}, ${Math.round((Date.now() - t0) / 1000)}s, ${html.length} chars`)
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
