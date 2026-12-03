import SeoCityPicker from './SeoCityPicker'
import type { GooglePick } from '../lib/seoTypes'

// One location of the report form: the Google Business Profile link first (the most reliable match), then the city and the
// other details that help find the right profile.

export const INPUT = 'min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/30'
export const LABEL = 'mb-1.5 block text-xs font-semibold text-slate-600'
export const HELP = 'mt-1 block text-xs text-slate-500'

// `query` is what the city box shows. `city` and `region` are what the server reads: the picked place, or the typed text
// with no region when nothing was picked. `google` is set only by a pick.
export interface Loc { query: string; city: string; region: string; google: GooglePick | null; address: string; phone: string; profileUrl: string }
export const emptyLoc = (): Loc => ({ query: '', city: '', region: '', google: null, address: '', phone: '', profileUrl: '' })

// A city was typed but not picked from the list.
export const unpicked = (l: Loc): boolean => l.query.trim() !== '' && l.google === null

// The location as the estimate and run requests send it. `google` is left out when there is no pick.
export const requestLocation = (l: Loc) => ({
  city: l.city, region: l.region, address: l.address, phone: l.phone, profileUrl: l.profileUrl,
  ...(l.google ? { google: l.google } : {}),
})

interface Props { loc: Loc; index: number; count: number; onChange: (l: Loc) => void; onRemove: () => void }

export default function LocationFields({ loc, index, count, onChange, onRemove }: Props) {
  const set = (k: 'address' | 'phone' | 'profileUrl') => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...loc, [k]: e.target.value })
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
          <SeoCityPicker
            ariaLabel={`City ${index + 1}`} query={loc.query} picked={loc.google !== null} inputClass={INPUT}
            placeholder="Type a city, then pick it from the list"
            onType={text => onChange({ ...loc, query: text, city: text, region: '', google: null })}
            onPick={s => onChange({ ...loc, query: s.label, city: s.city, region: s.region, google: { name: s.googleName, code: s.googleCode } })}
          />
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
