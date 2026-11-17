import fs from 'node:fs'
import path from 'node:path'
import { Teardown } from '../pitch/types'
import type { DesignSystem } from '../pitch/types'
import { buildSystem, fontsHref, renderTokensCss } from '../pitch/kit/buildSystem'
import type { LintFailure } from '../pitch/kit/kitLint'
import { kitLint } from '../pitch/kit/kitLint'
import { swapTokens } from '../pitch/kit/swapTokens'

// Card C1 done-when check.
// Usage: ts-node --transpile-only src/scripts/kitCheck.ts [out-dir]
// 1. kitLint unit cases (each broken page must fail its rule, the clean one none).
// 2. buildSystem(Sweetgreen teardown, Juan & Only brand): print it, check limits.
// 3. kitLint on v3, then v3 rebuilt on the generated tokens (written to out-dir)
//    so the render eval can run on it: evalPitch.ts <out-dir>/v3_kit.html.

const ROOT = path.resolve(__dirname, '../../..')
const FIX = path.join(ROOT, 'research/pitch-pipeline')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failed = 0
const expect = (ok: boolean, label: string): void => { out(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failed++ }

// ---------- 1. unit cases ----------

const page = (css: string, body: string): string =>
  `<!doctype html><html><head><style>\n${css}\n</style></head><body>${body}</body></html>`

const BASE = `:root { --s1: 14px; --s2: 16px; --s3: 24px; --a: 96px; --b: 64px; --e: 40px; --f: 'Albert Sans', sans-serif; }
body { font-family: var(--f); font-size: var(--s2); }
.plain { padding-block: var(--a); padding-inline: var(--e); }
.box { padding: var(--b) var(--e); background: #102030; color: #FFFFFF; }
h1 { font-size: var(--s3); } small { font-size: var(--s1); }`
const BODY = `<section class="plain"><h1>Title</h1><p>Text <small>note</small></p></section><section class="box"><p>Band</p></section>`

const NINE = Array.from({ length: 9 }, (_, i) => `--n${i}: ${12 + i * 6}px;`).join(' ')
const CASES: Array<{ name: string; html: string; rule: string | null }> = [
  { name: 'clean control page', html: page(BASE, BODY), rule: null },
  {
    name: '9 font sizes', rule: 'font-size-count',
    html: page(`${BASE}\n:root { ${NINE} }\n${Array.from({ length: 9 }, (_, i) => `.t${i} { font-size: var(--n${i}); }`).join('\n')}`,
      BODY + Array.from({ length: 9 }, (_, i) => `<p class="t${i}">x</p>`).join('')),
  },
  { name: 'Inter as identity font', rule: 'font-families', html: page(`${BASE}\nh1 { font-family: 'Inter', sans-serif; }`, BODY) },
  {
    name: 'gradient scrim over hero image', rule: 'gradient-scrim',
    html: page(`${BASE}\n.hero { position: relative; }\n.shade { position: absolute; inset: 0; background: linear-gradient(to top, #000000cc, transparent); }`,
      `<section class="hero"><img src="hero.jpg" alt="Van"><div class="shade"></div></section>${BODY}`),
  },
  {
    name: '3 section paddings (tokens)', rule: null,
    html: page(`${BASE}\n:root { --c: 120px; }\n.tall { padding-block: var(--c); padding-inline: var(--e); }`, `${BODY}<section class="tall"><p>More</p></section>`),
  },
  {
    name: '4 section paddings (tokens)', rule: 'section-padding',
    html: page(`${BASE}\n:root { --c: 120px; --d: 140px; }\n.tall { padding-block: var(--c); padding-inline: var(--e); }\n.tall2 { padding-block: var(--d); }`,
      `${BODY}<section class="tall"><p>More</p></section><section class="tall2"><p>Last</p></section>`),
  },
  {
    name: 'hard-coded padding outside tokens', rule: 'tokens-only',
    html: page(`${BASE}\n.raw { padding-block: 50px; }`, `${BODY}<section class="raw"><p>Raw</p></section>`),
  },
  {
    name: 'text over photo without panel', rule: 'text-over-photo',
    html: page(`${BASE}\n.hero { position: relative; }\n.cap { position: absolute; left: 0; bottom: 0; }`,
      `<section class="hero"><img src="hero.jpg" alt="Van"><div class="cap"><p>Headline</p></div></section>${BODY}`),
  },
]

function runCases(): void {
  out('\n== kitLint unit cases')
  for (const c of CASES) {
    const rules = [...new Set(kitLint(c.html).map(f => f.rule))]
    const ok = c.rule === null ? rules.length === 0 : rules.length === 1 && rules[0] === c.rule
    expect(ok, `${c.name}: expected ${c.rule ?? 'no failures'}, got ${rules.join(', ') || 'no failures'}`)
  }
}

// ---------- 2. generated system ----------

// Juan & Only brand accent: v3's --blue token (index_v3.html :root).
const JUAN = { accent: '#1D4FD7', name: 'Juan & Only Plumber' }

function checkSystem(sys: DesignSystem): void {
  out('\n== generated system (sweetgreen x Juan & Only)')
  out(JSON.stringify(sys, null, 2))
  out('\n== tokens CSS')
  out(renderTokensCss(sys))
  expect(sys.sizes.length <= 7, `sizes <= 7 (${sys.sizes.length}: ${sys.sizes.join(', ')})`)
  expect(sys.families.length <= 2, `families <= 2 (${sys.families.join(', ')})`)
  expect(sys.sectionPadding.length <= 3, `section paddings <= 3 (${sys.sectionPadding.join(', ')})`)
  expect(sys.sizes[sys.sizes.length - 1] / 16 >= 5, `display >= 5x body (${sys.sizes[sys.sizes.length - 1]}px)`)
  const low = sys.contrast.filter(c => c.ratio < (c.pair.includes('(UI)') ? 3 : 4.5))
  expect(low.length === 0, `contrast floors met on ${sys.contrast.length} pairs${low.length ? `: ${low.map(c => `${c.pair} ${c.ratio}`).join(', ')}` : ''}`)
}

// Two references give two different tight steps; each must sit below the others.
function checkPaddings(teardown: Teardown): void {
  out('\n== section paddings (third tight step)')
  const cases: Array<[string, number[], number[]]> = [
    ['sweetgreen (2 paddings)', teardown.sectionPadding, [104, 72, 40]],
    ['variant (2 larger paddings)', [120, 80], [120, 80, 48]],
    ['variant (3 paddings listed)', [120, 80, 48], [120, 80, 48]],
    ['variant (1 padding)', [96], [96]],
  ]
  for (const [label, pads, want] of cases) {
    const sys = buildSystem(Teardown.parse({ ...teardown, sectionPadding: pads }), JUAN)
    const got = sys.sectionPadding
    expect(JSON.stringify(got) === JSON.stringify(want), `${label}: sectionPadding ${got.join('/')} (want ${want.join('/')})`)
    expect(renderTokensCss(sys).includes('--pad-3:') === (got.length === 3), `${label}: --pad-3 emitted only when a third padding exists`)
    if (got.length === 3) expect(got[2] < got[1] && got[1] < got[0], `${label}: third padding is the tightest`)
  }
}

// ---------- 3. v3 and v3 rebuilt ----------

const V3_BLOCKS = [
  /:root \{\n {2}color-scheme: light dark;[\s\S]*?\n\}\n/,
  /@media \(prefers-color-scheme: dark\) \{[\s\S]*?\n\}\n/,
  /@media \(max-width: 1100px\) \{ :root \{[^\n]*\n/,
  /@media \(max-width: 600px\) \{ :root \{[^\n]*\n/,
]

// v3 token -> generated token. --page (outer gutter) has no DesignSystem
// field, so v3's own values are kept for it (see report).
const RENAME: Record<string, string> = {
  '--ground': '--bg', '--ink': '--text', '--line': '--border', '--blue': '--accent', '--blue-ink': '--accent-text',
  '--blue-deep': '--surface', '--on-blue': '--on-accent', '--band': '--surface', '--on-band': '--on-surface',
  '--on-band-muted': '--on-surface-muted', '--pad': '--edge', '--sec': '--pad-1', '--box': '--pad-2',
  '--r-frame': '--radius-card', '--r-img': '--radius-media', '--r-row': '--radius-media',
  '--display': '--font-display', '--body': '--font-body',
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => [`--f${i}`, `--size-${i}`])),
}
const PAGE_GUTTER = ':root { --page: 40px; }\n@media (max-width: 1100px) { :root { --page: 24px; } }\n@media (max-width: 600px) { :root { --page: 16px; } }\n'

function rebuildV3(v3: string, sys: DesignSystem): string {
  const drop = V3_BLOCKS.map(re => { const m = re.exec(v3); if (!m) throw new Error(`v3 block not found: ${re}`); return m[0] })
  return swapTokens(v3, {
    tokensCss: renderTokensCss(sys), drop, rename: RENAME, extraCss: PAGE_GUTTER,
    replace: [['color: #0B1633; }', 'color: var(--accent); }'], ['background: #0B1633; color: #F3F1E8;', 'background: var(--text); color: var(--bg);']],
    fontsHref: fontsHref(sys, [400, 500, 600, 700, 800]),
  })
}

function lintReport(label: string, html: string): LintFailure[] {
  const f = kitLint(html)
  expect(f.length === 0, `kitLint ${label}: ${f.length} failures`)
  for (const x of f) out(`      ${x.rule}: ${x.message}${x.selector ? ` [${x.selector}]` : ''}`)
  return f
}

function main(): void {
  const outDir = process.argv[2] ?? path.join(process.env.TEMP ?? '.', 'kit-check')
  runCases()
  const teardown = Teardown.parse(JSON.parse(fs.readFileSync(path.join(FIX, 'kit-fixtures/sweetgreen.teardown.json'), 'utf8')))
  const sys = buildSystem(teardown, JUAN)
  checkSystem(sys)
  checkPaddings(teardown)
  expect(JSON.stringify(buildSystem(teardown, JUAN)) === JSON.stringify(sys), 'buildSystem is deterministic')
  out('\n== kitLint on pages')
  const v3 = fs.readFileSync(path.join(FIX, 'reference-build/index_v3.html'), 'utf8').replace(/\r\n/g, '\n')
  lintReport('index_v3.html', v3)
  const rebuilt = rebuildV3(v3, sys)
  lintReport('v3 rebuilt on generated tokens', rebuilt)
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'v3_kit.html'), rebuilt)
  out(`\nwrote ${path.join(outDir, 'v3_kit.html')}\nrender eval: npx ts-node --transpile-only src/scripts/evalPitch.ts "${path.join(outDir, 'v3_kit.html')}" "${path.join(outDir, 'eval')}"`)
  out(`\n${failed ? `${failed} check(s) failed` : 'all kit checks passed'}`)
  process.exit(failed ? 1 : 0)
}

main()
