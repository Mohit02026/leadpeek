import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { DESIGN_JS } from '../pitch/qa/probeDesign'
import type { DesignProbe } from '../pitch/qa/probeDesign'
import { seoGateFailures } from '../pitch/seo/gate'
import { loadTrialInput } from '../pitch/trial/inputs'
import { finalise } from './loopMeasure'

// Measures the client's real homepage and our generated pages with the same code checks. No model.
//   npx tsx src/scripts/compareSites.ts

const ROOT = path.resolve(__dirname, '../../..')
const EXP = path.join(ROOT, 'research/pitch-pipeline/trial2/exp')
const OUT = path.join(EXP, 'compare')
const FACE_PY = path.join(ROOT, 'tools/face/.venv/Scripts/python.exe')
const FACE_SCRIPT = path.join(ROOT, 'tools/face/faceCover.py')
const IMAGES_ONLY = '<style id="__io">html,body{background:#fff!important}body *{visibility:hidden!important}img,picture,video{visibility:visible!important}</style>'
const shifted = (html: string, y: number, extra = ''): string => html.replace('</head>', `<style>html{transform:translateY(-${y}px)!important}</style>${extra}</head>`)

const SITE_JS = String.raw`(() => {
  const vh = innerHeight, vw = innerWidth;
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05; };
  const inFold = (e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw; };
  const phoneRe = /\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4}/;
  const label = (e) => (e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 26);
  const fold = [...document.querySelectorAll('a[href],button,[role=button],input[type=submit]')].filter((e) => vis(e) && inFold(e));
  let phoneFold = false;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (!phoneRe.test(n.nodeValue)) continue; const p = n.parentElement; if (p && vis(p) && inFold(p)) { phoneFold = true; break; } }
  const imgs = [...document.images];
  return {
    vw, docH: document.documentElement.scrollHeight, dom: document.getElementsByTagName('*').length,
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)),
    imgs: imgs.length, noAlt: imgs.filter((i) => !i.hasAttribute('alt') || i.alt.trim() === '').length,
    links: document.querySelectorAll('a[href]').length, tel: document.querySelectorAll('a[href^="tel:"]').length,
    forms: document.forms.length, scripts: document.scripts.length, styles: document.querySelectorAll('link[rel=stylesheet],style').length,
    requests: performance.getEntriesByType('resource').length,
    foldActions: fold.map(label).filter(Boolean).slice(0, 12), phoneInFold: phoneFold,
    overflowX: document.documentElement.scrollWidth > vw + 1,
    fonts: [...new Set([...document.querySelectorAll('h1,h2,h3,p,a,li,span')].slice(0, 400).map((e) => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim()))].slice(0, 8),
  };
})()`

interface Site { id: string; label: string; html: string; launch: string }
interface SiteOut { vw: number; docH: number; dom: number; h1: string[]; imgs: number; noAlt: number; links: number; tel: number; forms: number; scripts: number; styles: number; requests: number; foldActions: string[]; phoneInFold: boolean; overflowX: boolean; fonts: string[] }
interface FaceOut { photoFrac: number; salCovered: number | null; maxFaceCoveredPadded: number | null; faces: unknown[] }

async function main(): Promise<void> {
  fs.mkdirSync(path.join(OUT, 'work'), { recursive: true })
  const { facts } = loadTrialInput('numaspa.com')
  const origRaw = fs.readFileSync(path.join(ROOT, 'research/pitch-pipeline/golden/numaspa.com/pages/01-home.html'), 'utf8')
  const orig = origRaw.replace(/<head([^>]*)>/i, '<head$1><base href="https://numaspa.com/">')
  const mine = (f: string): { html: string; launch: string } => { const h = fs.readFileSync(path.join(EXP, f), 'utf8'); return { html: h, launch: finalise(h, facts).launch } }
  const s1 = mine('single-1/single-1.html'), s2 = mine('single-2/page-2.html'), s3 = mine('beat-1/page-1.html')
  const all: Site[] = [
    { id: 'original', label: "client's real homepage", html: orig, launch: orig },
    { id: 'trial-1', label: 'trial 1 (first one-shot)', html: s1.html, launch: s1.launch },
    { id: 'trial-2', label: 'trial 2 (loop result)', html: s2.html, launch: s2.launch },
    { id: 'beat-1', label: 'beat-it run', html: s3.html, launch: s3.launch },
  ]
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean)
  const sites = only.length ? all.filter(s => only.includes(s.id)) : all
  const r = new LocalRenderer()
  const prev = fs.existsSync(path.join(OUT, 'metrics.json')) ? (JSON.parse(fs.readFileSync(path.join(OUT, 'metrics.json'), 'utf8')) as Record<string, unknown>) : {}
  const results: Record<string, unknown> = { ...prev }
  try {
    for (const s of sites) {
      const seo = seoGateFailures(s.launch, facts, 'launch')
      const cats: Record<string, number> = {}
      for (const f of seo) cats[String(f.check)] = (cats[String(f.check)] ?? 0) + 1
      const d = await r.probe<SiteOut>(s.html, 1440, SITE_JS)
      const m = await r.probe<SiteOut>(s.html, 390, SITE_JS)
      const design = await r.probe<DesignProbe>(s.html, 1440, DESIGN_JS)
      const unbalanced = design.sections.filter(x => x.imbalance && x.imbalance.diff >= 250 && x.imbalance.ratio <= 0.7).length
      const eager = s.html.replace(/loading=["']lazy["']/g, 'loading="eager"')
      let faceFlags = 0, subjFlags = 0, slices = 0, hasPhoto = 0
      for (let y = 0; y < Math.min(d.docH - 200, 9000); y += 700) {
        const a = await r.screenshot(shifted(eager, y), { width: 1440, height: 900, scheme: 'light' })
        const b = await r.screenshot(shifted(eager, y, IMAGES_ONLY), { width: 1440, height: 900, scheme: 'light' })
        const fa = path.join(OUT, 'work', `${s.id}-${y}-n.png`), fb = path.join(OUT, 'work', `${s.id}-${y}-i.png`)
        fs.writeFileSync(fa, Buffer.from(a.base64, 'base64')); fs.writeFileSync(fb, Buffer.from(b.base64, 'base64'))
        const o = JSON.parse(execFileSync(FACE_PY, [FACE_SCRIPT, fa, fb], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as FaceOut
        slices++
        if (o.photoFrac > 0.02) hasPhoto++
        if ((o.maxFaceCoveredPadded ?? 0) >= 0.1) faceFlags++
        else if ((o.salCovered ?? 0) >= 0.3 && o.photoFrac >= 0.25) subjFlags++
      }
      results[s.id] = { label: s.label, htmlKB: Math.round(s.html.length / 1024), seoFailures: seo.length, seoByCheck: cats, desktop: d, phone: m, unbalancedSections: unbalanced, slices, slicesWithImgPhotos: hasPhoto, faceFlaggedSlices: faceFlags, subjectFlaggedSlices: subjFlags }
      console.log(`done ${s.id}`)
    }
  } finally { r.close() }
  fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 1).slice(0, 6000))
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
