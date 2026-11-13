import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import pool from '../db/client'
import { RUBRIC } from '../ai/pitchRubric'
import { evalStatic } from '../lib/pitchEval'
import type { EvalResult } from '../lib/pitchEval'
import { fillTokens, tokenValues } from '../lib/pitchFill'
import type { LeadPage } from '../lib/pitchFill'

// Usage: ts-node --transpile-only src/scripts/evalPitch.ts <lead-page-slug> [out-dir]
// Scores the newest saved AI template against the rubric: static checks on the
// HTML, measured checks in headless Chrome, and a list of what only a person can
// judge. Local tool: it needs Chrome (CHROME_PATH or the Windows default).

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
// Every width a real device uses, from a small phone to a wide monitor.
const WIDTHS = [320, 390, 600, 768, 900, 1024, 1180, 1440, 1920]

const MEASURE = `
function parse(c){var m=/rgba?\\(([^)]+)\\)/.exec(c);if(m){var p=m[1].split(/[ ,\\/]+/).map(Number);return [p[0],p[1],p[2],p.length>3?p[3]:1]}
m=/color\\(srgb ([^)]+)\\)/.exec(c);if(m){p=m[1].split(/[ \\/]+/).map(Number);return [p[0]*255,p[1]*255,p[2]*255,p.length>3?p[3]:1]}return null}
function lum(c){var a=c.slice(0,3).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*a[0]+.7152*a[1]+.0722*a[2]}
function bg(el){while(el){var c=parse(getComputedStyle(el).backgroundColor);if(c&&c[3]>.9)return c;el=el.parentElement}return [255,255,255,1]}
function measure(f,w,h){var d=f.contentDocument,de=d.documentElement,out={w:w,overflow:de.scrollWidth>de.clientWidth+1,tapFails:[],contrastFails:[],minContrast:21};
[].slice.call(d.querySelectorAll('a[href],button')).forEach(function(e){var r=e.getBoundingClientRect();if(r.width&&!e.closest('p')&&Math.min(r.width,r.height)<44)out.tapFails.push((e.className||e.tagName)+':'+Math.round(Math.min(r.width,r.height)))});
[].slice.call(d.querySelectorAll('body *')).forEach(function(e){var t=[].slice.call(e.childNodes).some(function(n){return n.nodeType===3&&n.textContent.trim()});if(!t)return;
var cs=getComputedStyle(e),fg=parse(cs.color);if(!fg)return;var b=bg(e),big=parseFloat(cs.fontSize)>=24||(parseFloat(cs.fontSize)>=18.66&&+cs.fontWeight>=700);
var l1=lum(fg)+.05,l2=lum(b)+.05,ratio=Math.max(l1,l2)/Math.min(l1,l2);out.minContrast=Math.min(out.minContrast,ratio);if(ratio<(big?3:4.5))out.contrastFails.push((e.className||e.tagName)+':'+ratio.toFixed(1))});
var h1=d.querySelector('h1');if(h1){var r=h1.getBoundingClientRect();out.h1Fold=r.top>=0&&r.bottom<=h}return out}`

// Every width is measured in both colour schemes: the light copy has the page's
// dark-scheme block removed, so a contrast failure in either one is caught.
const SCHEMES = ['filled.html', 'filled_light.html']

function probe(widths: number[], height: number): string {
  const jobs = SCHEMES.flatMap(src => widths.map(w => ({ src, w })))
  const frames = jobs.map((j, i) => `<iframe id="f${i}" src="${j.src}" style="display:block;width:${j.w}px;height:${height}px;border:0"></iframe>`).join('')
  return `<!doctype html><body style="margin:0">${frames}<script>${MEASURE}
var done=0,res=[];${JSON.stringify(jobs.map(j => j.w))}.forEach(function(w,i){var f=document.getElementById('f'+i);f.onload=function(){setTimeout(function(){res[i]=measure(f,w,${height});if(++done===${jobs.length})document.title=JSON.stringify(res)},1500)}})</script>`
}

interface Measured { w: number; overflow: boolean; tapFails: string[]; contrastFails: string[]; minContrast: number; h1Fold?: boolean }

function chrome(args: string[]): string {
  const r = spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', `--user-data-dir=${path.join(process.env.TEMP ?? '.', 'pitch-eval-profile')}`, ...args], { encoding: 'utf8', timeout: 120_000 })
  return r.stdout + r.stderr
}

