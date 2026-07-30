export interface PageData {
  template_variant: 'A' | 'B' | 'C'
  template_id?: string
  business_name: string
  phone: string
  city: string
  state: string
  category: string
  tagline: string
  hero: { headline: string; subheadline: string; cta: string }
  services: string[]
  benefits: string[]
  process_steps: string[]
  testimonials: string[]
  faq: Array<{ q: string; a: string }>
  published: boolean
}

type Builder = (name: string, sub: string, phone: string, city: string, state: string) => Omit<PageData, 'template_variant' | 'business_name' | 'phone' | 'city' | 'state' | 'category' | 'tagline' | 'published'>

const home: Builder = (name, sub, phone, city, state) => ({
  hero: {
    headline: `${city}'s Trusted ${sub} — Fast, Reliable & Affordable`,
    subheadline: `${name} has been serving ${city} homeowners with professional ${sub.toLowerCase()} services. Licensed, insured, and ready to help.`,
    cta: `Call ${phone}`,
  },
  services: [`Emergency & same-day ${sub.toLowerCase()} service`, 'Residential and commercial work', 'Free on-site estimates', 'Fully licensed & insured', 'Upfront, flat-rate pricing'],
  benefits: [`Local ${city} experts who know the area`, 'Guaranteed workmanship on every job', 'Flexible scheduling 7 days a week', 'No hidden fees — ever'],
  process_steps: [`Call ${phone} or request a callback`, 'Get your free on-site estimate', 'We complete the work on your schedule', "Job guaranteed — we don't leave until you're satisfied"],
  testimonials: [`"Fast response and quality work. Best ${sub.toLowerCase()} in ${city}."`, `"Professional, punctual, and fairly priced. ${name} is my go-to."`, `"Fixed everything same day. Highly recommend to anyone in ${city}."`],
  faq: [
    { q: 'Do you offer emergency service?', a: `Yes — call ${phone} anytime for urgent issues.` },
    { q: 'Are you licensed and insured?', a: `Fully licensed and insured for all work in ${state}.` },
    { q: 'Do you provide free estimates?', a: 'All estimates are free with no obligation.' },
  ],
})

const beauty: Builder = (name, sub, phone, city, _state) => ({
  hero: {
    headline: `${city}'s Favourite ${sub} — Walk-Ins Welcome`,
    subheadline: `${name} is ${city}'s go-to ${sub.toLowerCase()} for exceptional service, skilled stylists, and a relaxed atmosphere. Book your appointment today.`,
    cta: `Book Now — ${phone}`,
  },
  services: [`Expert ${sub.toLowerCase()} services`, 'Walk-ins and appointments available', 'Wide range of styles and treatments', 'Experienced, friendly staff', 'Clean, comfortable environment'],
  benefits: ['Skilled professionals who listen to you', 'Fair, transparent pricing', 'Convenient location in ' + city, 'Fresh styles tailored to you'],
  process_steps: [`Call ${phone} or walk in anytime`, 'Meet your stylist and discuss your style', 'Sit back and enjoy your experience', 'Leave looking and feeling great'],
  testimonials: [`"${name} never disappoints. Best ${sub.toLowerCase()} in ${city}."`, '"Always leave happy. Friendly staff and great results."', '"Finally found my go-to spot. Highly recommend!"'],
  faq: [
    { q: 'Do I need an appointment?', a: 'Walk-ins are welcome, but appointments guarantee your time slot.' },
    { q: 'What services do you offer?', a: `Full ${sub.toLowerCase()} services — call ${phone} for the full menu.` },
    { q: 'How do I book?', a: `Just call ${phone} or walk in during business hours.` },
  ],
})

const food: Builder = (name, sub, phone, city, _state) => ({
  hero: {
    headline: `${name} — ${city}'s Favourite ${sub}`,
    subheadline: `Fresh ingredients, bold flavours, and a warm welcome. ${name} is proud to serve ${city}'s community with food made from the heart.`,
    cta: `Order Now — ${phone}`,
  },
  services: ['Dine-in and takeout available', 'Fresh ingredients every day', 'Catering for events and groups', 'Seasonal specials and daily deals', `Serving ${city} and surrounding areas`],
  benefits: ['Made fresh to order, every time', 'Welcoming atmosphere for everyone', 'Community favourite for years', 'Consistent quality you can count on'],
  process_steps: [`Call ${phone} or walk in`, 'Browse our freshly prepared menu', 'Enjoy your food made to order', 'Come back — you will!'],
  testimonials: ['"Best food in ' + city + '. Always fresh and delicious."', '"Our family\'s favourite spot. Never disappoints."', `"${name} is a ${city} treasure. Try it once and you're hooked."`],
  faq: [
    { q: 'Do you take orders by phone?', a: `Yes — call ${phone} to place your order.` },
    { q: 'Do you cater events?', a: 'Yes, we cater events of all sizes. Call us to discuss your needs.' },
    { q: 'What are your hours?', a: `Call ${phone} for current hours and daily specials.` },
  ],
})

