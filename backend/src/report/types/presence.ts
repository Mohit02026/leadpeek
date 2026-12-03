import { z } from 'zod'
import { Count, LocationId, Position, Provenance, Rating, Slug, measured, section } from './common'

// Page 5 (other names), page 6 (Google profiles), page 7 (backlinks and volumes).

const NameRanking = z.object({
  search: z.string().min(1),
  surface: z.enum(['maps', 'google']),
  theirPosition: Position,
  yourPosition: Position.nullable(),
}).strict()

// A business or listing tied to the client's address, phone or brand.
// ownership 'unconfirmed' is the human-confirm flag: the admin UI flips it after a person checks.
const OtherName = z.object({
  id: Slug,
  name: z.string().min(1),
  kind: z.enum(['duplicate-profile', 'closed-listing', 'different-business']),
  locationId: LocationId,
  surfaces: z.array(z.string().min(1)).min(1),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  reviews: Count.nullable(),
  listedAsClosed: z.boolean(),
  rankings: z.array(NameRanking).max(6),
  mapPackSearches: z.array(z.string().min(1)).max(6),
  aiNamedBy: z.array(z.string().min(1)).max(4),
  ownership: z.enum(['unconfirmed', 'confirmed-other', 'confirmed-client']),
  source: Provenance,
}).strict()

export const OtherNames = section({
  brandSearch: z.string().min(1),
  items: z.array(OtherName).max(6),
  // Searches that failed or were skipped, so 'nothing found' is never read as 'nothing checked'.
  notes: z.array(z.string().min(1)).max(6).optional(),
})

const Rival = measured({
  name: z.string().min(1),
  area: z.string().nullable(),
  reviews: Count,
  rating: Rating,
})

export const Profile = measured({
  locationId: LocationId,
  label: z.string().min(1),
  reviews: Count,
  rating: Rating,
  // null = the profile did not say (no star breakdown, no claimed flag). Unknown, never zero or false; page 6 prints "not shown".
  oneStar: Count.nullable(),
  claimed: z.boolean().nullable(),
  categories: z.array(z.string().min(1)).max(10),
  phone: z.string().nullable(),
  // Largest profile in this clinic's door search; read by its own call.
  rival: Rival.nullable(),
  // Optional: rows stored before these fields existed do not carry them. hasHours: the profile posts clock hours.
  hasHours: z.boolean().optional(),
  websiteUrl: z.string().nullable().optional(),
})

export const Profiles = section({
  rows: z.array(Profile).min(1).max(4),
  totalReviews: Count,
  mostOneStar: z.object({ locationId: LocationId, pct: z.number().min(0).max(100) }).strict().nullable(),
})

const LookalikeDomain = measured({
  domain: z.string().min(1),
  links: Count,
  since: z.number().int().min(1990).max(2100).nullable(),
  itemId: Slug.nullable(),
})

export const Backlinks = section({
  overview: measured({
    referringDomains: Count,
    totalLinks: Count,
    authorityScore: z.number().min(0).max(100),
    spamFiltered: z.boolean(),
  }),
  // false = the overview's list of referring domains did not come back, so the numbers above are real but the lookalike
  // domain (null) and the directories (empty) were never searched for: neither means "none found". Older data reads as true.
  listRead: z.boolean().default(true),
  lookalikeDomain: LookalikeDomain.nullable(),
  directories: measured({ domains: z.array(z.string().min(1)).max(20) }),
})

const KeywordVolume = measured({
  locationId: LocationId,
  query: z.string().min(1),
  // null = the tool returned no volume; the keyword is left out of the chart and the share.
  volume: Count.nullable(),
})

export const Volumes = section({
  rows: z.array(KeywordVolume).min(1).max(40),
  share: z.object({
    focusLocationId: LocationId,
    focusVolume: Count,
    measuredTotal: Count,
    focusPct: z.number().min(0).max(100),
  }).strict().nullable(),
})
