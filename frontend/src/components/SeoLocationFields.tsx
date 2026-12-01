import CityCombobox from './CityCombobox'

// One location of the report form: the Google Business Profile link first (the most reliable match), then the city and the
// other details that help find the right profile.

export const INPUT = 'min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/30'
export const LABEL = 'mb-1.5 block text-xs font-semibold text-slate-600'
export const HELP = 'mt-1 block text-xs text-slate-500'

export interface Loc { city: string; address: string; phone: string; profileUrl: string }
export const emptyLoc = (): Loc => ({ city: '', address: '', phone: '', profileUrl: '' })

interface Props { loc: Loc; index: number; count: number; onChange: (l: Loc) => void; onRemove: () => void }

export default function LocationFields({ loc, index, count, onChange, onRemove }: Props) {
  const set = (k: keyof Loc) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...loc, [k]: e.target.value })
  return (
    <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">Location {index + 1}</span>
        {count > 1 && <button type="button" onClick={onRemove} className="min-h-[44px] px-2 text-xs font-semibold text-slate-500 hover:text-red-600">Remove</button>}
      </div>
      <label className="block rounded-lg border border-sky-200 bg-white p-3">
        <span className="mb-1.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
          Google Business Profile link
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-[#0369A1]">Recommended</span>
        </span>
        <input aria-label={`Google profile link ${index + 1}`} value={loc.profileUrl} onChange={set('profileUrl')} placeholder="Paste the link from Google Maps" className={INPUT} />
        <span className={HELP}>The most reliable way to match the right business.</span>
      </label>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <span className={LABEL}>City</span>
          <CityCombobox ariaLabel={`City ${index + 1}`} value={loc.city} onChange={city => onChange({ ...loc, city })} placeholder="City or City, ST (Houston or Houston, TX)" inputClass={INPUT} />
          <span className={HELP}>Recommended for businesses without a storefront (for example Knoxville, TN)</span>
        </div>
        <label className="block">
          <span className={LABEL}>Street address</span>
          <input aria-label={`Address ${index + 1}`} value={loc.address} onChange={set('address')} placeholder="Street address" className={INPUT} />
        </label>
        <label className="block">
          <span className={LABEL}>Phone</span>
          <input aria-label={`Phone ${index + 1}`} value={loc.phone} onChange={set('phone')} placeholder="Phone" className={INPUT} />
        </label>
      </div>
    </div>
  )
}
