import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { INDUSTRY_GROUPS } from '../data/templates'
import SeoEstimateDialog from './SeoEstimateDialog'
import type { RunEstimate, RunEstimateInput, SeoReportRow } from '../lib/seoTypes'

// Form of the 13-page report. "Get estimate" makes no OpenSEO call: it asks the server for the
// call plan, shows it in a dialog, and only the dialog's confirm button starts the run.

const INPUT = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/30'
const MAX_LOCATIONS = 4

interface Loc { city: string; address: string; phone: string; profileUrl: string }
const emptyLoc = (): Loc => ({ city: '', address: '', phone: '', profileUrl: '' })

interface LeadPrefill {
  business_name: string; website_url: string | null; category: string | null; address: string | null
  city: string | null; state: string | null; phone: string | null; google_maps_url: string | null
}

const TYPES = INDUSTRY_GROUPS.flatMap(g => g.types)

function LocationFields({ loc, index, count, onChange, onRemove }: { loc: Loc; index: number; count: number; onChange: (l: Loc) => void; onRemove: () => void }) {
  const set = (k: keyof Loc) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...loc, [k]: e.target.value })
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">Location {index + 1}</span>
        {count > 1 && <button type="button" onClick={onRemove} className="text-xs font-semibold text-slate-400 hover:text-red-600">Remove</button>}
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <input aria-label={`City ${index + 1}`} value={loc.city} onChange={set('city')} placeholder="City or City, ST (Houston or Houston, TX)" className={INPUT} />
        <input aria-label={`Address ${index + 1}`} value={loc.address} onChange={set('address')} placeholder="Street address (optional)" className={INPUT} />
        <input aria-label={`Phone ${index + 1}`} value={loc.phone} onChange={set('phone')} placeholder="Phone (optional)" className={INPUT} />
        <input aria-label={`Google profile link ${index + 1}`} value={loc.profileUrl} onChange={set('profileUrl')} placeholder="Google profile link (optional)" className={INPUT} />
      </div>
    </div>
  )
}

function useLeadPrefill(set: { url: (v: string) => void; name: (v: string) => void; type: (v: string) => void; locs: (l: Loc[]) => void }): { leadId: string | undefined; forgetLead: () => void } {
  const [params, setParams] = useSearchParams()
  const leadId = params.get('lead') ?? undefined
  // The lead belongs to the report that was just started; the next estimate must not carry its id.
  const forgetLead = (): void => { if (leadId) setParams(p => { p.delete('lead'); return p }, { replace: true }) }
  useEffect(() => {
    if (!leadId) return
    api.get<LeadPrefill>(`/leads/${leadId}`).then(l => {
      set.url(l.website_url ?? '')
      set.name(l.business_name)
      if (l.category && TYPES.includes(l.category)) set.type(l.category)
      set.locs([{ city: [l.city, l.state].filter(Boolean).join(', '), address: l.address ?? '', phone: l.phone ?? '', profileUrl: l.google_maps_url ?? '' }])
    }).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId])
  return { leadId, forgetLead }
}

export default function SeoRunForm({ onStarted }: { onStarted: (row: SeoReportRow) => void }) {
  const [url, setUrl] = useState('')
  const [type, setType] = useState('')
  const [name, setName] = useState('')
  const [locs, setLocs] = useState<Loc[]>([emptyLoc()])
  const [services, setServices] = useState('')
  const [estimate, setEstimate] = useState<RunEstimate | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { leadId, forgetLead } = useLeadPrefill({ url: setUrl, name: setName, type: setType, locs: setLocs })

  // After a run starts the form is empty again: the next site must not inherit this one's city, type or name.
  function resetForm() {
    setUrl('')
    setType('')
    setName('')
    setLocs([emptyLoc()])
    setServices('')
    forgetLead()
  }

  const payload = (maxCalls?: number): RunEstimateInput => ({
    ...(leadId ? { leadId } : {}), url, businessName: name, businessType: type, locations: locs.filter(l => l.city || l.address || l.phone || l.profileUrl),
    services: services.split(/[\n,]+/).map(s => s.trim()).filter(Boolean), ...(maxCalls ? { maxCalls } : {}),
  })

  async function ask(maxCalls?: number) {
    setBusy(true)
    setError('')
    try {
      setEstimate(await api.post<RunEstimate>('/seo/estimate', payload(maxCalls)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the estimate')
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    if (!estimate) return
    setBusy(true)
    setError('')
    try {
      const row = await api.post<SeoReportRow>('/seo/start', { estimateId: estimate.estimateId, planHash: estimate.planHash })
      setEstimate(null)
      resetForm()
      onStarted(row)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the report')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
    <form onSubmit={e => { e.preventDefault(); void ask() }} className="bg-white rounded-2xl shadow-card p-5 space-y-4">
      <div className="flex flex-col md:flex-row gap-3">
        <label className="flex-1">
          <span className="block text-xs font-semibold text-slate-500 mb-1.5">Website URL</span>
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" required className={INPUT} />
        </label>
        <label className="md:w-64">
          <span className="block text-xs font-semibold text-slate-500 mb-1.5">Business type <span className="font-normal text-slate-400">(optional)</span></span>
          <select value={type} onChange={e => setType(e.target.value)} className={`${INPUT} bg-white`}>
            <option value="">Detected from the Google profile if left empty</option>
            {INDUSTRY_GROUPS.map(g => (
              <optgroup key={g.id} label={g.label}>
                {g.types.map(t => <option key={t} value={t}>{t}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className="block text-xs font-semibold text-slate-500 mb-1.5">Business name <span className="font-normal text-slate-400">(as on Google Maps)</span></span>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Glow Medspa" className={INPUT} />
      </label>
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-500">Locations <span className="font-normal text-slate-400">(up to {MAX_LOCATIONS}; an address, phone or Google link lets us match the right profile)</span></span>
        {locs.map((l, i) => (
          <LocationFields key={i} loc={l} index={i} count={locs.length} onChange={n => setLocs(locs.map((x, j) => (j === i ? n : x)))} onRemove={() => setLocs(locs.filter((_, j) => j !== i))} />
        ))}
        {locs.length < MAX_LOCATIONS && <button type="button" onClick={() => setLocs([...locs, emptyLoc()])} className="text-xs font-semibold text-[#0369A1] hover:underline">+ Add a location</button>}
      </div>
      <label className="block">
        <span className="block text-xs font-semibold text-slate-500 mb-1.5">Services to search <span className="font-normal text-slate-400">(optional, comma separated; otherwise read from Google categories and the site)</span></span>
        <input value={services} onChange={e => setServices(e.target.value)} placeholder="laser hair removal, microneedling" className={INPUT} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy}
          className="rounded-lg bg-[#0369A1] px-5 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50">
          {busy && !estimate ? 'Working…' : 'Get estimate'}
        </button>
        <span className="text-xs text-slate-400">Shows the planned calls and credits. Nothing is spent until you confirm.</span>
        {error && !estimate && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </form>
    {estimate && <SeoEstimateDialog estimate={estimate} busy={busy} error={error} onRecalculate={n => void ask(n)} onConfirm={() => void confirm()} onClose={() => { setEstimate(null); setError('') }} />}
    </>
  )
}
