import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { LocalRenderer } from '../pitch/qa/localRenderer'

// Experiment S1: do code detectors agree with what the AI judge found on our five Numa pages?
// First screen only: face and subject coverage by text/panels (OpenCV face model in tools/face, run as a child process).
//   npx tsx src/scripts/checkDesignDetectors.ts

const ROOT = path.resolve(__dirname, '../../..')
const EXP = path.join(ROOT, 'research/pitch-pipeline/trial2/exp')
const TOOLS = path.join(ROOT, 'tools/face')
const WORK = path.join(TOOLS, 'work')
const PY = path.join(TOOLS, '.venv/Scripts/python.exe')

// What the AI judge said about the hero on each page (judge.json): true = covered subject or face.
const PAGES: Array<{ id: string; file: string; judgeHeroCover: boolean }> = [
  { id: 'live-1', file: 'live-1/live-1.html', judgeHeroCover: false },
  { id: 'live-2', file: 'live-2/live-2.html', judgeHeroCover: true },
  { id: 'live-3', file: 'live-3/live-3.html', judgeHeroCover: true },
  { id: 'live-4', file: 'live-4/live-4.html', judgeHeroCover: true },
  { id: 'live-5', file: 'live-5/live-5.html', judgeHeroCover: false },
]
const SCREENS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844 }]

const IMAGES_ONLY = '<style id="__io">html,body{background:#fff!important}body *{visibility:hidden!important}img,picture,video{visibility:visible!important}</style>'
const withCss = (html: string): string => (html.includes('</head>') ? html.replace('</head>', IMAGES_ONLY + '</head>') : IMAGES_ONLY + html)

interface Cover { size: number[]; photoFrac: number; coverOfPhoto: number; salCovered: number | null; faces: Array<{ x: number; y: number; w: number; h: number; score: number; covered: number; coveredPadded: number }>; maxFaceCovered: number | null; error?: string }

async function main(): Promise<void> {
  fs.mkdirSync(WORK, { recursive: true })
  const r = new LocalRenderer()
  try {
    for (const p of PAGES) {
      const html = fs.readFileSync(path.join(EXP, p.file), 'utf8')
      for (const s of SCREENS) {
        const a = await r.screenshot(html, { width: s.width, height: s.height, scheme: 'light' })
        const b = await r.screenshot(withCss(html), { width: s.width, height: s.height, scheme: 'light' })
        const fa = path.join(WORK, `${p.id}-${s.name}-normal.png`), fb = path.join(WORK, `${p.id}-${s.name}-imgonly.png`)
        fs.writeFileSync(fa, Buffer.from(a.base64, 'base64'))
        fs.writeFileSync(fb, Buffer.from(b.base64, 'base64'))
        const out = JSON.parse(execFileSync(PY, [path.join(TOOLS, 'faceCover.py'), fa, fb], { encoding: 'utf8' })) as Cover
        const f = out.faces.map(x => `${Math.round(x.w)}px face ${Math.round(x.covered * 100)}% (padded ${Math.round(x.coveredPadded * 100)}%)`).join(', ') || 'none'
        process.stdout.write(`${p.id} ${s.name.padEnd(7)} judge=${p.judgeHeroCover ? 'COVER ' : 'clear '} photo ${Math.round(out.photoFrac * 100)}% of screen, covered ${Math.round(out.coverOfPhoto * 100)}%, detail covered ${out.salCovered === null ? 'n/a' : Math.round(out.salCovered * 100) + '%'}, faces: ${f}\n`)
      }
    }
  } finally { r.close() }
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
