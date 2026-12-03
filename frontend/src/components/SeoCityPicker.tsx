import CityCombobox from './CityCombobox'
import type { GoogleSuggestion } from '../lib/seoTypes'

// The city box of a location. A typed city that was never picked from Google's list is flagged: the server can only
// guess what it means, and the run is blocked until a place is picked.

export const PICK_MESSAGE = "Pick a place from the list so the search uses Google's exact name."

interface Props {
  query: string
  picked: boolean
  onType: (text: string) => void
  onPick: (s: GoogleSuggestion) => void
  ariaLabel: string
  placeholder: string
  inputClass: string
}

export default function SeoCityPicker({ query, picked, onType, onPick, ariaLabel, placeholder, inputClass }: Props) {
  const flagged = !picked && query.trim() !== ''
  return (
    <div>
      <CityCombobox value={query} onType={onType} onPick={onPick} ariaLabel={ariaLabel} placeholder={placeholder} inputClass={inputClass} />
      {flagged && <span className="mt-1 block text-xs font-medium text-amber-700">{PICK_MESSAGE}</span>}
    </div>
  )
}
