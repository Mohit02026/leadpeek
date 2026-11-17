import { z } from 'zod'
import { Count, LocationId, Position, Slug, measured, section } from './common'

// Page 8: 4 assistants x 2 questions. The verdict wording is a narrative slot;
// everything the verdict states is a field here.

const CitedSource = z.object({
  kind: z.enum(['own-site', 'directory', 'yelp', 'other-business-site', 'other']),
  label: z.string().min(1).nullable(),
  url: z.string().url().nullable(),
}).strict()

const Question = z.object({ id: Slug, locationId: LocationId, text: z.string().min(1) }).strict()

// One answer per assistant per question, web search on. A sample, not a rate.
export const Answer = measured({
  questionId: Slug,
  assistant: z.string().min(1),
  named: z.boolean(),
  // Place in the answer's list when the client is named (1 = listed first).
  position: Position.nullable(),
  // Businesses named in place of the client, in the order the answer gave them.
  pickedInstead: z.array(z.string().min(1)).max(10),
  // The answer named a business whose name is easy to confuse with the client's.
  lookalikeNamed: z.boolean(),
  citedSource: CitedSource.nullable(),
  // Verbatim words from the answer that back the verdict.
  quote: z.string().min(1).nullable(),
})

const QuestionTally = z.object({ questionId: Slug, asked: Count, named: Count }).strict()

export const AiCheck = section({
  assistants: z.array(z.string().min(1)).min(1).max(4),
  questions: z.array(Question).min(1).max(2),
  answers: z.array(Answer).min(1).max(8),
  // Assistants that failed after a retry and were left out, so the page can say so.
  dropped: z.array(z.string().min(1)).max(4).optional(),
  tallies: z.object({ asked: Count, named: Count, perQuestion: z.array(QuestionTally).max(2) }).strict(),
})
