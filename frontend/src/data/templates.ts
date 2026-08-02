export interface Template {
  id: string
  name: string
  description: string
  variant: 'A' | 'B' | 'C'
  swatches: [string, string, string]
  badge: 'Dark' | 'Light' | 'Minimal' | 'Cinematic' | 'Dynamic' | 'Refined' | 'Custom'
}

export interface IndustryGroup {
  id: string
  label: string
  types: string[]
}

// One-off templates built on demand for a specific client ask, kept here so
// they're never lost/overwritten once built — reusable for the next similar
// request instead of living only in whichever lead first asked for it.
// Not part of INDUSTRY_GROUPS/getTemplates(): applied directly regardless of
// the lead's own business type, via `tags` as a loose hint for the editor's
// "Business Type" copy-generation dropdown, not a hard requirement.
export interface GeneralTemplate {
  id: string
  name: string
  description: string
  swatches: [string, string, string]
  tags: string[]
}

export const GENERAL_TEMPLATES: GeneralTemplate[] = [
  {
    id: 'general-spa-light-themed',
    name: 'Bubbles & Light',
    description: 'Light, fun spa redesign — warm blush/gold gradient, glowing bubbles rise and pop. No dark tones, no rock/stone motifs.',
    swatches: ['#FFF7F2', '#FF6F91', '#E8B34F'],
    tags: ['Spa'],
  },
  {
    id: 'general-spa-champagne-confetti',
    name: 'Champagne Confetti',
    description: 'Bolder spa redesign — a real rotating 3D disco ball (WebGL, sparkling under orbiting lights) plus roaming spotlight glow, champagne fizz, and a gravity-arc confetti cannon. Fully bespoke sections.',
    swatches: ['#FF4D6D', '#E8A93F', '#FFF3E9'],
    tags: ['Spa'],
  },
  {
    id: 'general-spa-golden-hour',
    name: 'Golden Hour',
    description: 'Premium, mesmerizing spa redesign — a raw-WebGL liquid mesh gradient background with a slowly rotating cut-glass gem centerpiece. Warm plum/amber/rose-gold palette, fully bespoke sections.',
    swatches: ['#4A2545', '#E8A44C', '#D88A73'],
    tags: ['Spa'],
  },
  {
    id: 'general-dog-training-k9-standard',
    name: 'K9 Standard',
    description: 'Reusable dog-training redesign — mid-tone warm graphite/gold palette, a rotating gold dog-tag centerpiece and a paw-print trail animation. Illustrative programs/pricing, ready to customize per client in the editor.',
    swatches: ['#453D30', '#E0A83F', '#F2ECE0'],
    tags: ['Dog Training'],
  },
]

export const INDUSTRY_GROUPS: IndustryGroup[] = [
  {
    id: 'home',
    label: 'Home Services',
    types: ['Plumber', 'Electrician', 'HVAC', 'Roofer', 'Painter', 'Landscaper', 'Pest Control'],
  },
  {
    id: 'health',
    label: 'Health & Medical',
    types: ['Dentist', 'Chiropractor', 'Physical Therapist', 'Optometrist', 'Massage Therapist'],
  },
  {
    id: 'professional',
    label: 'Professional Services',
    types: ['Accountant', 'Lawyer', 'Insurance Agent', 'Financial Advisor', 'Real Estate Agent'],
  },
  {
    id: 'auto',
    label: 'Auto Services',
    types: ['Auto Repair', 'Auto Body Shop', 'Car Detailing', 'Tire Shop'],
  },
  {
    id: 'beauty',
    label: 'Beauty & Wellness',
    types: ['Hair Salon', 'Nail Salon', 'Spa', 'Esthetician'],
  },
  {
    id: 'pet',
    label: 'Pet Services',
    types: ['Dog Groomer', 'Veterinarian', 'Pet Boarding', 'Dog Training'],
  },
  {
    id: 'creative',
    label: 'Creative & Events',
    types: ['Photographer', 'Videographer', 'Caterer', 'Event Planner'],
  },
  {
    id: 'fitness',
    label: 'Fitness & Education',
    types: ['Personal Trainer', 'Yoga Studio', 'Dance Studio', 'Music Teacher', 'Tutor'],
  },
  {
    id: 'construction',
    label: 'Construction & Design',
    types: ['General Contractor', 'Remodeler', 'Interior Designer', 'House Cleaning'],
  },
]

