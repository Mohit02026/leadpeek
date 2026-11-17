// Few-shot examples for the narrative prompt. Every business, city, number and
// phone here is invented and none comes from a golden set, so the examples teach
// the rule and the voice, not an answer. They sit in the system prompt (XML) so
// they reach handoff requests and the replay key.

const OWNERSHIP = `<example name="another listing on the client's phone: the ownership hedge and the fix-today slot">
<data_fragment>
{"meta":{"company":{"name":"Maple Row Physio"},"locations":[{"id":"fairview","city":"Fairview","phone":"(555) 010-4411"}]},
 "otherNames":{"items":[{"id":"fairview-physio-care","name":"Fairview Physio Care","kind":"duplicate-profile","address":"4 Mill Rd","phone":"(555) 010-4411","reviews":9,"ownership":"unconfirmed","rankings":[{"search":"physio","surface":"maps","theirPosition":2,"yourPosition":4}]}]},
 "findings":[{"id":1,"kind":"duplicate-profile","severity":"critical","evidence":["otherNames.items[0]"]}]}
</data_fragment>
<slots>
{"summary":{"fixTitle":"A second Google profile uses your Fairview phone number.",
"fixBody":"“Fairview Physio Care” sits at 4 Mill Rd with (555) 010-4411, the same number as Maple Row Physio. It ranks #2 for “physio” at your door and you rank #4. We have not confirmed who owns it. If it is a former name of yours, merge it or mark it closed. If it is not yours, it is using your phone number."}}
</slots>
</example>`

const AI_ANSWERS = `<example name="verdicts, one per answer, read from that answer's fields only">
<data_fragment>
{"aiCheck":{"answers":[
 {"questionId":"q-fairview","assistant":"ChatGPT","named":false,"position":null,"pickedInstead":["Northside Physio"],"citedSource":null},
 {"questionId":"q-fairview","assistant":"Gemini","named":true,"position":3,"pickedInstead":[],"citedSource":{"kind":"directory","label":"HealthPages"}},
 {"questionId":"q-fairview","assistant":"Claude","named":true,"position":1,"pickedInstead":[],"citedSource":{"kind":"own-site","label":"maplerow.example"}}],
 "tallies":{"asked":3,"named":2}}}
</data_fragment>
<slots>
{"aiCheck":{"headline":"2 of 3 answers name you.",
"verdicts":[{"questionId":"q-fairview","assistant":"ChatGPT","text":"Picked Northside Physio"},
{"questionId":"q-fairview","assistant":"Gemini","text":"#3, via HealthPages"},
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

const REJECTED = `<rejected_wording>
"We will get you to #1 in Fairview." Promises a position nobody controls. Write what we would do instead.
"Northside Physio is run by your old landlord." States an owner we never confirmed. Write "We have not confirmed who owns it."
"You are not just missing from the map, you are invisible to AI." A "not just" contrast and a claim the data does not make. State the one thing that is true: "You are not in the map pack for 4 of 4 city searches."
"The best physio clinics rank here." "best" as a claim. Only restate a question: "Asked for the best physio in Fairview, ..."
"Competitors are crushing you at 12 points." 12 is not in the data. Use only numbers from the fields.
</rejected_wording>`

export const NARRATIVE_EXAMPLES = `<examples>
These businesses are invented. They show the rules and the voice. Never reuse their names, numbers or wording for a real report.

${OWNERSHIP}

${AI_ANSWERS}

${UNAVAILABLE}

${REJECTED}
</examples>`
