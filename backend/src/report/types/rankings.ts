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
export const DoorSearch = measured({
  locationId: LocationId,
  treatment: z.string().min(1),
  position: Position.nullable(),
})

// One search across a city (Google desktop, city location, top 20).
// mapPosition null = not in the map pack's top 3 or not returned; the exact rank is unknown then.
export const CitySearch = measured({
  locationId: LocationId,
  treatment: z.string().min(1),
  query: z.string().min(1),
  mapPosition: Position.nullable(),
  mapWinners: z.array(MapWinner).max(3),
  websiteBest: Position.nullable(),
  websiteReads: z.array(Position.nullable()).max(5).nullable(),
  organicLeader: OrganicLeader.nullable(),
})

const CityTally = z.object({ locationId: LocationId, searches: Count, inTop3: Count }).strict()

export const Standing = section({
  // Zero is allowed: a company with no Google profile has no front door to search from, only city searches.
  doorSearches: z.array(DoorSearch).max(32),
  citySearches: z.array(CitySearch).min(1).max(32),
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
