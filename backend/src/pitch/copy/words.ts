// Word lists for the proper-noun check. Kept apart so the allowlists are easy
// to read and extend. All entries are lower case.

const list = (s: string): Set<string> => new Set(s.split(/\s+/).filter(Boolean))

// Accepted anywhere, capitalised or not: the concept label, social networks,
// full day and month names, and the few words every page footer carries.
export const STRUCTURAL_WORDS: ReadonlySet<string> = list(`
exchange four redesign concept google facebook instagram youtube tiktok twitter linkedin yelp pinterest whatsapp maps
monday tuesday wednesday thursday friday saturday sunday
january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
privacy policy terms conditions sitemap accessibility cookie cookies
`)

// Day abbreviations as they appear in opening hours. Accepted only when Facts
// holds hours, so an invented "Sat" in an ad line still needs a source.
export const DAY_ABBREVIATIONS: ReadonlySet<string> = list('mon tue tues wed weds thu thur thurs fri sat sun')

// Navigation and action words that open a button, link or heading ("Call",
// "Book Now", "Get a Free Quote"). Never names. Read only where they lead the
// text (names.ts); a name after them, or one that merely starts with one of
// them ("Callahan"), still needs Facts. Matched as whole words, lower case.
export const UI_LABEL_WORDS: ReadonlySet<string> = list(`
call text email book schedule request get contact visit directions menu home about services reviews gallery areas quote estimate
free now today learn more see view read send message open hours location locations faq
`)

// Accepted only in Title Case text (headings, buttons, nav labels), where every
// word is capitalised and a capital says nothing about being a name. Never
// holds a surname, a place or a brand. Descriptive words that could be part of
// an invented business name (reliable, premier, quality) are left out on purpose.
export const COMMON_WORDS: ReadonlySet<string> = list(`
a an and or of in on at to for with from by the our your their my we you us it its is are be as what where when why how who which that this these
those more most all any each every no not new now today tomorrow here there then than also just only very can will get got make made need take
home about service services contact review reviews testimonial testimonials gallery work works project projects area areas location locations
hours hour phone email call text book booking schedule request quote quotes estimate estimates started learn read view see find menu skip main
content faq faqs team blog news pricing price prices pay payment financing careers open closed opens daily weekly weekdays weekends emergency
residential commercial industrial repair repairs replacement install installation installations installing upgrade upgrades maintenance
inspection inspections specialty general professional local customer customers client clients family families house houses business
businesses property properties office offices building buildings help care fast quick online step steps process assessment selection
permitting final panel panels circuit circuits lighting light lights wiring rewiring wire wires electric electrical electrician electricians
plumbing plumber plumbers drain drains cleaning clean leak leaks detection water heater heaters sewer line lines pipe pipes bathroom bathrooms
kitchen kitchens toilet toilets fixtures fixture roof roofing hvac heating cooling air conditioning furnace chiropractic chiropractor
chiropractors rehab rehabilitation therapy therapies physical massage acupuncture wellness treatment treatments appointment appointments
wedding weddings portrait portraits photography photographer photographers videography film engagement session sessions headshot headshots
event events studio painting painter painters landscaping lawn tree trees pest control carpet flooring tile window windows door doors garage
fence fencing concrete paving pool spa salon hair nails dental dentist dentists repairs retrofit retrofits signs sign flags flag poles pole
before after during through between over under near nearby around across again always never one two three four five six seven eight
nine ten first second third last next previous back top bottom left right up down out off into onto about
meet us email phone address find visit open hours information info details detail question questions answers answer
serving serve serves served providing provide provides offering offer offers welcome discover ask hire choose looking repairing installing fixing
fix fixes replacing upgrading cleaning keeping keep keeps building built working handling handle covering cover covers helping send write
talk speak stop come ready every anything something everything homes homeowners homeowner owners owner crew crews truck trucks van vans
`)

export const STATE_NAMES: Readonly<Record<string, string>> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}

// All-caps tokens that are not names: directions, company forms, trade acronyms, state codes.
export const ACRONYMS: ReadonlySet<string> = new Set([
  ...Object.keys(STATE_NAMES), 'NE', 'NW', 'SE', 'SW', 'LLC', 'INC', 'LTD', 'HVAC', 'LED', 'LEDS', 'AC', 'DC', 'DIY', 'FAQ', 'FAQS', 'USA', 'US',
  'EV', 'GFCI', 'AFCI', 'TV', 'USB', 'AM', 'PM', 'PT', 'PO', 'SMS', 'URL', 'ID',
])

// Function words that may stay lower case inside a Title Case phrase.
export const SMALL_WORDS: ReadonlySet<string> = list('a an and or of in on at to for with from by the is are as vs via per')
