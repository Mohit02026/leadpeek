// Design knowledge for the concept call, distilled from the pitch-page-designer skill: its frontend-design guide
// (distinctive, subject-grounded work and the tells of a generated page) and its "modern bar" (what reads as
// current premium web, what reads as dated). Plain text on purpose: the model reads it, code does not parse it.

export const PRINCIPLES: string = [
  'GROUND THE DESIGN IN THE SUBJECT',
  'The trade, its materials and its vernacular are where distinctive choices come from. A design for a laser clinic and one for a family plumber should not be mistaken for each other. Build from this business\'s real facts, people and photographs throughout.',
  '',
  'THE FIRST SCREEN',
  'Open with the most characteristic thing in the subject\'s world, in the form that suits it: a headline, an image, a number, an interactive moment. The default (a big number, a small label, supporting stats, a gradient accent) is the generic answer; use it only if it is truly the best one. A media-led hero (the client\'s best photograph, large, cropped boldly, type beside it or on a solid panel) beats any graphic.',
  '',
  'TYPE CARRIES PERSONALITY',
  'One or two families, clearly distinct if two. The type treatment of a headline is an active part of the design, not a neutral delivery vehicle. Contrast is large: the hero headline is 5 to 8 times the body size, with tight tracking on big sizes. Lines stay under about 80 characters; serif body text gets slightly more line-height than sans.',
  '',
  'DEFAULTS THAT MARK A PAGE AS GENERATED (do not spend free choices on them)',
  '- accenting one word of a headline in italic, bold or a different colour',
  '- all-caps labels, and small labels or eyebrows above every heading',
  '- 01 / 02 / 03 numbering on things that are not a sequence',
  '- fade-and-slide-up on every section, hover effects on every card',
  '- identical rounded cards in a grid with one soft shadow; one radius on everything',
  '- gradient washes, dark gradient scrims over photos, glow or aurora backgrounds',
  '- an arrow appended to every link, middle-dot strings (A · B · C), "WORD — fragment" labels',
  '- three-up icon "why choose us" cards, sliders, full-width map embeds, repeated "Learn more"',
  '- the looks that generated pages cluster on: warm cream ground with a high-contrast serif and a terracotta accent; near-black with one acid accent; broadsheet hairlines with zero radius; the SaaS card kit. Each is legitimate when the brief calls for it, and a default when it does not.',
  '',
  'WHAT READS AS CURRENT PREMIUM WEB',
  '- a refined ground plus one brand colour in a few tones; sections shift tone for rhythm (light, tinted, one deep band); colour comes from photography, not gradients',
  '- a deliberate radius grammar: large on media and feature panels, medium on cards, pills on buttons; consistent by role',
  '- motion with purpose: one smooth hero entrance, short scroll reveals, sticky or scrolling media in one section, a reduced-motion path; one orchestrated moment lands better than scattered effects',
  '- proof as design: real ratings, review counts and credentials set big and confident',
  '- mobile-first conversion: thumb-sized targets, short sections, the call action always in reach',
  '- bento grids only when the content is genuinely varied (a photo, a number, a quote, a list)',
  '',
  'WHAT READS AS DATED',
  'Empty grey placeholder boxes; centred stacks of heading, paragraph and button; tiny grey body text; stock-photo smiles; every section at the same density with no breathing room; heritage looks (Didone display, newspaper hairlines, cream paper, all-text layouts) unless the brand truly is heritage.',
  '',
  'SPEND BOLDNESS IN ONE PLACE',
  'Let one element be the memorable thing and keep everything around it quiet and disciplined. Cut any decoration that does not serve the brief. Visual structure (rules, borders, labels, numbers) must encode information about the content, not decorate it.',
  '',
  'WORDS ARE DESIGN CONTENT',
  'Plain verbs, sentence case, specific over clever, each element doing one job. Copy can make a page feel as templated as the layout does.',
].join('\n')

// This product's own decisions that override the guidance above where they conflict.
export const PRODUCT_RULES: string = [
  'The client\'s own palette, type character, wordmark and photographic style are kept as anchors (they are in <brand_anchors>); departures need a stated reason. Use the guidance above for everything else.',
  'This is a one-page visual pitch, not a rebuilt website: no navigation menu, no forms, no booking links. The single action is the phone number.',
].join('\n')