function renderResults(m: Measured[]): EvalResult[] {
  const worst = Math.min(...m.map(x => x.minContrast))
  return [
    { id: 'overflow', ok: !m.some(x => x.overflow), detail: [...new Set(m.filter(x => x.overflow).map(x => `${x.w}px`))].join(', ') ? `overflows at ${[...new Set(m.filter(x => x.overflow).map(x => `${x.w}px`))].join(', ')}` : 'none' },
    { id: 'tap', ok: m.every(x => !x.tapFails.length), detail: m.flatMap(x => x.tapFails).slice(0, 4).join(', ') || 'all 44px or larger' },
    { id: 'contrast', ok: m.every(x => !x.contrastFails.length), detail: `lowest ${worst.toFixed(1)}:1${m.flatMap(x => x.contrastFails).length ? `; failing ${[...new Set(m.flatMap(x => x.contrastFails))].slice(0, 4).join(', ')}` : ''}` },
    { id: 'fold', ok: m.every(x => x.h1Fold !== false), detail: m.map(x => `${x.w}px ${x.h1Fold ? 'visible' : 'below fold'}`).join(', ') },
  ]
}

async function main(): Promise<void> {
  const [slug, outArg] = process.argv.slice(2)
  const out = outArg ?? path.join(process.env.TEMP ?? '.', 'pitch-eval')
  fs.mkdirSync(out, { recursive: true })
  // A .html path scores a finished, standalone page (no tokens to fill).
  const standalone = !!slug && slug.toLowerCase().endsWith('.html')
  const tpl = standalone
    ? { id: 'file', name: path.basename(slug), html: fs.readFileSync(slug, 'utf8') }
    : (await pool.query('SELECT id, name, html FROM html_templates ORDER BY created_at DESC LIMIT 1')).rows[0] as { id: string; name: string; html: string } | undefined
  const lead = standalone ? undefined : (await pool.query('SELECT page_content FROM leads WHERE page_slug = $1', [slug])).rows[0] as { page_content: LeadPage } | undefined
  if (!tpl || (!standalone && !lead)) { console.error('Need a saved template and a lead page slug, or a path to a .html file'); process.exit(1) }

  fs.writeFileSync(path.join(out, 'filled.html'), standalone || !lead ? tpl.html : fillTokens(tpl.html, tokenValues(lead.page_content)))
  const filled = fs.readFileSync(path.join(out, 'filled.html'), 'utf8')
  fs.writeFileSync(path.join(out, 'filled_light.html'), filled.replace(/@media \(prefers-color-scheme: dark\) \{[\s\S]*?\n\}\n/, ''))
  fs.writeFileSync(path.join(out, 'probe.html'), probe(WIDTHS, 800))
  const dom = chrome(['--window-size=1300,2500', '--virtual-time-budget=15000', '--dump-dom', `file:///${path.join(out, 'probe.html').replace(/\\/g, '/')}`])
  const raw = /<title>([\s\S]*?)<\/title>/.exec(dom)?.[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  const measured = raw ? JSON.parse(raw) as Measured[] : []
  const file = (n: string) => `file:///${path.join(out, 'filled.html').replace(/\\/g, '/')}`.replace('filled.html', n)
  chrome(['--hide-scrollbars', '--window-size=1280,1600', '--virtual-time-budget=10000', `--screenshot=${path.join(out, 'desktop.png')}`, file('filled.html')])

  const results = [...evalStatic(tpl.html), ...(measured.length ? renderResults(measured) : [])]
  console.log(`\nTemplate "${tpl.name}" scored against the rubric\n`)
  let mustFail = 0
  for (const c of RUBRIC) {
    const r = results.find(x => x.id === c.id)
    const status = c.checker === 'human' ? 'HUMAN' : !r ? 'MISSING' : r.ok ? 'PASS' : 'FAIL'
    if (c.must && (status === 'FAIL' || status === 'MISSING')) mustFail += 1
    console.log(`${status.padEnd(7)} ${c.must ? 'must  ' : 'should'} ${c.title}${r && status !== 'PASS' ? `  [${r.detail}]` : ''}`)
  }
  const auto = RUBRIC.filter(c => c.checker !== 'human')
  const passed = auto.filter(c => results.find(x => x.id === c.id)?.ok).length
  console.log(`\n${passed}/${auto.length} automatic criteria pass, ${mustFail} must-have failures. ${mustFail ? 'NOT USABLE.' : 'Automatic gate passed; the human checks still decide.'}\nFiles: ${out}`)
  process.exit(0)
}

main().catch(err => { console.error(err); process.exit(1) })
