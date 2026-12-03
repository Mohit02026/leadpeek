import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { INDUSTRY_GROUPS } from '../data/templates'
import LocationFields, { HELP, INPUT, LABEL, emptyLoc, requestLocation, unpicked } from './SeoLocationFields'
import type { Loc } from './SeoLocationFields'
import { PICK_MESSAGE } from './SeoCityPicker'
import SeoEstimateDialog from './SeoEstimateDialog'
import SeoCachePurge from './SeoCachePurge'
import SeoServiceCheck, { blockingProblem } from './SeoServiceCheck'
import type { HealthResult, RunEstimate, RunEstimateInput, SeoReportRow } from '../lib/seoTypes'

// Form of the 13-page report. "Get estimate" makes no OpenSEO call: it asks the server for the
// call plan, shows it in a dialog, and only the dialog's confirm button starts the run.

const MAX_LOCATIONS = 4

interface LeadPrefill {
  business_name: string; website_url: string | null; category: string | null; address: string | null
  city: string | null; state: string | null; phone: string | null; google_maps_url: string | null
}

const TYPES = INDUSTRY_GROUPS.flatMap(g => g.types)
// The dropdown's last option: the type is typed in a box beside it. Never sent; the typed text is.
const OTHER = '__other__'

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
      // A lead's city is text, not a Google pick: the city box flags it until someone picks from the list.
      const city = [l.city, l.state].filter(Boolean).join(', ')
      set.locs([{ ...emptyLoc(), query: city, city, address: l.address ?? '', phone: l.phone ?? '', profileUrl: l.google_maps_url ?? '' }])
    }).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId])
  return { leadId, forgetLead }
}

