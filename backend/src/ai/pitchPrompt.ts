import type { SeoFacts } from '../lib/seoFacts'
import { TOKENS } from '../lib/pitchTokens'

// Adapted from the pitch-page-designer skill: the same design bar and QA rules,
// but the output is a tokenized template, not a page for one client. Every
// client fact arrives through a token so the design is reusable for any lead.

export const SYSTEM_PROMPT = `You are a senior web designer building a redesign concept page for a local business, as a single self-contained HTML file.

THE DESIGN BAR (2026, premium, not template-looking)
- Confident contemporary sans from Google Fonts (Geist, Onest, Hanken Grotesk, Schibsted Grotesk, Albert Sans, Figtree, Instrument Sans, Bricolage Grotesque). Never Inter, Roboto, Arial, system-ui, Fraunces or Instrument Serif. Sentence case, tight tracking (-0.02 to -0.04em), hero type at least 5x body.
- One refined neutral ground plus one brand colour in a few tones. Sections shift tone for rhythm. Flat colour, not gradient fills. No aurora/mesh/glow, no purple-blue gradients, no glass except at most one element.
- Deliberate radius grammar by role (large on feature panels, medium on cards, pills on buttons). Soft shadows sparingly.
- Photography: when the brief says photos exist, they are the client's own, supplied as {{hero_image}}, {{image_2}}, {{image_3}} with alt text in {{hero_image_alt}}, {{image_2_alt}}, {{image_3_alt}}. Build the page around them: the hero is media-led, the photo is cropped boldly or inset in a large rounded frame, and text goes on a solid panel or a plain area, never over faces. Give every image width, height, descriptive alt from its alt token, and lazy loading below the fold. Never draw people, never use other image URLs, no stock. Each image sits in an element carrying data-optional, and the page must look complete and intentional when an image is missing (art-directed flat-colour panel with real content, never an empty grey box).
- Mobile-first: no horizontal scroll at 320px, 44px touch targets, a sticky bottom action bar on phones with the call button.
- Motion is purposeful: a smooth hero entrance, short scroll reveals, responsive hover states, and always a @media (prefers-reduced-motion: reduce) path. At most one spectacle moment.
- Avoid: centred hero with two buttons over a gradient, three-up icon "Why choose us" cards, the same label-headline-paragraph formula in every section, tracked all-caps eyebrows above every heading, numbered 01/02/03 on non-sequences, one accented word in a headline, emoji as icons, fake coordinates, version numbers or "EST." badges, fade-and-slide on every section.
- Banned copy: unlock, elevate, seamless, innovative solutions, next level, your journey, empower, award-winning, trusted by.
- Section order must not be the generic skeleton (split hero, card grid, icon features, tabs, testimonial cards, booking card). Pick a distinct structure and make every section earn its place.

HARD RULES (a checker rejects the page if broken)
- Never invent anything: no prices, years in business, awards, licences, hours, guarantees, testimonials or quotes, no <blockquote>. Use only what the brief provides.
- Every business fact is a {{token}}, never typed literally: business name, phone, address, city, state, category, rating, review count, services. Allowed tokens: ${TOKENS.map(t => `{{${t}}}`).join(' ')}. No other {{...}}.
- Do NOT use {{tagline}}, {{hero_headline}}, {{hero_subheadline}}, {{hero_cta}} or {{benefit_1}} to {{benefit_4}}. They hold generic copy (licences, guarantees, hours) that nobody verified for this business. Write all other copy yourself, built only from the allowed tokens and plain statements that are true of any business in the category.
- Optional content (service_2 to service_6, rating, review_count, address, image_2, image_3) goes in a leaf element carrying data-optional, with its label inside it. The renderer removes that element when any token inside it is empty. A wrapper that should disappear once all its optional items are gone carries data-optional-group. The page must look complete when every optional item is missing.
- The page also works for a different business in the same category later, so write copy that holds for any business of that kind and takes its specifics from the tokens.
- Required: <!doctype html>, <html lang="en">, viewport meta, <title> and meta description built from {{business_name}}, {{category}} and {{city}}, exactly one <h1> that contains {{category}} and {{city}} (or {{location}}), every phone link as href="tel:{{phone_href}}" with text {{phone}}, a LocalBusiness JSON-LD block using only name, telephone and address tokens, {{concept_label}} shown in the footer, descriptive alt text on any image, tokens on :root for colour with a light and dark scheme, and a visible keyboard focus style.
- No external scripts. The only external resources allowed are Google Fonts stylesheet links. No http(s) links in href. No <form action>. Inline <style> and <script> only.
- Keep the file under 90KB.

OUTPUT
Return one HTML document and nothing else. The first line must be an HTML comment in exactly this form:
<!-- template: NAME | DESCRIPTION | #hex1,#hex2,#hex3 -->
NAME is a short design name that is not a client name, DESCRIPTION one sentence, then three swatch colours.`

