import type { BrandAnchors } from '../../brand/anchors'

// The 'locked' concept variant (from the designer's second pitch skill): the client's own colours and fonts stay, and the
// page looks current through how they are used. Reference sites and rivals decide layout only.

// Families the client's site commonly loads from Google Fonts. A client face outside this list is not assumed to be
// available; the concept then uses the closest allowed face and names both. serif tells the type-character check.
const SANS = ['Jost', 'Montserrat', 'Poppins', 'Open Sans', 'Lato', 'Nunito', 'Nunito Sans', 'Raleway', 'Work Sans', 'DM Sans', 'Manrope', 'Outfit', 'Urbanist', 'Karla', 'Mulish', 'Source Sans 3', 'Rubik', 'Barlow', 'Josefin Sans', 'Quicksand', 'Cabin', 'Libre Franklin', 'IBM Plex Sans', 'Public Sans', 'Plus Jakarta Sans', 'Lexend', 'Red Hat Display', 'Sora', 'Space Grotesk', 'Archivo', 'Questrial', 'Hind', 'Assistant', 'Heebo', 'Fira Sans', 'Noto Sans', 'PT Sans', 'Ubuntu', 'Oswald', 'Albert Sans', 'Figtree', 'Hanken Grotesk', 'Onest', 'Geist', 'Instrument Sans', 'Schibsted Grotesk']
const SERIF = ['Playfair Display', 'Cormorant Garamond', 'Cormorant', 'Lora', 'Libre Baskerville', 'EB Garamond', 'Merriweather', 'Crimson Text', 'Crimson Pro', 'DM Serif Display', 'DM Serif Text', 'Bodoni Moda', 'Cinzel', 'Spectral', 'Source Serif 4', 'PT Serif', 'Noto Serif', 'Libre Caslon Text', 'Marcellus', 'Prata', 'Vollkorn', 'Alegreya', 'Gilda Display', 'Cardo', 'Rufina', 'Newsreader', 'Gloock', 'Young Serif', 'Literata', 'Fraunces', 'Instrument Serif']

export interface ClientFont { name: string; serif: boolean }

const norm = (s: string): string => s.toLowerCase().replace(/["']/g, '').split(',')[0].replace(/\s+/g, ' ').trim()
const TABLE = new Map<string, ClientFont>([...SANS.map(n => [norm(n), { name: n, serif: false }] as const), ...SERIF.map(n => [norm(n), { name: n, serif: true }] as const)])

export function googleFont(family: string | null | undefined): ClientFont | null {
  return family ? TABLE.get(norm(family)) ?? null : null
}

export interface ClientFonts { display: ClientFont | null; body: ClientFont | null }
export function clientFonts(a: BrandAnchors): ClientFonts {
  return { display: googleFont(a.displayFamily), body: googleFont(a.bodyFamily) }
}

export const TYPE_USAGE = `Type usage (applies to the client's own faces; modernise through scale, weight and spacing, never by swapping faces):
- One confident display size: the hero headline is at least 5 times the body size, with line height 1.0 to 1.15 and slight negative tracking (-0.01 to -0.02em) on large sizes.
- Body 16 to 18px, line height 1.5 to 1.6, measure under about 70 characters.
- Two or three weights at most. Sentence case for headings and buttons; no tracked all-caps buttons or eyebrows.
- A clear size scale (ratio about 1.25 to 1.33) and the same space above and below every heading.`

export const COLOUR_USAGE = `Colour usage (applies to the client's own colours): neutral or tinted grounds, the brand colour on about 10 to 25 percent of the page, the accent kept for the phone action and one detail, deep desaturated shades for bands and text, soft tints for backgrounds. Flat colour only: no gradients, scrims, glows or gradient placeholders.`

function fontLine(role: string, family: string | null, f: ClientFont | null): string {
  if (!family) return `${role}: unknown`
  return f ? `${role}: ${f.name} (${f.serif ? 'serif' : 'sans'}), available on Google Fonts: use exactly "${f.name}"` : `${role}: ${family}, not available on Google Fonts: use the closest allowed face of the same category and add a "typeface" departure naming both faces`
}

export function clientFontsBlock(a: BrandAnchors): string {
  const c = clientFonts(a)
  return `<client_fonts>\n${fontLine('display', a.displayFamily, c.display)}\n${fontLine('body', a.bodyFamily, c.body)}\n</client_fonts>`
}

export const lockedUsage = (): string => `<usage_rules>\n${TYPE_USAGE}\n\n${COLOUR_USAGE}\n</usage_rules>`

// One short line for the builder, so the page itself follows the same usage rules.
export const BUILDER_USAGE = ` Colour and type are the client's own, used with restraint: ${COLOUR_USAGE} ${TYPE_USAGE.replace(/\n- /g, ' ').replace(/^[^:]+:\s*/, '')}`