export default function SeoRunForm({ onStarted }: { onStarted: (row: SeoReportRow) => void }) {
  const [url, setUrl] = useState('')
  const [type, setType] = useState('')
  const [other, setOther] = useState(false)
  const [fresh, setFresh] = useState(false)
  const [name, setName] = useState('')
  const [locs, setLocs] = useState<Loc[]>([emptyLoc()])
  const [services, setServices] = useState('')
  const [estimate, setEstimate] = useState<RunEstimate | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [health, setHealth] = useState<HealthResult | null>(null)
  // Set when the server stopped the estimate because a pasted Google link names no profile.
  const [badLink, setBadLink] = useState<{ message: string; locations: number[] } | null>(null)
  const { leadId, forgetLead } = useLeadPrefill({ url: setUrl, name: setName, type: setType, locs: setLocs })

  // After a run starts the form is empty again: the next site must not inherit this one's city, type or name.
  function pickType(value: string) {
    setOther(value === OTHER)
    setType(value === OTHER ? '' : value)
  }

  function resetForm() {
    setUrl('')
    setType('')
    setOther(false)
    setFresh(false)
    setName('')
    setLocs([emptyLoc()])
    setServices('')
    forgetLead()
  }

  // Nothing but the website was entered: the estimate warns that the profile may be hard to find.
  // "Try without the link": the bad links are cleared and the estimate is asked again, with the website-only warning where it applies.
  function tryWithoutLink() {
    if (!badLink) return
    const cleared = locs.map((l, i) => (badLink.locations.includes(i) ? { ...l, profileUrl: '' } : l))
    setLocs(cleared)
    void ask(undefined, cleared)
  }

  const websiteOnly = !leadId && !name.trim() && !locs.some(l => l.city.trim() || l.address.trim() || l.phone.trim() || l.profileUrl.trim())

  const payload = (maxCalls?: number, from: Loc[] = locs): RunEstimateInput => ({
    ...(leadId ? { leadId } : {}), url, businessName: name, businessType: type, locations: from.filter(l => l.city || l.address || l.phone || l.profileUrl).map(requestLocation),
    services: services.split(/[\n,]+/).map(s => s.trim()).filter(Boolean), ...(maxCalls ? { maxCalls } : {}), ...(fresh ? { fresh: true } : {}),
  })

  async function ask(maxCalls?: number, from: Loc[] = locs) {
    // A typed city with no Google pick would make the server guess the place. The run waits until one is picked.
    if (from.some(unpicked)) { setError(PICK_MESSAGE); return }
    setBusy(true)
    setError('')
    setBadLink(null)
    try {
      setEstimate(await api.post<RunEstimate>('/seo/estimate', payload(maxCalls, from)))
    } catch (err) {
      if (err instanceof ApiError && err.code === 'bad-profile-link') setBadLink({ message: err.message, locations: err.locations ?? [] })
      else setError(err instanceof Error ? err.message : 'Could not build the estimate')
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
      <p role="note" className="rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        For the best report, paste the business's Google Business Profile link. A website alone only works when Google lists that site, and it can miss businesses without a storefront. Add the city for any business that has no shop address.
      </p>
      <div className="flex flex-col md:flex-row gap-3">
        <label className="flex-1">
          <span className={LABEL}>Website URL</span>
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" required className={INPUT} />
        </label>
        <div className="md:w-64 space-y-2">
          <label className="block">
            <span className={LABEL}>Business type</span>
            <select value={other ? OTHER : type} onChange={e => pickType(e.target.value)} className={`${INPUT} bg-white`}>
              <option value="">Not chosen</option>
              {INDUSTRY_GROUPS.map(g => (
                <optgroup key={g.id} label={g.label}>
                  {g.types.map(t => <option key={t} value={t}>{t}</option>)}
                </optgroup>
              ))}
              <option value={OTHER}>Other (type it)</option>
            </select>
          </label>
          {other && (
            <label className="block">
              <span className="sr-only">Type the business type</span>
              <input value={type} onChange={e => setType(e.target.value)} placeholder="Med spa" maxLength={80} aria-label="Type the business type" className={INPUT} />
            </label>
          )}
          <span className={HELP}>If left blank, we use the category from the Google profile, which may not be accurate. Check that the business type is right before you start.</span>
        </div>
      </div>
      <label className="block">
        <span className={LABEL}>Business name</span>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Glow Medspa" className={INPUT} />
        <span className={HELP}>As shown on Google</span>
      </label>
      <div className="space-y-2">
        <span className="block text-sm font-semibold text-slate-700">Locations</span>
        <p className="text-xs text-slate-500">Paste the Google profile link if you have it. Otherwise add the city, and the street address or phone if you know them.</p>
        {locs.map((l, i) => (
          <LocationFields key={i} loc={l} index={i} count={locs.length} onChange={n => setLocs(locs.map((x, j) => (j === i ? n : x)))} onRemove={() => setLocs(locs.filter((_, j) => j !== i))} />
        ))}
        {locs.length < MAX_LOCATIONS && <button type="button" onClick={() => setLocs([...locs, emptyLoc()])} className="min-h-[44px] px-1 text-sm font-semibold text-[#0369A1] hover:underline">+ Add a location</button>}
      </div>
      <label className="block">
        <span className={LABEL}>Services to search</span>
        <input value={services} onChange={e => setServices(e.target.value)} placeholder="laser hair removal, microneedling" className={INPUT} />
        <span className={HELP}>The 2 to 4 main services. If left blank, we read them from the site and profile.</span>
      </label>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={fresh} onChange={e => setFresh(e.target.checked)} className="mt-1" />
        <span>Fetch fresh data<span className={`${HELP} !mt-0`}> Ignore answers stored from earlier runs and buy every search again. Use it when a stored answer looks wrong. It costs more calls.</span></span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy}
          className="rounded-lg bg-[#0369A1] px-5 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50">
          {busy && !estimate ? 'Working…' : 'Get estimate'}
        </button>
        <span className="text-xs text-slate-500">Shows the planned calls and credits. Nothing is spent until you confirm.</span>
        {error && !estimate && <p className="text-sm text-red-600">{error}</p>}
      </div>
      {badLink && (
        <div role="alert" className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-semibold">Bad Google link. The report was not started.</p>
          <p>{badLink.message}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={tryWithoutLink} disabled={busy} className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50">Try without the link</button>
            <span className="text-xs">Without the link we look the business up from its website, name and city. This may not find the profile every time, so the report can come back with fewer results.</span>
          </div>
        </div>
      )}
      <SeoServiceCheck health={health} onResult={setHealth} />
    </form>
    <SeoCachePurge />
    {estimate && <SeoEstimateDialog estimate={estimate} websiteOnly={websiteOnly} blocked={blockingProblem(health)} busy={busy} error={error} onRecalculate={n => void ask(n)} onConfirm={() => void confirm()} onClose={() => { setEstimate(null); setError('') }} />}
    </>
  )
}
