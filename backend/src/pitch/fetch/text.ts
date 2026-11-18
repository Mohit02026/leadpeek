// Text helpers for the fetch stage: entity decoding, the quote-matching
// normaliser and the placeholder denylist (obstacle O18).

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·',
  laquo: '«', raquo: '»', eacute: 'é', egrave: 'è', agrave: 'à', aacute: 'á', ntilde: 'ñ', ouml: 'ö',
  uuml: 'ü', auml: 'ä', ccedil: 'ç', iacute: 'í', oacute: 'ó', uacute: 'ú', deg: '°', times: '×',
}

function fromCodePoint(n: number, raw: string): string {
  try { return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw } catch { return raw }
}

export function decodeEntities(s: string): string {
  return s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,8}));/g, (raw, dec?: string, hex?: string, name?: string) => {
    if (dec) return fromCodePoint(parseInt(dec, 10), raw)
    if (hex) return fromCodePoint(parseInt(hex, 16), raw)
    return (name !== undefined && NAMED[name.toLowerCase()]) || raw
  })
}

// Builders often double-encode ("&amp;amp;" in alt text and paragraphs), so
// page text is decoded twice. Escaped markup (O18) needs three or more levels
// and still shows an entity afterwards, which isPlaceholder catches.
export const decodeTwice = (s: string): string => decodeEntities(decodeEntities(s))

// Block and title text: whitespace collapsed, nbsp and other unicode spaces
// become one space, zero-width characters dropped, U+FFFD (the site's own
// broken dash, O8/O16) becomes "-". Quotes and dashes are kept as written.
export function cleanText(s: string): string {
  return s
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\uFFFD/g, '-')
    .replace(/[\s\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+/g, ' ')
    .trim()
}

// normalise(text) is what the quote validator applies to BOTH the model's quote
// and the page text before a substring test. Exactly:
//  1. zero-width characters, BOM and soft hyphen are removed;
//  2. U+FFFD becomes "-" (corrupted dash);
//  3. curly single quotes (U+2018 U+2019 U+201A U+201B U+2032) become "'";
//  4. curly double quotes (U+201C U+201D U+201E U+201F U+2033) become '"';
//  5. every dash variant (U+2010 to U+2015, U+2212) becomes "-";
//  6. the ellipsis character (U+2026) becomes "...";
//  7. nbsp and every other unicode space, tab and newline collapse with all
//     other whitespace runs into one space; the result is trimmed.
// Case is NOT changed and entities are NOT decoded here (cleanHtml already did).
export function normalise(text: string): string {
  return cleanText(text)
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
}

// Template filler that must never reach a client page (O18) plus the usual
// demo-testimonial names and builder prompts.
export const PLACEHOLDER = new RegExp([
  'lorem ipsum', 'dolor sit amet', 'aenean eu leo', 'VIDEO_ID', 'your custom text', 'this block is invalid',
  'TAG in your Header/Footer', 'filler@', 'signed in as:', 'reviews coming soon', 'testimonials coming soon',
  'add your (?:own )?(?:text|content|description)', 'enter your (?:text|description|content)', 'insert your (?:text|content)',
  'your text (?:goes )?here', 'click (?:here )?to edit', 'double[- ]click to edit', 'edit this (?:text|section)',
  'write a short description', 'this is a placeholder', 'sample (?:text|testimonial|review)', 'placeholder text',
  '\\bJohn Doe\\b', '\\bJane Doe\\b', 'customer name here', 'client name here', 'your name here', 'testimonial name',
  'enter text here', 'type your text', 'your title here', 'heading goes here',
].join('|'), 'i')

// Escaped or leaked markup, e.g. "head&amp;amp;...lt;link href=".
const MARKUP_LEAK = /&(?:amp|lt|gt|quot);|\blt;[a-z/]|<\/?[a-z][^>]*>|\bhref=|\bsrc=["']|[{};]\s*[.#][\w-]+\s*\{/i

export function isPlaceholder(text: string): boolean {
  return PLACEHOLDER.test(text) || MARKUP_LEAK.test(text)
}
