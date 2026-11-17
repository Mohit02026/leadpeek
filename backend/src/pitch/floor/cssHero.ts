import type { Tier } from '../types'
import type { Roles } from './cssBase'

// Hero layouts. Photo (A with a hero photo): the text sits on a solid panel
// and the photo sits below it, so no text ever lies on a photo. Art (B, and A
// without a photo): type on the ground, a drawn panel on the accent field.
// Mark (C): short hero with a small drawn mark.

export type HeroKind = 'photo' | 'art' | 'mark'

export const heroKind = (tier: Tier, hasPhoto: boolean): HeroKind => (tier === 'A' && hasPhoto ? 'photo' : tier === 'C' ? 'mark' : 'art')

const common = (r: Roles): string => `
.hero h1{font-size:${r.hero};line-height:.98;max-width:16ch;text-wrap:balance;hyphens:auto}
.hero .lede{max-width:44ch;margin-top:24px;font-size:${r.lede};line-height:1.45}
.hero .btns{margin-top:28px}
.hero .meta{display:flex;flex-wrap:wrap;gap:4px 20px;margin-top:20px;font-size:${r.small}}
`

const photo = (): string => `
.hero.photo{padding-block:var(--pad-2) 0}
.hero.photo .panel{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:32px 48px;align-items:end;padding:var(--edge)}
.hero.photo .lede{margin-top:0}
.hero.photo .shot{margin:0;background:var(--surface);aspect-ratio:16/7;overflow:hidden}
.hero.photo .shot img{width:100%;height:100%;object-fit:cover}
`

const art = (): string => `
.hero.art .wrap{display:grid;grid-template-columns:minmax(0,8fr) minmax(0,4fr);gap:40px 56px;align-items:center}
.hero.art .field{background:var(--accent);color:var(--on-accent);display:grid;place-items:center;padding:var(--edge);min-height:320px;border-radius:var(--radius-image,0)}
.hero.art .field svg{width:min(100%,320px);height:auto}
`

const mark = (): string => `
.hero.mark .wrap{display:grid;grid-template-columns:minmax(0,9fr) minmax(0,3fr);gap:32px 48px;align-items:center}
.hero.mark .field{color:var(--accent-text);justify-self:end}
.hero.mark .field svg{width:min(100%,200px);height:auto}
`

const drawing = (): string => `
.hero svg{fill:none;stroke:currentColor;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}
.hero svg .fine{stroke-width:1.5}
.hero svg .on{fill:currentColor}
.hero svg .d{stroke-dasharray:1;stroke-dashoffset:0;animation:draw 1.2s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(var(--i,0) * 60ms)}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
`

export function heroCss(r: Roles, kind: HeroKind): string {
  const layout = kind === 'photo' ? photo() : kind === 'art' ? art() : mark()
  return `${common(r)}${layout}${drawing()}`
}

export function heroResponsive(r: Roles): string {
  return `
@media (max-width:560px){
  .hero h1{font-size:${r.phoneHero}}
}
@media (max-width:900px){
  .hero.photo .panel,.hero.art .wrap,.hero.mark .wrap{grid-template-columns:minmax(0,1fr)}
  .hero.photo .shot{aspect-ratio:4/3}
  .hero.art .field{min-height:0;padding-block:32px}
  .hero.art .field svg{width:min(70%,260px)}
  .hero.mark .field{justify-self:start}
  .hero.mark .field svg{width:120px}
}
`
}
