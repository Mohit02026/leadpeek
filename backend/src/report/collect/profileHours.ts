// The hours arrive as a nested object whose exact shape the reply does not fix. A clock time anywhere in it means the
// business has posted hours; a closed day carries no time, so a week that is all closed reads as no hours.
const CLOCK_TIME = /\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*(?:am|pm)\b/i

export const hasOpeningHours = (workTime: unknown): boolean => workTime !== undefined && workTime !== null && CLOCK_TIME.test(JSON.stringify(workTime))
