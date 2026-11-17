import type { Roles } from './cssBase'

// Section blocks below the hero. Grid columns that hold client text use
// minmax(0,1fr) and the body sets overflow-wrap:anywhere, so long names,
// emails and review words cannot widen the page.

export function glanceCss(r: Roles): string {
  return `
.glance{padding-block:0 var(--pad-2)}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));border-block:1px solid var(--border)}
.facts>div{padding:24px 24px 24px 0;min-width:0}
.facts>div+div{padding-left:24px;border-left:1px solid var(--border)}
.facts dt{font-size:${r.small};color:var(--muted)}
.facts dd{margin-top:4px;font-size:${r.name};font-weight:600;line-height:1.25;min-width:0}
.facts dd .sub{display:block;font-size:${r.body};font-weight:400;color:var(--muted)}
.facts dd a{display:inline-flex;align-items:center;min-height:44px;text-decoration:none}
.facts dd a:hover{text-decoration:underline;text-underline-offset:6px}
`
}

export function splitCss(r: Roles): string {
  return `
.split{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:32px 64px;align-items:start}
.head h2{font-size:${r.title};max-width:14ch}
.head p{margin-top:20px;max-width:34ch;color:var(--muted)}
.rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:48px;border-top:1px solid var(--border)}
.rows li{display:flex;flex-direction:column;justify-content:center;gap:2px;min-width:0;min-height:64px;padding-block:14px;border-bottom:1px solid var(--border)}
.rows .name{font-size:${r.lede};font-weight:600;line-height:1.3}
.rows .desc{color:var(--muted)}
.rows .link{text-decoration:none}
.rows .link:hover{text-decoration:underline;text-underline-offset:5px}
.list li{padding-block:14px;border-bottom:1px solid var(--border);max-width:60ch}
.list{border-top:1px solid var(--border)}
.about p+p{margin-top:16px}
.about .text{max-width:60ch;font-size:${r.lede};line-height:1.5}
.about .fine{color:var(--muted)}
`
}

export function quotesCss(r: Roles): string {
  return `
.sec-title{font-size:${r.title};max-width:20ch;margin-bottom:12px}
.sec-intro{max-width:56ch;color:var(--muted);margin-bottom:32px}
.quotes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 56px}
.quotes figure{margin:0;padding-block:24px;border-top:1px solid var(--border);min-width:0}
.quotes blockquote{margin:0;font-size:${r.body};line-height:1.6}
.quotes figcaption{margin-top:12px;font-weight:600;font-size:${r.small}}
.places{display:flex;flex-wrap:wrap;gap:12px}
.places li{padding:10px 18px;min-height:44px;display:inline-flex;align-items:center;border:1px solid var(--border);border-radius:var(--radius-button,8px);font-size:${r.lede};font-weight:500}
`
}

export function contactCss(r: Roles): string {
  return `
.contact{padding-block:var(--pad-1)}
.contact .wrap{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:40px 64px;align-items:start}
.contact h2{font-size:${r.title};margin-bottom:20px}
.contact .tel{display:inline-flex;align-items:center;min-height:44px;font-size:${r.stat};font-weight:700;line-height:1.1;text-decoration:none;overflow-wrap:anywhere}
.contact .tel:hover{text-decoration:underline;text-underline-offset:8px}
.contact .btns{margin-top:28px}
.contact .muted{color:var(--on-surface-muted)}
.details{border-top:1px solid color-mix(in srgb,var(--on-surface) 30%,transparent)}
.details>div{display:grid;grid-template-columns:7rem minmax(0,1fr);gap:16px;padding-block:14px;border-bottom:1px solid color-mix(in srgb,var(--on-surface) 30%,transparent)}
.details dt{color:var(--on-surface-muted);font-size:${r.small}}
.details dd{min-width:0}
.details a{display:inline-flex;align-items:center;min-height:44px}
.details ul li{padding-block:2px}
`
}

export function blocksResponsive(): string {
  return `
@media (max-width:900px){
  .split,.contact .wrap{grid-template-columns:minmax(0,1fr)}
  .rows,.quotes{grid-template-columns:minmax(0,1fr)}
  .facts>div,.facts>div+div{padding:20px 0;border-left:0}
  .facts>div+div{border-top:1px solid var(--border)}
}
@media (max-width:860px){
  .bar{grid-template-columns:minmax(0,1fr) auto}
  .bar nav{grid-column:1/-1;grid-row:2}
}
@media (max-width:600px){
  .btn .long{display:none}
  .btn .short{display:inline}
  .details>div{grid-template-columns:5rem minmax(0,1fr)}
}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  *,*::before,*::after{transition:none!important;animation:none!important}
}
`
}
