export const CATEGORY_TO_TEMPLATE: Record<string, string> = {
  // Home services
  plumber: 'home-plumber',
  electrician: 'home-electrician',
  roofer: 'home-roofer',
  hvac: 'home-hvac',
  painter: 'home-painter',
  landscaper: 'home-landscaper',
  'pest control': 'home-pest',
  // Beauty & wellness
  barbershop: 'beauty-barbershop',
  'hair salon': 'beauty-salon',
  'nail salon': 'beauty-nailsalon',
  esthetician: 'beauty-esthetician',
  spa: 'beauty-spa',
  'massage therapist': 'beauty-massage',
  // Health & medical
  dentist: 'health-dentist',
  chiropractor: 'health-chiro',
  'physical therapist': 'health-physio',
  optometrist: 'health-optometrist',
  'massage therapy': 'health-massage',
  acupuncture: 'health-acupuncture',
  // Professional services
  accountant: 'pro-accountant',
  lawyer: 'pro-lawyer',
  'insurance agent': 'pro-insurance',
  'financial advisor': 'pro-financial',
  'real estate agent': 'pro-realestate',
  notary: 'pro-notary',
  // Auto
  'auto repair': 'auto-repair',
  'auto body shop': 'auto-body',
  'car detailing': 'auto-detailing',
  'tire shop': 'auto-tire',
  towing: 'auto-towing',
  // Pet
  'dog groomer': 'pet-groomer',
  veterinarian: 'pet-vet',
  'pet sitting': 'pet-sitting',
  'dog training': 'pet-training',
  'pet boarding': 'pet-boarding',
  // Creative & events
  photographer: 'creative-photographer',
  videographer: 'creative-videographer',
  caterer: 'food-catering',
  'event planner': 'events-planner',
  catering: 'food-catering',
  // Fitness & education
  'personal trainer': 'fitness-trainer',
  'yoga studio': 'fitness-yoga',
  'dance studio': 'fitness-dance',
  'music teacher': 'edu-music',
  tutor: 'edu-tutor',
  // Construction & design
  'general contractor': 'construct-general',
  remodeler: 'construct-remodel',
  'interior designer': 'construct-interior',
  // Cleaning
  'house cleaning': 'clean-house',
  'commercial cleaning': 'clean-commercial',
  laundry: 'clean-laundry',
  // Food
  restaurant: 'food-restaurant',
  'food truck': 'food-truck',
  bakery: 'food-bakery',
}

export const CATEGORIES = [
  { label: 'Home Services', options: ['Plumber', 'Electrician', 'Roofer', 'HVAC'] },
  { label: 'Beauty & Personal Care', options: ['Barbershop', 'Hair Salon', 'Nail Salon', 'Esthetician'] },
  { label: 'Restaurants & Food', options: ['Restaurant', 'Food Truck', 'Catering', 'Bakery'] },
  { label: 'Auto Services', options: ['Auto Repair', 'Car Detailing', 'Tire Shop', 'Towing'] },
  { label: 'Health & Wellness', options: ['Chiropractor', 'Massage Therapy', 'Physical Therapy', 'Acupuncture'] },
  { label: 'Pet Services', options: ['Dog Groomer', 'Pet Sitting', 'Dog Training', 'Pet Boarding'] },
  { label: 'Cleaning Services', options: ['House Cleaning', 'Commercial Cleaning', 'Laundry'] },
  { label: 'Professional Services', options: ['Accountant', 'Notary', 'Insurance Agent'] },
]
