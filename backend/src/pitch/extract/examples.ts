// Few-shot examples for the extraction prompt. Every business here is invented
// and none is a golden-set site, so the examples teach the rule, not the answer.
// Each shows an input fragment, the scan and items to return, and what is
// rejected with the reason. Kept in one file so the prompt can be read apart
// from its examples.

const U = 'https://summitridge.example/'

const SERVICES_LIST = `<example name="services from a list, labels and buttons rejected">
<input>
=== PAGE url: ${U} | kind: home | title: Summit Ridge Roofing
[nav] Home | Our Services | Gallery | Request a Free Quote
[main] Our Services
[main] Roof Replacement
[main] Storm Damage Repair
[main] Gutter Installation
[main] Request a Free Quote
<business>
Business: Summit Ridge Roofing
Trade: Roofer
City: Lakeview, OH
</business>
</input>
<output>
{"scan":[
{"kind":"service","candidate":"Roof Replacement","url":"${U}","block":"main","source":"Roof Replacement","keep":true,"why":"list item under Our Services"},
{"kind":"service","candidate":"Storm Damage Repair","url":"${U}","block":"main","source":"Storm Damage Repair","keep":true,"why":"list item under Our Services"},
{"kind":"service","candidate":"Gutter Installation","url":"${U}","block":"main","source":"Gutter Installation","keep":true,"why":"list item under Our Services"},
{"kind":"service","candidate":"Our Services","url":"${U}","block":"nav","source":"Home | Our Services | Gallery | Request a Free Quote","keep":false,"why":"page label, not an offering"},
{"kind":"service","candidate":"Request a Free Quote","url":"${U}","block":"main","source":"Request a Free Quote","keep":false,"why":"call to action"}],
"services":[
{"value":{"name":"Roof Replacement"},"quote":"Roof Replacement","url":"${U}"},
{"value":{"name":"Storm Damage Repair"},"quote":"Storm Damage Repair","url":"${U}"},
{"value":{"name":"Gutter Installation"},"quote":"Gutter Installation","url":"${U}"}],
"areas":[],"hours":[],"reviews":[]}
</output>
</example>`

const SERVICES_PROSE = `<example name="services named in prose, techniques and staff bios rejected">
<input>
=== PAGE url: https://willowstone.example/about | kind: about | title: About
[main] We offer facial treatments, body waxing and couples massage in a quiet setting.
[main] Our therapists use cupping and hot stone technique within the massage.
[main] Meet Dana, a licensed esthetician with 12 years of experience.
<business>
Business: Willow & Stone Spa
Trade: Spa
City: Fairview, MN
</business>
</input>
<output>
{"scan":[
{"kind":"service","candidate":"Facial Treatments","url":"https://willowstone.example/about","block":"main","source":"We offer facial treatments, body waxing and couples massage","keep":true,"why":"named as offered in prose"},
{"kind":"service","candidate":"Body Waxing","url":"https://willowstone.example/about","block":"main","source":"We offer facial treatments, body waxing and couples massage","keep":true,"why":"named as offered in prose"},
{"kind":"service","candidate":"Couples Massage","url":"https://willowstone.example/about","block":"main","source":"We offer facial treatments, body waxing and couples massage","keep":true,"why":"named as offered in prose"},
{"kind":"service","candidate":"Cupping","url":"https://willowstone.example/about","block":"main","source":"use cupping and hot stone technique within the massage","keep":false,"why":"technique used within a service"},
{"kind":"service","candidate":"Hot Stone","url":"https://willowstone.example/about","block":"main","source":"use cupping and hot stone technique within the massage","keep":false,"why":"technique used within a service"},
{"kind":"service","candidate":"Dana","url":"https://willowstone.example/about","block":"main","source":"Meet Dana, a licensed esthetician","keep":false,"why":"staff bio, not an offering"}],
"services":[
{"value":{"name":"Facial Treatments"},"quote":"We offer facial treatments, body waxing and couples massage","url":"https://willowstone.example/about"},
{"value":{"name":"Body Waxing"},"quote":"We offer facial treatments, body waxing and couples massage","url":"https://willowstone.example/about"},
{"value":{"name":"Couples Massage"},"quote":"We offer facial treatments, body waxing and couples massage","url":"https://willowstone.example/about"}],
"areas":[],"hours":[],"reviews":[]}
</output>
</example>`

