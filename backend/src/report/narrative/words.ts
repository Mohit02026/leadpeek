// Word lists the narrative validator and the fallback share. Kept apart so the
// rules read as logic and the lists read as data.

// Words that may start a sentence without being a name. A capitalised word in
// the middle of a sentence is always checked against the data; at the start it
// is checked only when it is not on this list.
export const COMMON_WORDS = new Set(`
a about above across add after again all almost already also although always an and another any anyone anything are around as ask at away
back be because before behind being below best better between big both but by call can check claim clean close closed come compare
confirm correct could count cut daily day do does done down each easy either else end enough even every everyone everything exactly
fair far few find first fix for found free from full get give go going gone good google got great had has have he help her here hers him his
how however if in instead into is isn it its it's just keep know last later leave less let let's like likely list little long look looks
lot make many map match matching may maybe me merge might mine more most much must my near need never new next no nobody none nor not
nothing now of off often ok okay old on once one only open or other others our out over own page pages part past people per pick place
plain plan point points pull put quick quickly rank ranks rarely rather read real really reply report reviews right run same say search
second see send set several she should show shows since slow so some someone something soon start step still stop strong such sure take
tell than thanks that thats that's the their theirs them then there these they they're thing things think this those though three through
till time to today together too top two under until up us use used using very want was we we're we've week weekly well went were what
when where whether which while who whole why will with within without won't work works would yes yet you you're your yours
about above also because both clear details each either fewer first get gets good here high instead lead leads low main match more
most none only other our real same short some still strong ten then three top where whether which while who whom whose why
add ask build change check choose claim close compare correct create do ensure fill find fix follow get give keep link list look make
match merge move name note open pick point post publish pull put read reply report request review run send set share show sort start
stop take test track update use watch write
earn win rebuild strengthen improve shorten remove replace submit expand rewrite grow raise lift
answer answers area authority backlinks booking business city clinic clinics code country data date directory doors door duplicate
email example finding findings grid grids headline here homepage house link links listing listings location locations map maps
number numbers online owner phone phones photos plan priority profile profiles question questions rating ratings review
schedule search searches section site sites step steps suite team text treatment treatments website
`.split(/\s+/).filter(Boolean))

// Brand and product words that are not business names. A word here is accepted
// as written. CMS and tool names are left out on purpose: the report data does
// not say which CMS a site runs on, so naming one would be a guess.
export const FIXED_WORDS = new Set([
  'google', 'maps', 'chatgpt', 'perplexity', 'gemini', 'claude', 'yelp', 'bing', 'facebook', 'instagram',
  'localbusiness', 'ai', 'seo', 'nap', 'url', 'cta', 'faq', 'pdf', 'ok',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'day', 'days', 'week', 'weeks', 'month', 'months', 'year', 'years', 'q1', 'q2', 'q3', 'q4',
])

// Numbers that are Exchange Four process facts and not measurements: the kickoff call is 30 minutes (Spec page 11).
export const FIXED_NUMBERS: readonly number[] = [30]

export const NUMBER_WORDS: Readonly<Record<string, number>> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
}

export const BANNED_PHRASES: ReadonlyArray<{ re: RegExp; why: string }> = [
  { re: /\bguarantee[ds]?\b|\bguaranteeing\b/i, why: 'promises a result ("guarantee")' },
  { re: /\bwill\s+(?:rank|outrank|be\s+(?:number\s+one|#\s?1|first|on\s+top)|appear|dominate|win|get\s+you)\b/i, why: 'predicts a ranking ("will rank")' },
  { re: /\bwe(?:\s+will|'ll|’ll)\s+(?:get|put|make)\s+you\s+(?:to\s+)?(?:#|number|the\s+top|page\s+one|first)/i, why: 'promises a position' },
  { re: /\b(?:skyrocket\w*|supercharg\w*|dominat\w*|game[- ]?chang\w*|revolutioni[sz]\w*|cutting[- ]edge|world[- ]class|seamless\w*|leverag\w*|unlock\w*)\b/i, why: 'hype word' },
]

// Contrast frames the voice rules ban: "not just X", "not only X", "X, not Y but Z", "is not X but Y".
export const CONTRAST_FRAMES: readonly RegExp[] = [
  /\bnot\s+(?:just|only|merely|simply)\b/i,
  /\b(?:is|are|was|were|isn['’]t|aren['’]t|it['’]s|that['’]s|this\s+is)\s+not\s+[^.;:!?]{1,60}?\bbut\b/i,
  /\bnot\b[^.;:!?]{1,50},\s*but\b/i,
]

// Phrases that assert who owns or controls a business or listing.
export const OWNER_CLAIM = /\b(?:owns?|owned|owner|ownership|belongs?\s+to|run\s+by|operated\s+by|managed\s+by|controlled\s+by|former\s+names?|old\s+names?|your\s+(?:old|former|previous)|is\s+yours|is\s+theirs|isn['’]t\s+yours|is\s+not\s+yours)\b/i

// Wording that makes an owner statement conditional or says we did not confirm it.
export const HEDGE = /\b(?:we\s+have\s+not\s+confirmed|we\s+haven['’]t\s+confirmed|not\s+confirmed\s+who\s+owns|we\s+do\s+not\s+know\s+who\s+owns|we\s+don['’]t\s+know\s+who\s+owns|if\s+(?:it['’]s|it\s+is|they['’]re|they\s+are|that['’]s|that\s+is)\s+(?:a\s+(?:former|old)\s+name\s+of\s+)?yours|if\s+(?:it|they|that)\s+(?:isn['’]t|is\s+not|aren['’]t|are\s+not)\s+yours)\b/i

// Hype that overlaps the claim rules: "best" is allowed only inside a restated question or a quote.
export const BEST_WORD = /\bbest\b/gi
