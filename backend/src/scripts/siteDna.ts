import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { MOTION_LIBS_JS } from '../pitch/qa/probeMotionLibs'
import type { MotionLibsProbe } from '../pitch/qa/probeMotionLibs'
import { DNA_JS } from './extractSiteDna'

// One design record per live site, merged from three code-only sources, with an explicit list of gaps for a model to infer:
//   1. Dembrandt (tools/dembrandt): tokens, frameworks, named animations, readiness steps (hydration, scroll, popups)
//   2. our probe: section structure, runtime animations seen while scrolling, cleaned hero markup
//   3. our motion probe: animation libraries (adapted from mcp-animation-inspector), reveal systems, scroll-time style writes
//   npx tsx src/scripts/siteDna.ts <outDir> <url> [url...]

type Any = Record<string, any>
const ROOT = path.resolve(__dirname, '../../..')
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const DEMB = path.join(ROOT, 'tools/dembrandt/node_modules/dembrandt/dist/index.js')
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))
const safe = async <T>(f: () => Promise<T>): Promise<T | null> => { try { return await f() } catch (e) { process.stderr.write(`  ! ${e instanceof Error ? e.message.slice(0, 120) : e}\n`); return null } }

async function runDembrandt(url: string): Promise<Any | null> {
  const port = 9340 + Math.floor(Math.random() * 400)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'demb-'))
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
  try {
    for (let i = 0; i < 30; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break } catch { /* not up yet */ } await sleep(400) }
    const env = { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', TEMP: process.env.TEMP ?? '', TMP: process.env.TMP ?? '', USERPROFILE: process.env.USERPROFILE ?? '', BROWSER_CDP_ENDPOINT: `http://127.0.0.1:${port}` }
    const out = execFileSync(process.execPath, [DEMB, url, '--json-only'], { env, encoding: 'utf8', timeout: 170000, maxBuffer: 80 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
    return JSON.parse(out) as Any
  } finally { proc.kill() }
}

const hex = (c: Any): string => `${c.normalized} (${c.count}x${c.sources?.[0] ? ', ' + c.sources[0] : ''})`

export interface Coverage { sections: number; runtimeAnims: number; namedAnims: number; libs: string[]; reveal: string[]; scrollWrites: number; colours: number; typeStyles: number; frameworks: string[]; gaps: string[] }

export function mergeDna(url: string, d: Any | null, o: Any | null, m: MotionLibsProbe | null): { md: string; cov: Coverage } {
  const gaps: string[] = []
  const L: string[] = []
  const fw: string[] = (d?.frameworks ?? []).map((f: Any) => f.name)
  const libNames = m ? Object.keys(m.libs) : []
  L.push(`# Design DNA of ${url} (extracted by code; ${o ? o.docHeight + 'px tall' : 'page height unknown'})`)
  L.push(`Stack: ${[...new Set([...fw, ...(m?.reveal ?? []), ...(m?.sliders ?? [])])].join(', ') || 'not detected'}${m && libNames.length ? `. Animation libraries: ${libNames.join(', ')}` : ''}.`)
  if (d) {
    const c = d.colors ?? {}
    L.push('\n## Brand tokens (Dembrandt)')
    L.push(`Colours: primary ${c.semantic?.primary ?? '?'}, background ${c.semantic?.background ?? '?'}, text ${c.semantic?.text ?? '?'}. Palette: ${(c.palette ?? []).slice(0, 8).map(hex).join('; ')}.`)
    const styles: Any[] = d.typography?.styles ?? []
    L.push(`Type (${styles.length} styles; top by use): ${[...styles].sort((a, b) => b.count - a.count).slice(0, 7).map(s => `${s.context} ${s.family} ${s.size} w${s.weight} lh${s.lineHeight}${s.transform && s.transform !== 'none' ? ' ' + s.transform : ''}`).join('; ')}. Custom fonts: ${(d.typography?.sources?.customFonts ?? []).join(', ') || 'none'}; Google fonts: ${(d.typography?.sources?.googleFonts ?? []).slice(0, 5).join(', ') || 'none'}.`)
    L.push(`Radii: ${(d.borderRadius?.values ?? []).slice(0, 6).map((v: Any) => `${v.value} (${v.count}x)`).join(', ') || 'none'}. Shadows: ${(d.shadows ?? []).slice(0, 3).map((s: Any) => s.shadow).join(' | ') || 'none'}. Spacing (common): ${(d.spacing?.commonValues ?? []).slice(0, 8).map((v: Any) => v.px).join(', ') || 'n/a'}.`)
    for (const b of (d.components?.buttons ?? []).slice(0, 4)) { const s = b.states?.default ?? {}; L.push(`Button "${b.text}": bg ${s.backgroundColor}, text ${s.color}, padding ${s.padding}, radius ${s.borderRadius}, ${s.fontSize}/${s.fontWeight}`) }
    L.push(`Logo: ${d.logo?.url ?? 'not found'}. Breakpoints: ${(d.breakpoints ?? []).map((b: Any) => b.px).filter((p: string) => ['480px', '640px', '768px', '1024px', '1200px', '1280px'].includes(p)).join(', ') || 'n/a'}.`)
    if (!(c.palette ?? []).length) gaps.push('No colour palette was extracted: infer the brand colours from the screenshots.')
  } else gaps.push('Dembrandt failed on this site: brand tokens, framework list and button styles are missing; infer them from the screenshots.')

  if (o) {
    L.push('\n## Sections (our probe)')
    if (o.sections.length < 3) gaps.push(`Only ${o.sections.length} section(s) were found on a ${o.docHeight}px page: infer the section structure and layout from the screenshots.`)
    o.sections.forEach((s: Any, i: number) => {
      L.push(`${i + 1}. ${s.id} at y ${s.top}, ${s.height}px, bg ${s.bg}${s.bgImage !== 'none' ? ' + image' : ''}, ${s.images} img, ${s.videos} video. ${s.layout ? `${s.layout.type} ${s.layout.columns} cols (${s.layout.widths.join('/')}).` : 'stacked.'}`)
      for (const h of s.headings.slice(0, 2)) L.push(`   ${h.tag} "${h.text}": ${h.font} ${h.size} w${h.weight} ${h.transform} ${h.align} ${h.color}`)
      for (const ov of s.overlays.slice(0, 1)) L.push(`   overlay ${ov.bg}${ov.image !== 'none' ? ' ' + ov.image : ''} opacity ${ov.opacity}`)
    })
  } else gaps.push('Our structure probe failed: infer sections from the screenshots.')

  L.push('\n## Motion')
  const rt: Any[] = o?.animations ?? []
  for (const a of rt.slice(0, 16)) L.push(`- runtime ${a.kind} "${a.name}" on ${a.target}: ${a.duration}ms ${a.easing}; ${JSON.stringify(a.keyframes).slice(0, 110)}`)
  const named: Any[] = d?.motion?.animations ?? []
  if (named.length) L.push(`Named animations in use (Dembrandt): ${named.map(a => `${a.name} ${a.duration} x${a.count}`).join('; ')}. Common durations: ${(d?.motion?.durations ?? []).slice(0, 4).map((x: Any) => x.value).join(', ')}.`)
  if (m) {
    for (const [k, v] of Object.entries(m.libs)) L.push(`- library ${k}: ${JSON.stringify(v).slice(0, 360)}`)
    if (m.reveal.length) L.push(`- reveal systems: ${m.reveal.join('; ')}`)
    if (m.sliders.length) L.push(`- sliders: ${m.sliders.join(', ')}`)
    if (m.autoplayVideos || m.videoEmbeds.length) L.push(`- video: ${m.autoplayVideos} autoplay/loop videos, embeds: ${m.videoEmbeds.join(', ') || 'none'}`)
    if (m.scrollWrites.length) L.push(`- style and class writes while scrolling (${m.scrollWriteCount} distinct): ${m.scrollWrites.slice(0, 10).join('; ')}`)
  } else gaps.push('Our motion probe failed: infer the motion from the screenshots.')
  const anyMotion = rt.length + named.length + (m ? Object.keys(m.libs).length + m.scrollWriteCount : 0)
  if (!anyMotion) gaps.push('No animation was detected by code. Do not assume none exists: judge motion from the screenshots and keep yours light.')
  if (m && m.reveal.length && !rt.length && !m.scrollWriteCount) gaps.push(`A reveal system is present (${m.reveal.join(', ')}) but its animations were not captured: assume ordinary fade or slide reveals.`)
  if (o?.heroHtml) { L.push('\n## Hero markup (cleaned)'); L.push(o.heroHtml) } else gaps.push('No hero markup was captured.')
  L.push('\n## GAPS: what code could not determine (infer these from the screenshots, and say so)')
  L.push(gaps.length ? gaps.map(g => '- ' + g).join('\n') : '- none')
  const cov: Coverage = { sections: o?.sections.length ?? 0, runtimeAnims: rt.length, namedAnims: named.length, libs: libNames, reveal: m?.reveal ?? [], scrollWrites: m?.scrollWriteCount ?? 0, colours: (d?.colors?.palette ?? []).length, typeStyles: (d?.typography?.styles ?? []).length, frameworks: fw, gaps }
  return { md: L.join('\n'), cov }
}

async function main(): Promise<void> {
  const [outDir, ...urls] = process.argv.slice(2)
  if (!outDir || !urls.length) { console.log('usage: siteDna.ts <outDir> <url> [url...]'); process.exit(1) }
  fs.mkdirSync(outDir, { recursive: true })
  const r = new LocalRenderer()
  const summary: Any[] = []
  try {
    for (const url of urls) {
      const host = new URL(url).hostname
      const t0 = Date.now()
      process.stderr.write(`${host}\n`)
      const d = await safe(() => runDembrandt(url))
      const o = await safe(() => r.probeUrl<Any>(url, 1440, DNA_JS))
      const m = await safe(() => r.probeUrl<MotionLibsProbe>(url, 1440, MOTION_LIBS_JS))
      const { md, cov } = mergeDna(url, d, o, m)
      fs.mkdirSync(path.join(outDir, host), { recursive: true })
      fs.writeFileSync(path.join(outDir, host, 'dna.md'), md)
      fs.writeFileSync(path.join(outDir, host, 'sources.json'), JSON.stringify({ dembrandt: d, ours: o, motion: m }, null, 1))
      summary.push({ host, secs: Math.round((Date.now() - t0) / 1000), mdChars: md.length, ...cov })
      console.log(JSON.stringify({ host, secs: Math.round((Date.now() - t0) / 1000), mdChars: md.length, sections: cov.sections, runtime: cov.runtimeAnims, named: cov.namedAnims, libs: cov.libs.join(','), reveal: cov.reveal.join(';').slice(0, 60), writes: cov.scrollWrites, colours: cov.colours, gaps: cov.gaps.length }))
    }
  } finally { r.close() }
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 1))
}
if (require.main === module) main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
