import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { MOTION_LIBS_JS } from '../pitch/qa/probeMotionLibs'
import type { MotionLibsProbe } from '../pitch/qa/probeMotionLibs'
import { DNA_JS } from './extractSiteDna'
import { mergeDna } from '../pitch/oneShot/mergeDna'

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
