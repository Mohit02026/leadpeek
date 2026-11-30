// A schema.org @type that names a local business, for reading the business name out of a site's own JSON-LD.
// Matched on word parts instead of an exact list so a sector nobody listed (Florist, LegalService, TattooParlor) still counts. Types that
// are not the business (Person, Offer, Service, WebSite) share none of these parts, and callers drop them before this test.
export const LOCAL_BUSINESS_TYPE = new RegExp([
  'business', 'plumber', 'electrician', 'dentist', 'dental', 'salon', 'spa', 'store', 'restaurant', 'clinic', 'physician', 'attorney',
  'contractor', 'roofing', 'hvac', 'gym', 'studio', 'repair', 'cleaning', 'veterinar', 'accountant', 'accounting', 'realestate', 'painter',
  'landscap', 'professionalservice', 'chiropract', 'photograph', 'locksmith', 'florist', 'bakery', 'legal', 'notary', 'insurance',
  'financial', 'tattoo', 'health', 'club', 'moving', 'childcare', 'daycare', 'laundry', 'pharmacy', 'optician', 'agency', 'cafe', 'barorpub',
  'hotel', 'lodging', 'hospital', 'care', 'dealer', 'beauty', 'barber', 'medical', 'auto', 'library', 'school', 'parlor', 'parlour',
].join('|'), 'i')