const CITY_PAGES = `<example name="city landing pages in a menu are not services">
<input>
=== PAGE url: https://clearwater.example/ | kind: home | title: Clearwater Plumbing
[nav] Home | Drain Cleaning | Water Heaters | Plumber In Maple Grove | Plumber In Eden Valley | Contact
<business>
Business: Clearwater Plumbing
Trade: Plumber
City: Lakeview, OH
</business>
</input>
<output>
{"scan":[
{"kind":"service","candidate":"Drain Cleaning","url":"https://clearwater.example/","block":"nav","source":"Drain Cleaning | Water Heaters","keep":true,"why":"menu item naming an offering"},
{"kind":"service","candidate":"Water Heaters","url":"https://clearwater.example/","block":"nav","source":"Drain Cleaning | Water Heaters","keep":true,"why":"menu item naming an offering"},
{"kind":"service","candidate":"Plumber In Maple Grove","url":"https://clearwater.example/","block":"nav","source":"Plumber In Maple Grove | Plumber In Eden Valley","keep":false,"why":"city landing page, not a service"},
{"kind":"service","candidate":"Plumber In Eden Valley","url":"https://clearwater.example/","block":"nav","source":"Plumber In Maple Grove | Plumber In Eden Valley","keep":false,"why":"city landing page, not a service"}],
"services":[
{"value":{"name":"Drain Cleaning"},"quote":"Drain Cleaning | Water Heaters","url":"https://clearwater.example/"},
{"value":{"name":"Water Heaters"},"quote":"Drain Cleaning | Water Heaters","url":"https://clearwater.example/"}],
"areas":[],"hours":[],"reviews":[]}
</output>
(The two towns appear only as page labels; no sentence or list says the business serves them, so areas stay empty.)
</example>`

const AREAS = `<example name="areas from a list; own city, region word in prose and a far-away branch rejected">
<input>
=== PAGE url: https://northgate.example/ | kind: home | title: Northgate Heating & Air
[main] Lakeview's most trusted name in comfort, and the Lakes region's favourite.
[footer] Service Areas
[footer] Elm Grove
[footer] Butler
[footer] Tulsa, OK
<business>
Business: Northgate Heating & Air
Trade: HVAC
City: Lakeview, OH
</business>
</input>
<output>
{"scan":[
{"kind":"area","candidate":"Elm Grove","url":"https://northgate.example/","block":"footer","source":"Elm Grove","keep":true,"why":"listed under Service Areas"},
{"kind":"area","candidate":"Butler","url":"https://northgate.example/","block":"footer","source":"Butler","keep":true,"why":"listed under Service Areas"},
{"kind":"area","candidate":"Lakeview","url":"https://northgate.example/","block":"main","source":"Lakeview's most trusted name in comfort","keep":false,"why":"the business's own city, not stated as served"},
{"kind":"area","candidate":"Lakes","url":"https://northgate.example/","block":"main","source":"the Lakes region's favourite","keep":false,"why":"region word inside a slogan"},
{"kind":"area","candidate":"Tulsa","url":"https://northgate.example/","block":"footer","source":"Tulsa, OK","keep":false,"why":"branch label in another state"}],
"services":[],
"areas":[
{"value":"Elm Grove","quote":"Elm Grove","url":"https://northgate.example/"},
{"value":"Butler","quote":"Butler","url":"https://northgate.example/"}],
"hours":[],"reviews":[]}
</output>
</example>`

