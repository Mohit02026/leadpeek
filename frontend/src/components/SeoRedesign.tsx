import { useState } from 'react'
import { api } from '../lib/api'
import type { SeoReportDetail } from '../lib/seoTypes'
import LeadPitchPanel from './LeadPitchPanel'

// The redesign for this report's business, written from the business's own site and photos, and built to fix the on-page problems
// this report found. It runs on the business's lead (made once from the report), so every run is a version with timed share links.
export default function SeoRedesign({ report }: { report: SeoReportDetail }) {
  const [leadId, setLeadId] = useState<string | null>(report.lead_id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function setUp() {
    setBusy(true); setError('')
    try { setLeadId((await api.post<{ leadId: string }>(`/seo/${report.id}/lead`, {})).leadId) } catch (e) { setError(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800 mb-1">New design page</h3>
      <p className="text-xs text-slate-500 mb-3">
        Writes a new page from this business's own site, its photos and its Google details, and fixes the on-page problems this report found. Each run is a new version. Nothing is public until you create a link with an expiry.
      </p>
      {leadId
        ? <LeadPitchPanel leadId={leadId} hasWebsite />
        : <button onClick={setUp} disabled={busy} className="rounded-lg border border-[#0369A1]/30 bg-sky-50 px-4 py-2 text-sm font-semibold text-[#0369A1] hover:bg-sky-100 disabled:opacity-50">{busy ? 'Setting up…' : 'Set up new design'}</button>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
