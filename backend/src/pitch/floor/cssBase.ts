import type { DesignSystem } from '../types'

// Type roles on the kit's size tokens. The system has at most 7 sizes; each
// role takes the nearest one (ties go to the larger), so pages never use a
// size outside the scale.

export interface Roles { small: string; body: string; lede: string; name: string; title: string; stat: string; hero: string; phoneHero: string }

function nearest(sizes: number[], target: number): string {
  let at = 0
  sizes.forEach((s, i) => {
    const d = Math.abs(s - target)
    const best = Math.abs(sizes[at] - target)
    if (d < best || (d === best && s > sizes[at])) at = i
  })
  return `var(--size-${at + 1})`
}

export function roles(sys: DesignSystem): Roles {
  const s = sys.sizes
  return {
    small: nearest(s, 14), body: nearest(s, 16), lede: nearest(s, 20), name: nearest(s, 24),
    title: nearest(s, 40), stat: nearest(s, 48), hero: `var(--size-${s.length})`, phoneHero: nearest(s, 32),
  }
}

export function baseCss(r: Roles, headWeight: number): string {
  return `
*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:${r.body};line-height:1.6;overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}
a{color:inherit}
img,svg{display:block;max-width:100%}
main section[id]{scroll-margin-top:96px}
h1,h2,h3{margin:0;font-family:var(--font-display);font-weight:${headWeight};line-height:1.08;letter-spacing:-.01em}
p{margin:0}
ul{margin:0;padding:0;list-style:none}
dl,dd{margin:0}
address{font-style:normal}
:focus-visible{outline:3px solid var(--text);outline-offset:3px;border-radius:4px}
.dark :focus-visible{outline-color:var(--on-surface)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.skip{position:absolute;left:16px;top:-72px;z-index:40;background:var(--accent);color:var(--on-accent);padding:12px 20px;min-height:48px;display:inline-flex;align-items:center;border-radius:var(--radius-button,8px);font-weight:600;text-decoration:none}
.skip:focus{top:12px}
.wrap{max-width:var(--max);margin-inline:auto}
main section,header,footer{padding-inline:var(--edge)}
main section{padding-block:var(--pad-2)}
.dark{background:var(--surface);color:var(--on-surface)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;min-width:48px;padding-inline:24px;border-radius:var(--radius-button,8px);background:var(--accent);color:var(--on-accent);font-weight:600;font-size:${r.body};text-decoration:none;text-align:center;transition:background-color .2s,color .2s}
.btn:hover{background:var(--text);color:var(--bg)}
.btn.alt{background:transparent;color:inherit;box-shadow:inset 0 0 0 2px currentColor}
.btn.alt:hover{background:var(--text);color:var(--bg)}
.dark .btn{background:var(--on-surface);color:var(--surface)}
.dark .btn:hover{background:var(--accent);color:var(--on-accent)}
.dark .btn.alt{background:transparent;color:var(--on-surface)}
.dark .btn.alt:hover{background:var(--on-surface);color:var(--surface)}
.btns{display:flex;flex-wrap:wrap;gap:12px 16px}
.link{display:inline-flex;align-items:center;min-height:44px;min-width:44px}
.btn .short{display:none;text-transform:capitalize}
`
}

export function headerCss(r: Roles): string {
  return `
.top{position:sticky;top:0;z-index:30;background:var(--bg);transition:box-shadow .2s}
.top.scrolled{box-shadow:0 1px 0 var(--border)}
.bar{max-width:var(--max);margin-inline:auto;display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:4px 24px;padding-block:10px}
.brand{display:inline-flex;align-items:center;min-height:48px;font-family:var(--font-display);font-size:${r.name};font-weight:700;line-height:1.1;text-decoration:none}
.bar nav{display:flex;flex-wrap:wrap;gap:0 4px}
.bar nav a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding-inline:10px;font-size:${r.small};text-decoration:none;transition:box-shadow .2s}
.bar nav a:hover{text-decoration:underline;text-underline-offset:6px}
.bar nav a[aria-current=true]{box-shadow:inset 0 -3px 0 var(--accent)}
`
}

export function footerCss(r: Roles): string {
  return `
footer{padding-block:48px 56px;border-top:1px solid var(--border);color:var(--muted);font-size:${r.small}}
footer .wrap{display:grid;gap:8px}
footer p{max-width:78ch}
footer .links{display:flex;flex-wrap:wrap;gap:0 8px}
footer .links a{display:inline-flex;align-items:center;min-height:44px;min-width:44px;padding-inline:4px}
`
}