const HOURS = `<example name="hours: keep the hours text only, drop fax, glued headings and cut-off lines">
<input>
=== PAGE url: https://harbordental.example/contact | kind: contact | title: Contact
[main] Hours of Operation
[main] Mon - Thu 8:00 am - 5:00 pm
[main] Fri 8:00 am - 12:00 pm OUR LOCATION
[main] Sat 9 AM-1
[footer] Fax: (555) 010-2299
<business>
Business: Harbor Dental
Trade: Dentist
City: Port Ellis, ME
</business>
</input>
<output>
{"scan":[
{"kind":"hours","candidate":"Mon - Thu 8:00 am - 5:00 pm","url":"https://harbordental.example/contact","block":"main","source":"Mon - Thu 8:00 am - 5:00 pm","keep":true,"why":"complete day group and times"},
{"kind":"hours","candidate":"Fri 8:00 am - 12:00 pm","url":"https://harbordental.example/contact","block":"main","source":"Fri 8:00 am - 12:00 pm","keep":true,"why":"hours end before the glued heading"},
{"kind":"hours","candidate":"Sat 9 AM-1","url":"https://harbordental.example/contact","block":"main","source":"Sat 9 AM-1","keep":false,"why":"time cut off, no end time or am/pm"},
{"kind":"hours","candidate":"Fax: (555) 010-2299","url":"https://harbordental.example/contact","block":"footer","source":"Fax: (555) 010-2299","keep":false,"why":"fax number, not hours"}],
"services":[],"areas":[],
"hours":[
{"value":"Mon - Thu 8:00 am - 5:00 pm","quote":"Mon - Thu 8:00 am - 5:00 pm","url":"https://harbordental.example/contact"},
{"value":"Fri 8:00 am - 12:00 pm","quote":"Fri 8:00 am - 12:00 pm","url":"https://harbordental.example/contact"}],
"reviews":[]}
</output>
</example>`

const REVIEWS = `<example name="reviews: full text once, author separate, excerpt and filler rejected">
<input>
=== PAGE url: https://brightside.example/ | kind: home | title: Brightside Cleaning
[main] "Quick, tidy and fair on price..." - Priya N.
[main] "Your testimonial goes here." - Customer Name
=== PAGE url: https://brightside.example/reviews | kind: reviews | title: Reviews
[main] "Quick, tidy and fair on price. Our kitchen has never looked better." - Priya N.
[main] Great crew, on time every visit. Marcus T.
<business>
Business: Brightside Cleaning
Trade: Cleaner
City: Dunmore, PA
</business>
</input>
<output>
{"scan":[
{"kind":"review","candidate":"Priya N.","url":"https://brightside.example/reviews","block":"main","source":"Quick, tidy and fair on price. Our kitchen has never looked better.","keep":true,"why":"full text on the reviews page"},
{"kind":"review","candidate":"Marcus T.","url":"https://brightside.example/reviews","block":"main","source":"Great crew, on time every visit.","keep":true,"why":"review with a byline"},
{"kind":"review","candidate":"Priya N.","url":"https://brightside.example/","block":"main","source":"Quick, tidy and fair on price...","keep":false,"why":"excerpt of a review kept in full elsewhere"},
{"kind":"review","candidate":"Customer Name","url":"https://brightside.example/","block":"main","source":"Your testimonial goes here.","keep":false,"why":"template filler"}],
"services":[],"areas":[],"hours":[],
"reviews":[
{"value":{"author":"Priya N.","text":"Quick, tidy and fair on price. Our kitchen has never looked better."},"quote":"Quick, tidy and fair on price. Our kitchen has never looked better.","url":"https://brightside.example/reviews"},
{"value":{"author":"Marcus T.","text":"Great crew, on time every visit."},"quote":"Great crew, on time every visit.","url":"https://brightside.example/reviews"}]}
</output>
</example>`

export const EXAMPLES = [SERVICES_LIST, SERVICES_PROSE, CITY_PAGES, AREAS, HOURS, REVIEWS].join('\n')
