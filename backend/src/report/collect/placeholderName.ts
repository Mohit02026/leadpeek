// A provider sometimes sends a stringified null or a JS artifact where a business name belongs ("null" from a
// missing field). Those must read as no name at all, or the report prints them as a competitor's name.
const PLACEHOLDERS = new Set(['null', 'undefined', 'nan', '[object object]'])

export function isMissingName(value: string | null | undefined): boolean {
  const trimmed = (value ?? '').trim()
  return trimmed === '' || PLACEHOLDERS.has(trimmed.toLowerCase())
}
