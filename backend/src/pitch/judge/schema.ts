import { z } from 'zod'

// The judge: does our page beat the client's own homepage? A binary checklist on our page (yes/no with a reason,
// never a 1-10 score) and a pairwise verdict between the two first screens. Pairwise runs in both orders.

// group 'creative' items measure distinctiveness; they are reported apart from the 16 core items so scores stay comparable.
export const CHECKLIST: ReadonlyArray<{ id: string; ask: string; group?: 'creative' }> = [
  { id: 'name-first-screen', ask: 'The business name or logo is clear on the first screen at 1440.' },
  { id: 'phone-first-screen', ask: 'The phone number is visible on the first screen at 1440 without scrolling.' },
  { id: 'phone-mobile', ask: 'The phone number is visible on the first screen at 390.' },
  { id: 'one-action', ask: 'There is one clear action (call), not several competing buttons.' },
  { id: 'headline', ask: 'The headline is legible, has good contrast and says what the business is.' },
  { id: 'hero-image', ask: 'The main photo is sharp, large enough, relevant to the trade and shows its subject well.' },
  { id: 'hierarchy', ask: 'There are at least three clearly different type levels (headline, section heading, body).' },
  { id: 'rhythm', ask: 'Spacing is even and planned: no large dead voids, no cramped blocks.' },
  { id: 'no-default-look', ask: 'Every list, table and block is styled; nothing looks like an unstyled browser default.' },
  { id: 'no-overlap', ask: 'Nothing overlaps or is cut off: no text over text, no clipped words or faces.' },
  { id: 'proof-early', ask: 'Proof of credibility (rating, credentials, years, named people) shows within the first two screens.' },
  { id: 'mobile-comfort', ask: 'At 390 the margins, text size and spacing are comfortable to read.' },
  { id: 'same-business', ask: "It looks like the same business as the client's own homepage (colour, type character, tone)." },
  { id: 'premium', ask: 'It looks crafted and premium for this trade, not like a template.' },
  { id: 'no-repeats', ask: 'No fact or stat is shown twice, and no two sections say the same thing.' },
  { id: 'close', ask: 'The closing section makes calling easy: the number is large and address and hours are clear.' },
  { id: 'distinct', ask: 'It is specific to this business: its photographs, people, credentials and wording could not be dropped into another business\'s page.', group: 'creative' },
  { id: 'memorable', ask: 'One moment is memorable: you could describe it to someone else in one sentence (a crop, a type scale, a number, a layout).', group: 'creative' },
  { id: 'unlike-category', ask: 'It does not look like the typical page of this trade: the usual template, palette and stock moves are absent.', group: 'creative' },
]

// First-pass gate items from the designer's second skill. Asked only when the gate is on (PITCH_JUDGE_GATE=1), and reported
// apart from the 16 core and 3 creative items, so earlier scores stay comparable.
export const GATE_CHECKS: ReadonlyArray<{ id: string; ask: string }> = [
  { id: 'face-clear', ask: "No text sits across a person's face or the main subject of a photograph." },
  { id: 'logo-legible', ask: 'The logo or business name is clearly legible against the background it sits on, in the header and in the footer.' },
  { id: 'photos-render', ask: 'Every photograph shows: none is a blank box, a broken image or a flat colour panel standing in for a photo.' },
  { id: 'flat-colour', ask: 'There are no gradients, glows or gradient scrims anywhere; colour is flat.' },
]

export const Item = z.object({ id: z.string(), pass: z.boolean(), why: z.string().min(3).max(200) }).strict()
export const Fix = z.object({ region: z.string().min(3), change: z.string().min(10) }).strict()

export const JudgeReply = z.object({
  items: z.array(Item),
  pairwise: z.object({ winner: z.enum(['A', 'B', 'tie']), reasons: z.array(z.string().min(5)).min(1).max(4) }).strict(),
  fixes: z.array(Fix).max(6),
}).strict()
export type JudgeReply = z.infer<typeof JudgeReply>

export interface JudgeResult {
  passed: number
  total: number
  failed: Array<{ id: string; why: string }>
  creative: { passed: number; total: number; failed: Array<{ id: string; why: string }> }
  gate?: { passed: number; total: number; failed: Array<{ id: string; why: string }> }
  pairwise: Array<{ order: 'ours-first' | 'theirs-first'; winner: 'ours' | 'theirs' | 'tie'; reasons: string[] }>
  winner: 'ours' | 'theirs' | 'tie'
  fixes: Array<{ region: string; change: string }>
  beats: boolean
}
