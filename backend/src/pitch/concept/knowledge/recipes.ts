// Style recipes and industry routing from the pitch skill (skill-routing.md and four of its style recipes). A recipe
// is a starting anchor to adapt to the client, never a costume and never two mixed mid-page. Only the recipes that
// were read in full carry detail; the rest of the routing table is carried as names so the model can still pick
// the right school. Palette hex values of the originals are left out: the client's own colours govern.

export interface Recipe { id: string; school: string; vibe: string; type: string; spacing: string; radius: string; motion: string; moves: string[]; avoid: string[] }

export const RECIPES: Readonly<Record<string, Recipe>> = {
  'apple-hig': {
    id: 'apple-hig', school: 'editorial minimalist', vibe: 'generous space, one hero image on a pure ground, one thought per screen',
    type: 'a confident display sans in a firm weight for headlines, a muted grey line beneath, body at about 17px with line-height near 1.47',
    spacing: 'large section breaks (160px and more); headlines breathe', radius: 'moderate (12 / 18 / 22), never sharp, never gummy',
    motion: 'expo-out easing; 350-650ms for layout moves, 150-250ms for hover; never bouncy; a slow Ken Burns on hero imagery is typical',
    moves: ['one large photograph centred on whitespace, about 40% of the hero', 'a big headline with one muted line below and a single understated text-link call to action', 'long vertical sections with one idea each; hairline dividers only', 'numbers set as display characters'],
    avoid: ['gradient meshes or glows', 'several calls to action in the hero', 'card grids of features', 'emoji'],
  },
  'headspace-meditation': {
    id: 'headspace-meditation', school: 'warm humanist', vibe: 'soft, rounded, calming, an approachable expert',
    type: 'a rounded friendly sans at a semi-bold weight; body 16-17px regular; one soft handwritten line at most, for an emotional moment',
    spacing: 'generous', radius: 'large (16 / 24 / 32); buttons are pills', motion: 'gentle and slow, 400-800ms eases; an optional breathing animation on one key element; no bouncy springs',
    moves: ['warm tones even in dark variants', 'rounded containers everywhere', 'calming micro-copy', 'at most two colours per scene'],
    avoid: ['cool palettes', 'sharp corners', 'harsh motion'],
  },
  aesop: {
    id: 'aesop', school: 'editorial minimalist, apothecary refinement', vibe: 'serif copy read as conversation, muted natural tones, literary calm',
    type: 'a single transitional serif at every size in regular and italic weights, paired with one small sans for labels; body 16-18px, line-height about 1.65',
    spacing: 'generous, uneven (8 / 24 / 72 / 120)', radius: 'square edges throughout', motion: 'subtle fades and slow slide-ins around 450ms ease-out',
    moves: ['copy reads like product writing in a literary magazine: long, cadenced sentences, no marketing punch', 'asymmetric layouts: image left with a generous block of copy in the right margin, never centred everything', 'small-caps section labels used sparingly', 'props and product photographed on a warm surface, not smiling models'],
    avoid: ['bold weights', 'pop-up modals', 'lifestyle stock photography of smiling models'],
  },
  'muji-kenya-hara': {
    id: 'muji-kenya-hara', school: 'editorial minimalist, near silence', vibe: 'emptiness as fullness, off-white as a value',
    type: 'a humanist sans in regular weight, never heavy; slightly open tracking; body 15-16px with line-height near 1.8',
    spacing: 'very large (up to 240px between sections); 60-80% of the page is empty', radius: 'none or tiny', motion: 'imperceptible fades of 600-900ms',
    moves: ['content in a narrow column far from the edges', 'one image per screen, small, captioned plainly', 'hairline rules as the only ornament', 'no accent colour or one tiny mark'],
    avoid: ['saturated colour', 'shadows and gradients', 'tabs, accordions, sticky banners'],
  },
}

// Industry routing from the skill, keyed by our sector ids (autoRefs/trades.ts).
export const ROUTING: Readonly<Record<string, { candidates: string[]; note: string }>> = {
  wellness: {
    candidates: ['apple-hig', 'headspace-meditation', 'aesop', 'muji-kenya-hara'],
    note: 'Med spa, aesthetics, skin and wellness. Trust and results: real review counts, physician-supervision credentials and the call action up front; skin-tone inclusive imagery; avoid clinical blue and spa clichés (orchids, stones). Take apple-hig as a starting point made warmer, headspace for softness only; motion at breathing pace; never infantilise. This category judges on aesthetics, so the modern bar matters a lot.',
  },
  clinical: {
    candidates: ['apple-hig', 'headspace-meditation', 'dieter-rams-braun'],
    note: 'Healthcare, dental, clinics. Accessibility is non-negotiable: older audiences, larger body text, AAA contrast where feasible. Calm is not clinical blue by default.',
  },
  hospitality: { candidates: ['aesop', 'monocle-magazine', 'mid-century-modern'], note: 'Appetite and atmosphere come from photography: plan clear photo slots; menus as typography.' },
  'home-trades': { candidates: ['mailchimp-freddie', 'pentagram', 'notion-pre-ai'], note: 'Local services: city and service in the H1, click-to-call first, hours and area clear. Friendly but sharp, never a template.' },
  professional: { candidates: ['pentagram', 'vignelli-swiss-helvetica', 'tufte-dataink'], note: 'Trust is clarity and restraint; credentials and numbers do the work.' },
  creative: { candidates: ['monocle-magazine', 'stripe-press', 'pentagram'], note: 'Editorial hierarchy; the work is the hero; bold type is welcome.' },
  fitness: { candidates: ['headspace-meditation', 'muji-kenya-hara'], note: 'Energy through motion and type scale; never infantilise; real people and real results.' },
}

const FALLBACK = { candidates: ['pentagram', 'mailchimp-freddie'], note: 'Pick the nearest school by audience and intent, not by surface topic, and name the routing choice in the Design Read.' }

function recipeBlock(r: Recipe): string {
  return [
    `${r.id} (${r.school}): ${r.vibe}.`,
    `  type: ${r.type}. spacing: ${r.spacing}. radius: ${r.radius}. motion: ${r.motion}.`,
    `  signature moves: ${r.moves.join('; ')}.`,
    `  avoid: ${r.avoid.join('; ')}.`,
  ].join('\n')
}

export function routingText(sector: string): string {
  const row = ROUTING[sector] ?? FALLBACK
  const detailed = row.candidates.filter(id => RECIPES[id]).map(id => recipeBlock(RECIPES[id]))
  const names = row.candidates.filter(id => !RECIPES[id])
  return [
    `Industry routing: ${row.note}`,
    `Recipe candidates (pick one as a starting anchor, at most two, never mixed mid-page): ${row.candidates.join(', ')}.`,
    ...detailed,
    ...(names.length ? [`(no detail loaded for: ${names.join(', ')}; name them only if you know the school well)`] : []),
  ].join('\n')
}

export const recipeIds = (sector: string): string[] => (ROUTING[sector] ?? FALLBACK).candidates
