// The hours arrive as a nested object. The provider sends either clock text ("9:00 AM") or numeric parts
// ({ open: { hour: 9, minute: 0 } }, seen live on a real profile). A closed day carries neither, so a week that is all closed reads as no hours.
const CLOCK_TIME = /\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*(?:am|pm)\b/i

function hasNumericTime(v: unknown): boolean {
  if (Array.isArray(v)) return v.some(hasNumericTime)
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  if (typeof o.hour === 'number' && Number.isFinite(o.hour)) return true
  return Object.values(o).some(hasNumericTime)
}

export const hasOpeningHours = (workTime: unknown): boolean =>
  workTime !== undefined && workTime !== null && (CLOCK_TIME.test(JSON.stringify(workTime)) || hasNumericTime(workTime))
