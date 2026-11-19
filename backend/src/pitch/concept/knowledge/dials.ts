// The skill's Design Read and five dials (web-design-engineer / design-calibration), as text for the concept call.
// The point of a dial is a visible consequence: a number that changes nothing in the page is removed.

export const DIAL_NAMES = ['variance', 'motion', 'density', 'assets', 'fidelity'] as const
export type DialName = (typeof DIAL_NAMES)[number]

export const DESIGN_READ: string = [
  'DESIGN READ (write this before anything else)',
  '- audience: who must understand, trust or act',
  '- visual language: a specific family, such as "warm humanist clinic" or "quiet editorial catalogue". Empty labels such as "modern" or "clean" are not a visual language.',
  '- mode: redesign-preserve (keep the client\'s identity almost as is) or redesign-overhaul (evolve it meaningfully)',
  '- constraints: the brand anchors, the photos and facts supplied, one phone action',
  '',
  'FIVE DIALS (whole numbers 1 to 10; each needs one sentence naming the concrete consequence in this page)',
  '- variance: departure from familiar patterns. 1-3 stable grids and symmetry; 4-6 one or two asymmetric moves and varied rhythm; 7-8 strong art direction, off-grid moments, several layout families; 9-10 experimental, only when comprehension and brand allow.',
  '- motion: meaning carried through time. 1-2 static; 3-4 hover, focus and short entrances; 5-7 sequenced reveals, restrained scroll response; 8-10 cinematic. Every animation must communicate hierarchy, feedback, cause or narrative.',
  '- density: useful information per screen. 1-3 gallery-like, one idea at a time; 4-6 balanced marketing density; 7-8 analytical and comparison-heavy.',
  '- assets: how much the page depends on real imagery. 1-3 type and structure can carry it; 4-6 a few key visuals matter; 7-10 it fails without high-fidelity assets (then inventory the photos before layout, and never hide missing ones with decoration).',
  '- fidelity: how strictly the client\'s identity is preserved. 4-6 adapt recognisable cues and allow meaningful evolution; 7-8 preserve core assets, tokens and signature patterns; 9-10 look native to the existing system.',
  '',
  'PRESETS (starting points): redesign-preserve is variance and motion at most one above the current site, fidelity 9; redesign-overhaul is variance 6-8, motion 4-7, assets 6-9, fidelity 5-7.',
  'CONFLICTS: high variance with high density keeps a stable grid spine and experiments in one layer; high assets with high fidelity uses the client\'s own photographs first. Accessibility (contrast, legibility, reduced motion) overrides every dial.',
].join('\n')
