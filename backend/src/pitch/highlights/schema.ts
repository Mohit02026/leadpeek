// The schemas live in ../types (Facts embeds Highlights); this module re-exports them with the caps.
export { Highlights, HighlightsRaw } from '../types'

export const CAPS = { credentials: 8, team: 8, offers: 4, differentiators: 6 } as const
