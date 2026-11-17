// Few-shot examples for the director prompt. The businesses are invented and
// none of them is a client; they show the shape and the level of concreteness
// of a good brief, and what the validator rejects. Kept compact on purpose:
// a fragment per example, never a full brief to copy.

export const DIRECTOR_EXAMPLES = `<examples>
<note>These examples illustrate the pattern only. The businesses are invented. Never reuse their names, archetype adaptations, layouts, colours or wording; every value in your brief comes from this client's data.</note>

<example name="type-led trade, no photos">
<situation>Harlow Lock and Key, locksmith, tier B. No hero photo. Facts: phone, 6 services, 4 areas, hours. Offered archetypes: index-list, spec-sheet, type-poster-figure, stacked-bands.</situation>
<good>
{"heroArchetype": "index-list: the six lock services run as numbered full-width rows under a two-line H1; the phone closes row 1 at the right edge because callers scan for it first.",
 "rhythm": "Hero and services share the warm paper ground with rows divided by spacing, not rules. The areas section drops to one deep ink band, the only dark ground on the page. Contact returns to paper at half the density of the hero.",
 "accentHex": "#B4441B", "accentSource": "references", "accentFrom": "rust #B4441B from the primary reference palette; phone link and focus ring only",
 "sections": [{"id": "services", "kind": "services", "layout": "definition-stack | six service names in columns 1-4 in the display face, one scope line each in columns 6-12, rows separated by spacing only", "interaction": "faq-accordion"},
  {"id": "areas", "kind": "areas", "layout": "multi-column-text | four plain text columns on the ink band, one area per line, city first in the heavier weight, 96px band padding", "padding": "tight"},
  {"id": "contact", "kind": "contact", "layout": "spec-table | label column 3 of 12, value column 4-9; phone, hours and areas as rows; nothing in columns 10-12", "padding": "airy"}]}
</good>
<rejected reason="services and contact are both ruled lists (index-list, spec-table), so the page reads as one spec sheet; the services section is an index-list row set that restates the contact rows.">
{"sections": [{"id": "services", "kind": "services", "layout": "index-list | six numbered rows, service name left, one-line scope right, rules between rows"},
  {"id": "contact", "kind": "contact", "layout": "spec-table | label column 3 of 12, value column 4-9; phone, hours and areas as rows"}]}
</rejected>
<rejected reason="'big-bold-hero' is not an offered archetype id and 'big' is an adjective, not a composition; two neighbours share the oversized-type family; the layout detail names no columns or positions.">
{"heroArchetype": "big-bold-hero: huge headline with a hairline under it",
 "sections": [{"id": "hero", "kind": "hero", "layout": "oversized-type | giant words"}, {"id": "services", "kind": "services", "layout": "oversized-type | giant service names with hairlines"}]}
</rejected>
</example>

<example name="photo-led wellness site">
<situation>Still Water Float Studio, tier A. Hero photo 2400x1600, float room with a pale wall on the left, colors ["#2F4A52", "#D9CFC1", "#8FA9A3"]. Offered: framed-colour-field, full-bleed-panel, inset-caption, split-oversized-crop.</situation>
<good>
{"heroArchetype": "framed-colour-field: the float-room photo hangs right of centre at 60% width on a #D9CFC1 field taken from the room's wall; the H1 sits on the field to its left, level with the photo's top edge.",
 "accentHex": "#2F4A52", "accentSource": "hero-photo", "accentFrom": "deep teal #2F4A52 of the water in the hero photo; buttons and the phone link",
 "sections": [{"id": "services", "kind": "services", "layout": "sticky-label | 'Sessions' label sticky in columns 1-3 while session rows scroll in columns 5-12, one row per service with a one-line description", "interaction": "hover-reveal-list"}]}
</good>
<rejected reason="#7C3AED is violet and no hero-photo colour or reference colour is violet, so the accent is invented; the rhythm is mood words, not how grounds and density alternate.">
{"accentHex": "#7C3AED", "accentSource": "hero-photo", "accentFrom": "calming purple", "rhythm": "Airy, calm and elegant throughout."}
</rejected>
</example>

<example name="portfolio site">
<situation>Mara Ilic Ceramics, tier A. Hero photo 2000x1333 plus 4 supporting photos of finished pieces. Offered: collage-grid, centred-object, inset-caption, split-oversized-crop.</situation>
<good>
{"heroArchetype": "collage-grid: hero photo across columns 1-7 and two rows, two supporting photos stacked in 9-12, the H1 in the empty cell under them on the ground colour.",
 "sections": [{"id": "gallery", "kind": "gallery", "layout": "mosaic | five photos at three sizes on a 12-column grid, captions under each at caption size, one photo bleeds off the right edge", "interaction": "hover-reveal-list"},
  {"id": "about", "kind": "about", "layout": "offset-column | one 6-column text block starting at column 2, short paragraphs, wide empty right side"},
  {"id": "services", "kind": "services", "layout": "index-list | numbered rows for commissions, classes and wholesale, name left and one-line scope right, no boxes"}]}
</good>
<rejected reason="tier A brief with no library interaction: the page would have no script and no motion, so the rubric's interaction criterion cannot pass.">
{"sections": [{"id": "gallery", "kind": "gallery", "layout": "mosaic | five photos on a 12-column grid, one bleeds right"}, {"id": "about", "kind": "about", "layout": "offset-column | one 6-column text block at column 2"}]}
</rejected>
<rejected reason="gallery and about are neighbours in the same mosaic family, so the page repeats one structure; layout signature equals a recent brief of this trade at every position.">
{"sections": [{"id": "gallery", "kind": "gallery", "layout": "mosaic | photo grid"}, {"id": "about", "kind": "about", "layout": "mosaic | photos with text"}]}
</rejected>
<rejected reason="the contact is spec-table again, the same contact family as the last four briefs of this trade (recent_contact_layouts); the contact block repeats across sites, and mosaic needs photos this client may not have.">
{"sections": [{"id": "gallery", "kind": "gallery", "layout": "cards-on-photo | three own photos as equal tiles with a solid caption panel under each"}, {"id": "contact", "kind": "contact", "layout": "spec-table | label column 3 of 12, value column 4-9; studio address, email and hours as rows"}]}
</rejected>
</example>
</examples>`
