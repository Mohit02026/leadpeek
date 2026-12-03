import { z } from 'zod'
import { Count, LocationId, Position, measured, section } from './common'

// Page 3 (front doors and cities) and page 4 (5x5 grids).

const MapWinner = z.object({
  name: z.string().min(1),
  position: Position.nullable(),
  // A different business whose name could be mistaken for the client's.
  lookalike: z.boolean(),
}).strict()

const OrganicLeader = z.object({
  name: z.string().min(1),
  kind: z.enum(['business', 'directory', 'closed-listing']),
}).strict()

// One treatment searched from one clinic's address (Google Maps, mobile).
// resultCount: results the search returned (unreadable rows included); sparse when fewer than the grid's SPARSE_BELOW.
// Optional: rows saved before these existed carry neither, and the narrative must not claim a count for them.
export const DoorSearch = measured({
  locationId: LocationId,
  treatment: z.string().min(1),
  position: Position.nullable(),
  resultCount: Count.optional(),
  sparse: z.boolean().optional(),
})

// One search across a city (Google desktop, city location, top 20).
// mapPosition null = not in the map pack's top 3 or not returned; the exact rank is unknown then.
// noMapPack true = the search showed no map pack at all: nothing to be missing from, so mapPosition is null and mapWinners empty.
// Data saved before the field existed read as false (a pack was shown).
export const CitySearch = measured({
  locationId: LocationId,
  treatment: z.string().min(1),
  query: z.string().min(1),
  mapPosition: Position.nullable(),
  noMapPack: z.boolean().default(false),
  mapWinners: z.array(MapWinner).max(3),
  websiteBest: Position.nullable(),
  websiteReads: z.array(Position.nullable()).max(5).nullable(),
  organicLeader: OrganicLeader.nullable(),
  // Organic and map-pack results in the read the row comes from; sparse as for DoorSearch. Optional for older rows.
  resultCount: Count.optional(),
  sparse: z.boolean().optional(),
})

// searches counts every city search; noPack is how many of them showed no map pack (inTop3 can only come from the rest).
const CityTally = z.object({ locationId: LocationId, searches: Count, inTop3: Count, noPack: Count.default(0) }).strict()

// The city searches of a tally that showed a map pack, the only ones the client can be missing from.
export const packSearches = (t: { searches: number; noPack: number }): number => t.searches - t.noPack

// The one sentence every page and template uses when the city half was not run.
export const cityNotRunLine = (reason: string): string => `City searches were not run: ${reason.replace(/[\s.,;:!?]+$/, '')}.`

export const Standing = section({
  // Zero is allowed: a company with no Google profile has no front door to search from, only city searches.
  doorSearches: z.array(DoorSearch).max(32),
  // Empty when no city search was run or none returned a result; cityNotRun then says why, in plain words.
  citySearches: z.array(CitySearch).max(32),
  cityNotRun: z.string().min(1).max(240).optional(),
  tallies: z.object({
    doorSearches: Count,
    doorNumberOne: Count,
    doorTop3: Count,
    city: z.array(CityTally).max(4),
  }).strict(),
})

// cells[row][col]: row 0 is north, col 0 is west, [2][2] is the clinic. null = off view or empty.
const Cells = z.array(z.array(Position.nullable()).length(5)).length(5)
const GridLeader = z.object({ name: z.string().min(1), wins: Count }).strict()

export const LocationGrid = measured({
  locationId: LocationId,
  spacingKm: z.number().positive(),
  offViewColumns: z.array(z.boolean()).length(5),
  cells: Cells,
  top3: Count,
  counted: Count,
  clientWins: Count,
  leaders: z.array(GridLeader).max(5),
  // Optional: grids stored before these counts existed carry neither.
  lostPoints: Count.optional(),
  sparsePoints: Count.optional(),
})

// The check behind excluding the edge columns: a grid re-run centred off the clinic.
const OffViewTest = measured({
  locationId: LocationId,
  offsetMeters: z.number().positive(),
  appearedInColumn: z.enum(['east', 'west', 'north', 'south']),
})

export const Grids = section({
  search: z.string().min(1),
  device: z.enum(['mobile', 'desktop']),
  grids: z.array(LocationGrid).min(1).max(4),
  offViewTest: OffViewTest.nullable(),
})
