import { fontsHref, renderTokensCss } from './kit/buildSystem'
import { seoMeta } from './seo/head'
import type { DesignSystem, Facts, Tier } from './types'
import { baseCss, footerCss, headerCss, roles } from './floor/cssBase'
import { blocksResponsive, contactCss, glanceCss, quotesCss, splitCss } from './floor/cssBlocks'
import { heroCss, heroKind, heroResponsive } from './floor/cssHero'
import type { HeroKind } from './floor/cssHero'
import { header, hero } from './floor/hero'
import type { Present } from './floor/hero'
import { jsonLd } from './floor/jsonld'
import { afterWork, areas, prepare, questions, reviews, services, shownReviews, shownServices } from './floor/lists'
import { FLOOR_SCRIPT } from './floor/script'
import { about, contact, footer, glance } from './floor/sections'
import { floorSystem, headWeight } from './floor/teardowns'
import { attr, esc, metaText, titleText } from './floor/text'

// Card C6: the floor page. Pure and deterministic, no AI: one plain layout per
// tier on the design kit, with a fixed neutral reference per tier. It is what
// ships when the AI build fails the measuring loop or the AI is unavailable.
// A section renders only when Facts has the data for it.

export interface FloorOptions { noindex?: boolean }
export interface FloorResult { html: string; system: DesignSystem }

function css(sys: DesignSystem, tier: Tier, kind: HeroKind): string {
  const r = roles(sys)
  return [
    renderTokensCss(sys), baseCss(r, headWeight(tier)), headerCss(r), heroCss(r, kind), glanceCss(r), splitCss(r),
    quotesCss(r), contactCss(r), footerCss(r), heroResponsive(r), blocksResponsive(),
  ].join('')
}

function head(f: Facts, sys: DesignSystem, tier: Tier, kind: HeroKind, noindex: boolean): string {
  const weights = tier === 'C' ? [400, 600] : [400, 500, 600, 700]
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titleText(f))}</title>
<meta name="description" content="${attr(metaText(f))}">
${seoMeta({ facts: f, title: titleText(f), meta: metaText(f), mode: noindex ? 'preview' : 'launch' })}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${fontsHref(sys, weights)}" rel="stylesheet">
<script type="application/ld+json">${jsonLd(f)}</script>
<style>
${css(sys, tier, kind)}
</style>`
}

function body(f: Facts, p: Present, kind: HeroKind): string {
  const parts = [
    hero(f, p, kind), glance(f), about(f),
    p.services ? services(f) : '', p.reviews ? reviews(f) : '', p.areas ? areas(f) : '',
    prepare(f), questions(f), afterWork(f), contact(f),
  ].filter(Boolean)
  return `<a class="skip" href="#main">Skip to content</a>
${header(f, p)}
<main id="main">
${parts.join('\n')}
</main>
${footer(f)}`
}

export function floorPage(facts: Facts, tier: Tier, opts: FloorOptions = {}): FloorResult {
  const sys = floorSystem(tier)
  const kind = heroKind(tier, facts.photos.hero !== null)
  const present: Present = { services: shownServices(facts).length > 0, reviews: shownReviews(facts).length > 0, areas: facts.areas.length > 0 }
  const html = `<!doctype html>
<html lang="en">
<head>
${head(facts, sys, tier, kind, opts.noindex ?? true)}
</head>
<body>
${body(facts, present, kind)}
<script>
${FLOOR_SCRIPT}
</script>
</body>
</html>
`
  return { html, system: sys }
}