const auto: Builder = (name, sub, phone, city, state) => ({
  hero: {
    headline: `Trusted ${sub} in ${city} — ${name}`,
    subheadline: `${name} provides reliable, honest ${sub.toLowerCase()} services for all makes and models. Serving ${city} and ${state} drivers with transparent pricing and quality workmanship.`,
    cta: `Call ${phone}`,
  },
  services: [`Expert ${sub.toLowerCase()} for all makes & models`, 'Free diagnostic inspection', 'Genuine and aftermarket parts', 'Quick turnaround times', 'Fully certified technicians'],
  benefits: ['Honest, upfront pricing — no surprises', 'Work guaranteed with every job', `${city}'s trusted auto specialists`, '7-day service availability'],
  process_steps: [`Call ${phone} to book your appointment`, 'Drop off your vehicle — we inspect it', 'Receive a clear, itemised estimate', 'Pick it up running like new'],
  testimonials: ['"Fair prices and quality work. Won\'t take my car anywhere else."', `"${name} is the most honest shop in ${city}."`, '"Fast, reliable, and transparent. Highly recommended."'],
  faq: [
    { q: 'Do you work on all vehicle types?', a: 'Yes — all makes and models, domestic and foreign.' },
    { q: 'Do you offer free estimates?', a: `Yes. Call ${phone} to schedule a free inspection.` },
    { q: 'How long will repairs take?', a: 'Most jobs are completed same-day or next-day. Call for specifics.' },
  ],
})

const health: Builder = (name, sub, phone, city, state) => ({
  hero: {
    headline: `${city}'s Trusted ${sub} — ${name}`,
    subheadline: `${name} provides professional ${sub.toLowerCase()} care tailored to your needs. Helping ${city} residents live pain-free and move better since day one.`,
    cta: `Book an Appointment — ${phone}`,
  },
  services: [`Personalised ${sub.toLowerCase()} treatment plans`, 'Initial consultation and assessment', 'Follow-up care and monitoring', 'Insurance accepted', 'Flexible appointment times'],
  benefits: ['Evidence-based, patient-centred care', `Convenient location in ${city}`, 'Friendly, experienced practitioners', `Licensed and registered in ${state}`],
  process_steps: [`Call ${phone} to book your initial visit`, 'Complete a thorough assessment', 'Receive your personalised treatment plan', 'Experience lasting results'],
  testimonials: ['"Life-changing results. Best ' + sub.toLowerCase() + ' in ' + city + '."', '"Professional, caring, and effective. Highly recommend."', `"${name} got me back on my feet. Couldn't be happier."`],
  faq: [
    { q: 'Do I need a referral?', a: 'No referral needed. Call us directly to book.' },
    { q: 'Do you accept insurance?', a: `We accept most major plans. Call ${phone} to confirm your coverage.` },
    { q: 'How many sessions will I need?', a: 'This varies by condition. We assess this at your first visit.' },
  ],
})

const pet: Builder = (name, sub, phone, city, _state) => ({
  hero: {
    headline: `${city}'s Trusted ${sub} — ${name}`,
    subheadline: `${name} provides loving, professional ${sub.toLowerCase()} care for your furry family members. ${city} pet owners trust us for safe, gentle, and reliable service.`,
    cta: `Book Now — ${phone}`,
  },
  services: [`Professional ${sub.toLowerCase()} services`, 'Gentle, stress-free handling', 'All breeds and sizes welcome', 'Flexible scheduling available', `Serving all of ${city}`],
  benefits: ['Your pet is treated like family', 'Calm, safe environment every visit', 'Experienced pet care professionals', 'Transparent, affordable pricing'],
  process_steps: [`Call ${phone} to book your appointment`, 'Drop off your pet at your scheduled time', 'We provide attentive, loving care', 'Pick up a happy, well-cared-for pet'],
  testimonials: ['"My dog loves going to ' + name + '. Best ' + sub.toLowerCase() + ' in ' + city + '."', '"Gentle, professional, and affordable. Can\'t recommend enough."', '"Finally found someone we trust with our pets. Amazing!"'],
  faq: [
    { q: 'Do you handle all breeds?', a: 'Yes — all breeds and sizes are welcome.' },
    { q: 'Are appointments required?', a: `Appointments recommended. Call ${phone} to book.` },
    { q: 'Are your staff trained?', a: 'All staff are experienced and trained in animal handling.' },
  ],
})