function t(
  id: string,
  name: string,
  badge: Template['badge'],
  variant: Template['variant'],
  description: string,
  swatches: [string, string, string]
): Template {
  return { id, name, badge, variant, description, swatches }
}

const TEMPLATES_BY_TYPE: Record<string, [Template, Template, Template]> = {
  'plumber': [
    t('plumber-cinematic', 'The Craft (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D wrench + copper pipe + water WebGL scene, full scroll choreography', ['#0A1F33', '#0E7C86', '#C77B3B']),
    t('plumber-dynamic',   'The Craft (Dynamic)',   'Dynamic',   'B', 'Same identity, looping video hero + lighter motion',                                    ['#0A1F33', '#0E7C86', '#C77B3B']),
    t('plumber-refined',   'The Craft (Refined)',   'Refined',   'C', 'Same identity, calm — static photorealistic render, minimal transitions',              ['#0A1F33', '#0E7C86', '#C77B3B']),
  ],
  'electrician': [
    t('electrician-cinematic', 'Live Current (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D breaker panel with animated current flow, interactive hover', ['#0B0F14', '#F4A300', '#2E5EFF']),
    t('electrician-dynamic',   'Live Current (Dynamic)',   'Dynamic',   'B', 'Same identity, looping panel animation, lighter motion',                        ['#0B0F14', '#F4A300', '#2E5EFF']),
    t('electrician-refined',   'Live Current (Refined)',   'Refined',   'C', 'Same identity, calm — static photorealistic panel render',                      ['#0B0F14', '#F4A300', '#2E5EFF']),
  ],
  'hvac': [
    t('hvac-cinematic', 'Comfort Zone (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D house cross-section, mouse-driven hot/cold thermal zones', ['#0B1D26', '#FF6A3D', '#2FD5C8']),
    t('hvac-dynamic',   'Comfort Zone (Dynamic)',   'Dynamic',   'B', 'Same identity, looping thermal animation, lighter motion',                  ['#0B1D26', '#FF6A3D', '#2FD5C8']),
    t('hvac-refined',   'Comfort Zone (Refined)',   'Refined',   'C', 'Same identity, calm — static cinemagraph hero, minimal transitions',        ['#0B1D26', '#FF6A3D', '#2FD5C8']),
  ],
  'roofer': [
    t('roofer-cinematic', 'The Overhead (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D exploded roof cross-section, scroll-peeled layers, storm particles', ['#1C2027', '#3D6B8C', '#8B5A2B']),
    t('roofer-dynamic',   'The Overhead (Dynamic)',   'Dynamic',   'B', 'Same identity, looping layer-separation animation, lighter motion',                    ['#1C2027', '#3D6B8C', '#8B5A2B']),
    t('roofer-refined',   'The Overhead (Refined)',   'Refined',   'C', 'Same identity, calm — static gradient hero, minimal transitions',                      ['#1C2027', '#3D6B8C', '#8B5A2B']),
  ],
  'painter': [
    t('painter-cinematic', 'Live Color (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D room scene, cursor-driven live wall color + brush-wipe reveal', ['#F5F1EA', '#2D6A4F', '#1A1A1A']),
    t('painter-dynamic',   'Live Color (Dynamic)',   'Dynamic',   'B', 'Same identity, auto-cycling color palette, lighter motion',                       ['#F5F1EA', '#2D6A4F', '#1A1A1A']),
    t('painter-refined',   'Live Color (Refined)',   'Refined',   'C', 'Same identity, calm — static single-tone gradient hero',                          ['#F5F1EA', '#2D6A4F', '#1A1A1A']),
  ],
  'landscaper': [
    t('landscaper-cinematic', 'The Growing Yard (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D dirt-to-lawn transformation, sprinkler-driven grass growth', ['#3D2817', '#3A7D44', '#4A90D9']),
    t('landscaper-dynamic',   'The Growing Yard (Dynamic)',   'Dynamic',   'B', 'Same identity, one scripted growth-wave sweep, lighter motion',              ['#3D2817', '#3A7D44', '#4A90D9']),
    t('landscaper-refined',   'The Growing Yard (Refined)',   'Refined',   'C', 'Same identity, calm — static soil-to-green gradient hero',                    ['#3D2817', '#3A7D44', '#4A90D9']),
  ],
  'pest control': [
    t('pest-control-cinematic', 'The Perimeter Shield (Cinematic)', 'Cinematic', 'A', 'Photorealistic shield dome around the home, pests dissolve at the boundary', ['#F7F7F5', '#2FBF8F', '#1A1A1A']),
    t('pest-control-dynamic',   'The Perimeter Shield (Dynamic)',   'Dynamic',   'B', 'Same identity, fixed-rhythm shield pulse, lighter motion',                    ['#F7F7F5', '#2FBF8F', '#1A1A1A']),
    t('pest-control-refined',   'The Perimeter Shield (Refined)',   'Refined',   'C', 'Same identity, calm — static protective glow, no pest imagery',               ['#F7F7F5', '#2FBF8F', '#1A1A1A']),
  ],
  'dentist': [
    t('dentist-cinematic', 'The Reveal (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D tooth product-shot, scroll-driven whitening sweep with sparkle trail', ['#0B1220', '#0EA5E9', '#7DD3FC']),
    t('dentist-dynamic',   'The Reveal (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG whitening sweep, lighter motion',                             ['#0B1220', '#0EA5E9', '#7DD3FC']),
    t('dentist-refined',   'The Reveal (Refined)',   'Refined',   'C', 'Same identity, calm — static premium-lit tooth render, minimal transitions',             ['#0B1220', '#0EA5E9', '#7DD3FC']),
  ],
  'chiropractor': [
    t('chiropractor-cinematic', 'The Realignment (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D spine, scroll-driven segment-by-segment realignment, tension-to-calm glow', ['#0C1A2E', '#F97316', '#06B6D4']),
    t('chiropractor-dynamic',   'The Realignment (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG spine realignment, lighter motion',                             ['#0C1A2E', '#F97316', '#06B6D4']),
    t('chiropractor-refined',   'The Realignment (Refined)',   'Refined',   'C', 'Same identity, calm — static aligned spine glow, minimal transitions',                     ['#0C1A2E', '#F97316', '#06B6D4']),
  ],
  'physical therapist': [
    t('physical-therapist-cinematic', 'The Range of Motion (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D shoulder rig, scroll-driven range-of-motion arc widening with % counter', ['#0C1A2E', '#0369A1', '#7DD3FC']),
    t('physical-therapist-dynamic',   'The Range of Motion (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG arm-arc sweep, lighter motion',                                ['#0C1A2E', '#0369A1', '#7DD3FC']),
    t('physical-therapist-refined',   'The Range of Motion (Refined)',   'Refined',   'C', 'Same identity, calm — static full-range arm glyph, minimal transitions',                  ['#0C1A2E', '#0369A1', '#7DD3FC']),
  ],
  'optometrist': [
    t('optometrist-cinematic', 'The Focus (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D eye/lens, scroll-driven depth-of-field blur-to-sharp reveal', ['#0B1126', '#1E3A8A', '#93C5FD']),
    t('optometrist-dynamic',   'The Focus (Dynamic)',   'Dynamic',   'B', 'Same identity, looping CSS blur-to-sharp sweep, lighter motion',                ['#0B1126', '#1E3A8A', '#93C5FD']),
    t('optometrist-refined',   'The Focus (Refined)',   'Refined',   'C', 'Same identity, calm — static sharp eye portrait, minimal transitions',          ['#0B1126', '#1E3A8A', '#93C5FD']),
  ],
  'massage therapist': [
    t('massage-therapist-cinematic', 'The Release (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D silhouette, scroll-driven tension knots dissolving into flowing ribbon particles', ['#1A0E2E', '#7E22CE', '#D8B4FE']),
    t('massage-therapist-dynamic',   'The Release (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG knot-to-ribbon dissolve, lighter motion',                              ['#1A0E2E', '#7E22CE', '#D8B4FE']),
    t('massage-therapist-refined',   'The Release (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-relaxed silhouette, minimal transitions',                       ['#1A0E2E', '#7E22CE', '#D8B4FE']),
  ],
  'accountant': [
    t('accountant-cinematic', 'The Balance (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D balance scale, scroll-driven chaos-to-order reorganization', ['#0A0F1E', '#1E6B4F', '#D4AF37']),
    t('accountant-dynamic',   'The Balance (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG tip-to-balance animation, lighter motion',         ['#0A0F1E', '#1E6B4F', '#D4AF37']),
    t('accountant-refined',   'The Balance (Refined)',   'Refined',   'C', 'Same identity, calm — static perfectly-balanced scale, minimal transitions',  ['#0A0F1E', '#1E6B4F', '#D4AF37']),
  ],
  'lawyer': [
    t('lawyer-cinematic', 'The Resolution (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D gavel strike, scroll-driven crack-to-healed marble transformation', ['#161311', '#A8834A', '#7A2E2E']),
    t('lawyer-dynamic',   'The Resolution (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG crack-heal animation, lighter motion',                     ['#161311', '#A8834A', '#7A2E2E']),
    t('lawyer-refined',   'The Resolution (Refined)',   'Refined',   'C', 'Same identity, calm — static healed marble surface, minimal transitions',             ['#161311', '#A8834A', '#7A2E2E']),
  ],
  'insurance agent': [
    t('insurance-agent-cinematic', 'The Umbrella (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D umbrella unfurling over a home, scroll-driven storm-particle deflection', ['#0A0F1E', '#1E3A5F', '#60A5FA']),
    t('insurance-agent-dynamic',   'The Umbrella (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG umbrella-open animation, lighter motion',                       ['#0A0F1E', '#1E3A5F', '#60A5FA']),
    t('insurance-agent-refined',   'The Umbrella (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-open umbrella, minimal transitions',                    ['#0A0F1E', '#1E3A5F', '#60A5FA']),
  ],
  'financial advisor': [
    t('financial-advisor-cinematic', 'The Growth (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D coin-to-tree growth, scroll-driven root/trunk/branch/leaf unfurl', ['#0A0F1E', '#064E3B', '#6EE7B7']),
    t('financial-advisor-dynamic',   'The Growth (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG tree-growth animation, lighter motion',                  ['#0A0F1E', '#064E3B', '#6EE7B7']),
    t('financial-advisor-refined',   'The Growth (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-grown tree, minimal transitions',                ['#0A0F1E', '#064E3B', '#6EE7B7']),
  ],
  'real estate agent': [
    t('real-estate-agent-cinematic', 'The Blueprint (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D house, scroll-driven wireframe-to-solid materialization with landscaping', ['#0A0F1E', '#B45309', '#FCD34D']),
    t('real-estate-agent-dynamic',   'The Blueprint (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG wireframe-to-solid animation, lighter motion',                   ['#0A0F1E', '#B45309', '#FCD34D']),
    t('real-estate-agent-refined',   'The Blueprint (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-materialized home, minimal transitions',                 ['#0A0F1E', '#B45309', '#FCD34D']),
  ],
  'auto repair': [
    t('auto-repair-cinematic', 'The Rebuild (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D engine, scroll-driven exploded parts assembling with lock-in sparks', ['#0F1115', '#DC2626', '#94A3B8']),
    t('auto-repair-dynamic',   'The Rebuild (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG parts-assembling animation, lighter motion',                 ['#0F1115', '#DC2626', '#94A3B8']),
    t('auto-repair-refined',   'The Rebuild (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-assembled engine, minimal transitions',              ['#0F1115', '#DC2626', '#94A3B8']),
  ],
  'auto body shop': [
    t('auto-body-shop-cinematic', 'The Restoration (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D body panel, scroll-driven dent-to-smooth geometry + dull-to-glossy repaint', ['#16181D', '#B91C1C', '#E5E7EB']),
    t('auto-body-shop-dynamic',   'The Restoration (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG dent-heal animation, lighter motion',                             ['#16181D', '#B91C1C', '#E5E7EB']),
    t('auto-body-shop-refined',   'The Restoration (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-restored glossy panel, minimal transitions',              ['#16181D', '#B91C1C', '#E5E7EB']),
  ],
  'car detailing': [
    t('car-detailing-cinematic', 'The Shine (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D car body, scroll-driven grime-to-gloss reveal with water beading + wax sweep', ['#0B0C0E', '#2F6FFF', '#C9CDD3']),
    t('car-detailing-dynamic',   'The Shine (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG shine-reveal animation, lighter motion',                                ['#0B0C0E', '#2F6FFF', '#C9CDD3']),
    t('car-detailing-refined',   'The Shine (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-detailed car, minimal transitions',                             ['#0B0C0E', '#2F6FFF', '#C9CDD3']),
  ],
  'tire shop': [
    t('tire-shop-cinematic', 'The Grip (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D tire, scroll-driven grip test across dry, wet, and snow conditions', ['#141619', '#C81D30', '#F2B705']),
    t('tire-shop-dynamic',   'The Grip (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG condition-cycle animation, lighter motion',                ['#141619', '#C81D30', '#F2B705']),
    t('tire-shop-refined',   'The Grip (Refined)',   'Refined',   'C', 'Same identity, calm — static tire with condition chips, minimal transitions',         ['#141619', '#C81D30', '#F2B705']),
  ],
  'hair salon': [
    t('hair-salon-cinematic', 'The Transformation (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D hair strands, scroll-driven frizzy-to-sleek transformation', ['#1A1614', '#C98B6B', '#F3E9DE']),
    t('hair-salon-dynamic',   'The Transformation (Dynamic)',   'Dynamic',   'B', 'Same identity, looping canvas frizzy-to-sleek animation, lighter motion',    ['#1A1614', '#C98B6B', '#F3E9DE']),
    t('hair-salon-refined',   'The Transformation (Refined)',   'Refined',   'C', 'Same identity, calm — static sleek strand glyph, minimal transitions',       ['#1A1614', '#C98B6B', '#F3E9DE']),
  ],
  'nail salon': [
    t('nail-salon-cinematic', 'The Polish (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D nail form, scroll-driven rising lacquer fill + glossy top-coat sweep', ['#14121A', '#D0355C', '#E8C99B']),
    t('nail-salon-dynamic',   'The Polish (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG rising-fill animation, lighter motion',                     ['#14121A', '#D0355C', '#E8C99B']),
    t('nail-salon-refined',   'The Polish (Refined)',   'Refined',   'C', 'Same identity, calm — static glossy nail glyph, minimal transitions',                  ['#14121A', '#D0355C', '#E8C99B']),
  ],
  'spa': [
    t('spa-cinematic', 'The Cairn (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D balancing stones, scroll-driven settle-into-balance with calming mist', ['#1B211D', '#C9A66B', '#EAEFE9']),
    t('spa-dynamic',   'The Cairn (Dynamic)',   'Dynamic',   'B', 'Same identity, looping canvas settle-and-ripple animation, lighter motion',              ['#1B211D', '#C9A66B', '#EAEFE9']),
    t('spa-refined',   'The Cairn (Refined)',   'Refined',   'C', 'Same identity, calm — static balanced cairn, minimal transitions',                       ['#1B211D', '#C9A66B', '#EAEFE9']),
  ],
  'esthetician': [
    t('esthetician-cinematic', 'The Radiance (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D glowing orb, scroll-driven surface-smoothing with rising inner glow', ['#1E1A17', '#E8927C', '#F2E4D8']),
    t('esthetician-dynamic',   'The Radiance (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG turbulence-to-smooth animation, lighter motion',           ['#1E1A17', '#E8927C', '#F2E4D8']),
    t('esthetician-refined',   'The Radiance (Refined)',   'Refined',   'C', 'Same identity, calm — static luminous orb, minimal transitions',                      ['#1E1A17', '#E8927C', '#F2E4D8']),
  ],
  'dog groomer': [
    t('dog-groomer-cinematic', 'The Fluff (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D paw-print silhouette, scroll-driven bubble-pop reveal of fluffed fur', ['#1D1712', '#4FB0A5', '#F2E8D8']),
    t('dog-groomer-dynamic',   'The Fluff (Dynamic)',   'Dynamic',   'B', 'Same identity, looping canvas bubble-pop animation, lighter motion',                   ['#1D1712', '#4FB0A5', '#F2E8D8']),
    t('dog-groomer-refined',   'The Fluff (Refined)',   'Refined',   'C', 'Same identity, calm — static fluffed paw-print, minimal transitions',                  ['#1D1712', '#4FB0A5', '#F2E8D8']),
  ],
  'veterinarian': [
    t('veterinarian-cinematic', 'The Steady Pulse (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D heartbeat waveform, scroll-driven calm-and-certified reveal', ['#131B24', '#E8A94A', '#C9E8D8']),
    t('veterinarian-dynamic',   'The Steady Pulse (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG waveform-calming animation, lighter motion',       ['#131B24', '#E8A94A', '#C9E8D8']),
    t('veterinarian-refined',   'The Steady Pulse (Refined)',   'Refined',   'C', 'Same identity, calm — static settled pulse + stamp, minimal transitions',     ['#131B24', '#E8A94A', '#C9E8D8']),
  ],
  'pet boarding': [
    t('pet-boarding-cinematic', 'The Stay (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D den pods, scroll-driven staggered warm-glow ignition', ['#1C1712', '#E0A458', '#7C93A8']),
    t('pet-boarding-dynamic',   'The Stay (Dynamic)',   'Dynamic',   'B', 'Same identity, looping canvas ignition animation, lighter motion',      ['#1C1712', '#E0A458', '#7C93A8']),
    t('pet-boarding-refined',   'The Stay (Refined)',   'Refined',   'C', 'Same identity, calm — static warmly-lit pod cluster, minimal transitions', ['#1C1712', '#E0A458', '#7C93A8']),
  ],
  'dog training': [
    t('dog-training-cinematic', 'The Course (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D ring-gate course, scroll-driven wobble-to-precision trail', ['#14181D', '#4FD1E8', '#E8C468']),
    t('dog-training-dynamic',   'The Course (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG path-precision animation, lighter motion',       ['#14181D', '#4FD1E8', '#E8C468']),
    t('dog-training-refined',   'The Course (Refined)',   'Refined',   'C', 'Same identity, calm — static completed course, minimal transitions',        ['#14181D', '#4FD1E8', '#E8C468']),
  ],
  'photographer': [
    t('photographer-cinematic', 'The Aperture (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D camera aperture, scroll-driven blur-to-sharp closing + shutter-flash reveal', ['#17151A', '#C08552', '#E8E6E0']),
    t('photographer-dynamic',   'The Aperture (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG iris-closing animation, lighter motion',                              ['#17151A', '#C08552', '#E8E6E0']),
    t('photographer-refined',   'The Aperture (Refined)',   'Refined',   'C', 'Same identity, calm — static partially-closed iris + print, minimal transitions',                ['#17151A', '#C08552', '#E8E6E0']),
  ],
  'videographer': [
    t('videographer-cinematic', 'The Take (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D filmstrip panels, scroll-driven scattered-to-aligned reel', ['#16141F', '#8B5CF6', '#E8A857']),
    t('videographer-dynamic',   'The Take (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG panel-alignment animation, lighter motion',       ['#16141F', '#8B5CF6', '#E8A857']),
    t('videographer-refined',   'The Take (Refined)',   'Refined',   'C', 'Same identity, calm — static aligned filmstrip, minimal transitions',        ['#16141F', '#8B5CF6', '#E8A857']),
  ],
  'caterer': [
    t('caterer-cinematic', 'The Spread (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D cloche domes, scroll-driven staggered lift-and-reveal', ['#1E1712', '#E0A030', '#8FAE7D']),
    t('caterer-dynamic',   'The Spread (Dynamic)',   'Dynamic',   'B', 'Same identity, looping canvas dome-lift animation, lighter motion',      ['#1E1712', '#E0A030', '#8FAE7D']),
    t('caterer-refined',   'The Spread (Refined)',   'Refined',   'C', 'Same identity, calm — static lifted domes, minimal transitions',         ['#1E1712', '#E0A030', '#8FAE7D']),
  ],
  'event planner': [
    t('event-planner-cinematic', 'The Reveal (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D venue, scroll-driven staged lights + drapes + centerpieces reveal', ['#211320', '#D4AF6A', '#E8B4C0']),
    t('event-planner-dynamic',   'The Reveal (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG staged-reveal animation, lighter motion',                 ['#211320', '#D4AF6A', '#E8B4C0']),
    t('event-planner-refined',   'The Reveal (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-decorated venue, minimal transitions',            ['#211320', '#D4AF6A', '#E8B4C0']),
  ],
  'personal trainer': [
    t('personal-trainer-cinematic', 'The Load (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D barbell, scroll-driven plate-loading + bar-flex under strain', ['#16141B', '#E8543A', '#9CA3AB']),
    t('personal-trainer-dynamic',   'The Load (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG bar-bending animation, lighter motion',             ['#16141B', '#E8543A', '#9CA3AB']),
    t('personal-trainer-refined',   'The Load (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-loaded barbell, minimal transitions',       ['#16141B', '#E8543A', '#9CA3AB']),
  ],
  'yoga studio': [
    t('yoga-studio-cinematic', 'The Flow (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D closed-loop ribbon, scroll-driven jagged-to-smooth flow', ['#16211E', '#C97B5A', '#F0E6D8']),
    t('yoga-studio-dynamic',   'The Flow (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG flow-morph animation, lighter motion',          ['#16211E', '#C97B5A', '#F0E6D8']),
    t('yoga-studio-refined',   'The Flow (Refined)',   'Refined',   'C', 'Same identity, calm — static smooth flowing loop, minimal transitions',    ['#16211E', '#C97B5A', '#F0E6D8']),
  ],
  'dance studio': [
    t('dance-studio-cinematic', 'The Routine (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D ribbon trails, scroll-driven fragments weaving into a braided helix', ['#1A0F1C', '#E88BA3', '#B8A8D9']),
    t('dance-studio-dynamic',   'The Routine (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG braid-weaving animation, lighter motion',                  ['#1A0F1C', '#E88BA3', '#B8A8D9']),
    t('dance-studio-refined',   'The Routine (Refined)',   'Refined',   'C', 'Same identity, calm — static settled braid, minimal transitions',                     ['#1A0F1C', '#E88BA3', '#B8A8D9']),
  ],
  'music teacher': [
    t('music-teacher-cinematic', 'The Harmony (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D vibrating strings, scroll-driven dissonance-to-synchronization', ['#1D1712', '#D9A94E', '#5CA8A0']),
    t('music-teacher-dynamic',   'The Harmony (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG string-synchronizing animation, lighter motion',       ['#1D1712', '#D9A94E', '#5CA8A0']),
    t('music-teacher-refined',   'The Harmony (Refined)',   'Refined',   'C', 'Same identity, calm — static synchronized strings, minimal transitions',          ['#1D1712', '#D9A94E', '#5CA8A0']),
  ],
  'tutor': [
    t('tutor-cinematic', 'The Connection (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D node network, scroll-driven constellation forming', ['#12161F', '#4FA8E8', '#E8B84F']),
    t('tutor-dynamic',   'The Connection (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG network-drawing animation, lighter motion', ['#12161F', '#4FA8E8', '#E8B84F']),
    t('tutor-refined',   'The Connection (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-connected network, minimal transitions', ['#12161F', '#4FA8E8', '#E8B84F']),
  ],
  'general contractor': [
    t('general-contractor-cinematic', 'The Build (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D structural frame, scroll-driven floor-by-floor vertical growth', ['#17181A', '#E8752E', '#6E8CA0']),
    t('general-contractor-dynamic',   'The Build (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG floor-growth animation, lighter motion',              ['#17181A', '#E8752E', '#6E8CA0']),
    t('general-contractor-refined',   'The Build (Refined)',   'Refined',   'C', 'Same identity, calm — static topped-out frame, minimal transitions',             ['#17181A', '#E8752E', '#6E8CA0']),
  ],
  'remodeler': [
    t('remodeler-cinematic', 'The Remodel (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D room cutaway, scroll-driven wipe-triggered worn-to-renovated swap', ['#16191C', '#4FA893', '#EDE3D3']),
    t('remodeler-dynamic',   'The Remodel (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG wipe-sweep animation, lighter motion',                    ['#16191C', '#4FA893', '#EDE3D3']),
    t('remodeler-refined',   'The Remodel (Refined)',   'Refined',   'C', 'Same identity, calm — static fully-renovated room, minimal transitions',             ['#16191C', '#4FA893', '#EDE3D3']),
  ],
  'interior designer': [
    t('interior-designer-cinematic', 'The Space (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D sofa, scroll-driven cold-to-warm room transformation', ['#1B1714', '#C06B4A', '#DCE0C8']),
    t('interior-designer-dynamic',   'The Space (Dynamic)',   'Dynamic',   'B', 'Same identity, looping canvas room-mood animation, lighter motion',      ['#1B1714', '#C06B4A', '#DCE0C8']),
    t('interior-designer-refined',   'The Space (Refined)',   'Refined',   'C', 'Same identity, calm — static styled room, minimal transitions',          ['#1B1714', '#C06B4A', '#DCE0C8']),
  ],
  'house cleaning': [
    t('house-cleaning-cinematic', 'The Fresh Start (Cinematic)', 'Cinematic', 'A', 'Photorealistic 3D debris convergence, scroll-driven dull-to-glossy floor reveal', ['#12181A', '#4FD9C4', '#E4F5F0']),
    t('house-cleaning-dynamic',   'The Fresh Start (Dynamic)',   'Dynamic',   'B', 'Same identity, looping SVG debris-clearing animation, lighter motion',           ['#12181A', '#4FD9C4', '#E4F5F0']),
    t('house-cleaning-refined',   'The Fresh Start (Refined)',   'Refined',   'C', 'Same identity, calm — static sparkling clean floor, minimal transitions',        ['#12181A', '#4FD9C4', '#E4F5F0']),
  ],
}

export function getTemplates(category: string): [Template, Template, Template] {
  const key = (category ?? '').toLowerCase().trim()
  if (TEMPLATES_BY_TYPE[key]) return TEMPLATES_BY_TYPE[key]
  for (const [k, v] of Object.entries(TEMPLATES_BY_TYPE)) {
    if (key.includes(k) || k.includes(key)) return v
  }
  return TEMPLATES_BY_TYPE['general contractor']
}