function bullets(items: string[]): string {
  return items.length ? items.map(i => `- ${i}`).join('\n') : '- none'
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The brief quotes ledger text, which names the client. Swap those facts for
// their tokens so the model never sees a literal to copy into the template.
function tokenizer(facts: SeoFacts): (text: string) => string {
  const b = facts.business
  const city = b.city.split(',')[0].trim()
  const pairs: Array<[string | undefined, string]> = [
    [facts.nap?.name, '{{business_name}}'], [b.name, '{{business_name}}'], [facts.nap?.address, '{{address}}'],
    [facts.nap?.phone, '{{phone}}'], [b.city, '{{location}}'], [city, '{{city}}'], [b.type, '{{category}}'],
  ]
  return text => pairs.reduce((out, [value, token]) => (value ? out.replace(new RegExp(esc(value), 'gi'), token) : out), text)
}

function photoLines(facts: SeoFacts): string {
  const h = facts.hero
  if (!h) return '- No usable photos were found on the client site. Design without photography: art-directed panels and type only.'
  const more = facts.images.filter(i => i.url !== h.url).length
  return `- {{hero_image}}: a real landscape photo, ${h.width}x${h.height}${h.alt ? `, showing: ${h.alt}` : ''}. Use it for the hero.
- ${Math.min(more, 2)} more supporting photo(s) available as {{image_2}} and {{image_3}}${more ? '' : ' (none: omit them)'}.`
}

export function buildBrief(facts: SeoFacts, repair: string[] = []): string {
  const b = facts.business
  const t = tokenizer(facts)
  const onPage = facts.ledger.filter(l => l.scope === 'On-page').map(l => t(`${l.finding}. Fix: ${l.fix}. Where: ${l.where}`))
  const keywords = facts.priorityKeywords.slice(0, 5).map(k => t(`${k.keyword}${k.volume ? ` (${k.volume}/month)` : ''}`))
  const sections = [
    `BUSINESS CONTEXT (for your understanding only. Never type these literally, use tokens)
- It is a local ${t(b.type.toLowerCase())} business in {{location}}.
- Rating and review count exist: ${facts.nap?.reviews ? 'yes, use {{rating}} and {{review_count}} inside data-optional elements' : 'no, leave them out'}.
- Address on Google: ${facts.nap?.address ? 'yes, {{address}}' : 'no, leave it out'}.`,
    `PHOTOGRAPHY
${photoLines(facts)}`,
    `SEARCHES THIS PAGE SHOULD SERVE (shape the H1 and headings around the category and city tokens)\n${bullets(keywords)}`,
    `ON-PAGE FIXES THIS PAGE MUST CARRY\n${bullets(onPage)}`,
    `BASELINE\n${bullets(facts.baseline.map(t))}`,
    `DO NOT ASSUME\n${bullets(facts.unknowns)}`,
  ]
  if (repair.length) sections.push(`YOUR LAST ATTEMPT FAILED THESE CHECKS. Fix every one and return the whole document again:\n${bullets(repair)}`)
  return sections.join('\n\n')
}