const cleaning: Builder = (name, sub, phone, city, _state) => ({
  hero: {
    headline: `Professional ${sub} Services in ${city} — ${name}`,
    subheadline: `${name} delivers spotless results for homes and businesses across ${city}. Reliable, thorough, and trustworthy — every time.`,
    cta: `Get a Free Quote — ${phone}`,
  },
  services: [`Thorough ${sub.toLowerCase()} with attention to detail`, 'Eco-friendly products available', 'Flexible scheduling — weekly, bi-weekly, or one-time', 'Fully insured cleaning team', 'Satisfaction guaranteed'],
  benefits: ['Background-checked, trusted cleaners', `Reliable, consistent service across ${city}`, 'Flexible plans to fit your needs', 'Affordable rates with no hidden fees'],
  process_steps: [`Call ${phone} for a free quote`, 'Choose your cleaning schedule', 'Our team arrives on time and gets to work', 'Enjoy your spotless space'],
  testimonials: ['"My home has never looked better. Thank you, ' + name + '!"', '"Reliable, thorough, and affordable. Book them!"', `"Best cleaning service in ${city}. I won't use anyone else."`],
  faq: [
    { q: 'Do you bring your own supplies?', a: 'Yes — all equipment and cleaning products are provided.' },
    { q: 'Are you insured?', a: 'Fully insured for all residential and commercial work.' },
    { q: 'Can I get a one-time clean?', a: `Absolutely. Call ${phone} to schedule a one-time or recurring service.` },
  ],
})

const professional: Builder = (name, sub, phone, city, state) => ({
  hero: {
    headline: `Trusted ${sub} in ${city} — ${name}`,
    subheadline: `${name} provides professional ${sub.toLowerCase()} services to individuals and businesses across ${city} and ${state}. Accurate, timely, and always confidential.`,
    cta: `Get in Touch — ${phone}`,
  },
  services: [`Comprehensive ${sub.toLowerCase()} services`, 'Individual and business clients welcome', 'Timely, accurate, and confidential', 'Transparent fee structure', `Licensed and registered in ${state}`],
  benefits: ['Professional expertise you can rely on', `Local ${city} knowledge`, 'Responsive and communicative', 'Years of experience serving clients'],
  process_steps: [`Call ${phone} to schedule a consultation`, 'Discuss your needs and goals', 'Receive a clear, actionable plan', 'Ongoing support whenever you need it'],
  testimonials: ['"Excellent service and great communication. Highly recommend ' + name + '."', '"Professional, thorough, and fairly priced."', `"The best ${sub.toLowerCase()} I've worked with in ${city}."`],
  faq: [
    { q: 'Do you offer a free consultation?', a: `Yes. Call ${phone} to schedule your free initial consultation.` },
    { q: 'Are you licensed?', a: `Fully licensed and registered to practice in ${state}.` },
    { q: 'Do you work with individuals and businesses?', a: 'Yes — we serve both personal and business clients.' },
  ],
})

const GROUP_MAP: Record<string, Builder> = {
  // Home services
  'home-plumber': home, 'home-electrician': home, 'home-roofer': home, 'home-hvac': home,
  'home-painter': home, 'home-landscaper': home, 'home-pest': home,
  // Beauty
  'beauty-barbershop': beauty, 'beauty-salon': beauty, 'beauty-nailsalon': beauty,
  'beauty-esthetician': beauty, 'beauty-spa': beauty, 'beauty-massage': beauty,
  // Food
  'food-restaurant': food, 'food-truck': food, 'food-catering': food, 'food-bakery': food,
  // Auto
  'auto-repair': auto, 'auto-body': auto, 'auto-detailing': auto, 'auto-tire': auto, 'auto-towing': auto,
  // Health
  'health-chiro': health, 'health-massage': health, 'health-physio': health,
  'health-acupuncture': health, 'health-dentist': health, 'health-optometrist': health,
  // Pet
  'pet-groomer': pet, 'pet-vet': pet, 'pet-sitting': pet, 'pet-training': pet, 'pet-boarding': pet,
  // Cleaning
  'clean-house': cleaning, 'clean-commercial': cleaning, 'clean-laundry': cleaning,
  // Professional
  'pro-accountant': professional, 'pro-notary': professional, 'pro-insurance': professional,
  'pro-lawyer': professional, 'pro-financial': professional, 'pro-realestate': professional,
  // Creative & events
  'creative-photographer': professional, 'creative-videographer': professional, 'events-planner': professional,
  // Fitness & education
  'fitness-trainer': health, 'fitness-yoga': health, 'fitness-dance': health,
  'edu-music': professional, 'edu-tutor': professional,
  // Construction
  'construct-general': home, 'construct-remodel': home, 'construct-interior': professional,
}

export function generatePageContent(
  templateSlug: string,
  templateVariant: 'A' | 'B' | 'C',
  businessName: string,
  phone: string,
  city: string,
  state: string,
  category: string,
): PageData {
  const builder = GROUP_MAP[templateSlug] ?? home
  const subcategory = category.charAt(0).toUpperCase() + category.slice(1)
  const inner = builder(businessName, subcategory, phone || 'Call us', city || 'your city', state || '')
  return {
    template_variant: templateVariant,
    business_name: businessName,
    phone: phone || '',
    city: city || '',
    state: state || '',
    category,
    tagline: `${city}'s trusted ${category.toLowerCase()}`,
    published: true,
    ...inner,
  }
}
