import { z } from 'zod'

// The judge: does our page beat the client's own homepage? A binary checklist on our page (yes/no with a reason,
// never a 1-10 score) and a pairwise verdict between the two first screens. Pairwise runs in both orders.

export const CHECKLIST: ReadonlyArray<{ id: string; ask: string }> = [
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
  pairwise: Array<{ order: 'ours-first' | 'theirs-first'; winner: 'ours' | 'theirs' | 'tie'; reasons: string[] }>
  winner: 'ours' | 'theirs' | 'tie'
  fixes: Array<{ region: string; change: string }>
  beats: boolean
}
