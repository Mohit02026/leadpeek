// Few-shot examples for the narrative prompt. Every business, city, number and
// phone here is invented and none comes from a golden set, so the examples teach
// the rule and the voice, not an answer. They sit in the system prompt (XML) so
// they reach handoff requests and the replay key.

const OWNERSHIP = `<example name="another listing on the client's phone: the ownership hedge and the fix-today slot">
<data_fragment>
{"meta":{"company":{"name":"Maple Row Plumbing"},"locations":[{"id":"fairview","city":"Fairview","phone":"(555) 010-4411"}]},
 "otherNames":{"items":[{"id":"fairview-plumbing-care","name":"Fairview Plumbing Care","kind":"duplicate-profile","address":"4 Mill Rd","phone":"(555) 010-4411","reviews":9,"ownership":"unconfirmed","rankings":[{"search":"plumber","surface":"maps","theirPosition":2,"yourPosition":4}]}]},
 "findings":[{"id":1,"kind":"duplicate-profile","severity":"critical","evidence":["otherNames.items[0]"]}]}
</data_fragment>
<slots>
{"summary":{"fixTitle":"A second Google profile uses your Fairview phone number.",
"fixBody":"“Fairview Plumbing Care” sits at 4 Mill Rd with (555) 010-4411, the same number as Maple Row Plumbing. It ranks #2 for “plumber” at your door and you rank #4. We have not confirmed who owns it. If it is a former name of yours, merge it or mark it closed. If it is not yours, it is using your phone number."}}
</slots>
</example>`

const AI_ANSWERS = `<example name="verdicts, one per answer, read from that answer's fields only">
<data_fragment>
{"aiCheck":{"answers":[
 {"questionId":"q-fairview","assistant":"ChatGPT","named":false,"position":null,"pickedInstead":["Northside Grill"],"citedSource":null},
 {"questionId":"q-fairview","assistant":"Gemini","named":true,"position":3,"pickedInstead":[],"citedSource":{"kind":"directory","label":"LocalPages"}},
 {"questionId":"q-fairview","assistant":"Claude","named":true,"position":1,"pickedInstead":[],"citedSource":{"kind":"own-site","label":"maplerow.example"}}],
 "tallies":{"asked":3,"named":2}}}
</data_fragment>
<slots>
{"aiCheck":{"headline":"2 of 3 answers name you.",
"verdicts":[{"questionId":"q-fairview","assistant":"ChatGPT","text":"Picked Northside Grill"},
{"questionId":"q-fairview","assistant":"Gemini","text":"#3, via LocalPages"},
{"questionId":"q-fairview","assistant":"Claude","text":"Listed first, citing your site"}]}}
</slots>
</example>`

const UNAVAILABLE = `<example name="a section that failed or a check that came back clear: say it plainly, no numbers that are not there">
<data_fragment>
{"grids":{"status":"unavailable","reason":"the map grid service returned no results"},
 "website":{"status":"ok","defects":{"missingSchema":{"status":"clear","evidence":null}}}}
</data_fragment>
<slots>
{"grids":{"headline":"The map grids were not available this run.","captions":[],"closing":"The grid service returned no results, so we show no grid and draw no conclusion from one. We can re-run it."},
 "website":{"defects":{"missingSchema":{"eyebrow":"Your location pages","title":"Business schema is in place","body":"We checked the location pages for business schema and found it. Nothing to fix here."}}}}
</slots>
</example>`

const VOICE = `<example name="voice, one story and weak evidence: an opener, one plain comparison, a single sighting labelled once">
<data_fragment>
{"meta":{"company":{"name":"Maple Row Plumbing"}},
 "grids":[{"locationId":"fairview","top3":9,"counted":15,"sparsePoints":2}],
 "otherNames":{"items":[{"id":"fairview-plumbing-care","name":"Fairview Plumbing Care","kind":"duplicate-profile","linkedToYou":1}]},
 "findings":[{"id":1,"kind":"duplicate-profile","severity":"critical"}]}
</data_fragment>
<slots>
{"summary":{"fixTitle":"Another listing uses your phone number.","fixBody":"Okay. Think of two shop signs on one street with the same phone number. Customers pick the wrong one. “Fairview Plumbing Care” has your number and linked to your site once. We have not confirmed who owns it."},
"grids":{"captions":[{"locationId":"fairview","text":"You are in the top 3 at 9 of 15 points. 2 points came back thin, so we leave them out of the win count."}]}}
</slots>
</example>`

const PLAN = `<example name="plan steps: title and detail follow the cited findings, the intro follows the order of the steps">
<data_fragment>
{"meta":{"locations":[{"id":"fairview","city":"Fairview"}]},
 "findings":[{"id":1,"kind":"site-broken-booking"},{"id":2,"kind":"site-audit-issues"},{"id":3,"kind":"city-map-pack-missing"}],
 "plan":{"steps":[{"key":"local-numbers-live-pages","when":"Week 1","cites":[1]},{"key":"one-page-per-treatment-per-city","when":"Weeks 1-3","cites":[2]},{"key":"fairview-authority","when":"Month 2 onward","cites":[3]}]}}
</data_fragment>
<slots>
{"plan":{"intro":"Fix the website problems first, then work on Fairview.",
"steps":[{"key":"local-numbers-live-pages","title":"Fix the booking link","detail":"Fix the booking link that errors."},
{"key":"one-page-per-treatment-per-city","title":"Fix the site audit problems","detail":"Fix the page problems the site audit found, starting with the one that touches the most pages."},
{"key":"fairview-authority","title":"Win the map pack","detail":"Rebuild the profile and location page for each city search where you miss the map pack."}]}}
</slots>
</example>`

const REJECTED = `<rejected_wording>
"We will get you to #1 in Fairview." Promises a position nobody controls. Write what we would do instead.
"Northside Grill is run by your old landlord." States an owner we never confirmed. Write "We have not confirmed who owns it."
"You are not just missing from the map, you are invisible to AI." A "not just" contrast and a claim the data does not make. State the one thing that is true: "You are not in the map pack for 4 of 4 city searches."
"The best plumbers rank here." "best" as a claim. Only restate a question: "Asked for the best plumber in Fairview, ..."
"Competitors are crushing you at 12 points." 12 is not in the data. Use only numbers from the fields.
"Clean up the names first, then work on Fairview." when <plan> has no step about names. The intro follows the steps that exist: "Fix the website problems first, then work on Fairview."
A step titled "Local numbers live pages" over a step that only fixes the booking link. Title it for its finding: "Fix the booking link".
"1 reviews", "1 of 1 searches", "not in the map pack for any of the 1 city searches". A count of 1 takes the singular: "1 review", "1 of 1 search", "not in the map pack for the city search we checked".
</rejected_wording>`

export const NARRATIVE_EXAMPLES = `<examples>
These businesses are invented. They show the rules and the voice. Never reuse their names, numbers or wording for a real report.

${OWNERSHIP}

${AI_ANSWERS}

${UNAVAILABLE}

${VOICE}

${PLAN}

${REJECTED}
</examples>`
