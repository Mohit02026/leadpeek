import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Lead, LeadStatus } from '../types'
import { getUser } from '../lib/auth'
import LeadPitchPanel from '../components/LeadPitchPanel'

const STATUS_OPTIONS: { value: LeadStatus; label: string; color: string }[] = [
  { value: 'new',           label: 'New',           color: 'text-sky-600 bg-sky-50 border-sky-200' },
  { value: 'called',        label: 'Called',         color: 'text-violet-600 bg-violet-50 border-violet-200' },
  { value: 'tried',         label: 'Tried',          color: 'text-amber-600 bg-amber-50 border-amber-200' },
  { value: 'callback',      label: 'Callback',       color: 'text-orange-600 bg-orange-50 border-orange-200' },
  { value: 'interested',    label: 'Interested',     color: 'text-green-600 bg-green-50 border-green-200' },
  { value: 'not_interested',label: 'Not Interested', color: 'text-slate-500 bg-slate-50 border-slate-200' },
  { value: 'converted',     label: 'Converted',      color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  { value: 'do_not_call',   label: 'Do Not Call',    color: 'text-red-600 bg-red-50 border-red-200' },
]

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [lead, setLead] = useState<Lead | null>(null)
  const [loading, setLoading] = useState(true)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const user = getUser()
  const isAdmin = user?.role === 'admin'

  useEffect(() => {
    if (!id) return
    api.get<Lead>(`/leads/${id}`)
      .then(data => { setLead(data); setNotes(data.notes ?? '') })
      .finally(() => setLoading(false))
  }, [id])

  async function saveStatus(status: LeadStatus) {
    if (!lead) return
    setSaving(true)
    try {
      await api.patch(`/leads/${id}/status`, { status, notes: notes || undefined })
      setLead(prev => prev ? { ...prev, status, notes } : prev)
    } finally { setSaving(false) }
  }

  async function saveNotes() {
    if (!lead) return
    setSaving(true)
    try {
      await api.patch(`/leads/${id}/status`, { status: lead.status, notes })
    } finally { setSaving(false) }
  }

  function copyUrl(url: string) {
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Generated pages are served by this same app (routes/pages.ts +
  // GeneratedPage.tsx) straight out of Postgres, so the link is just this
  // app's own origin.
  // Gated on deploy_count, not preview_url alone — preview_url gets
  // pre-populated as a placeholder "would-be" slug for every scraped lead at
  // import time, long before any real deploy happens.
  const isDeployed = (lead?.deploy_count ?? 0) > 0
  const activeUrl = isDeployed && lead?.preview_url ? `${window.location.origin}${lead.preview_url}` : null

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-full py-32">
      <svg className="animate-spin w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    </div>
  )

  if (!lead) return (
    <div className="flex items-center justify-center min-h-full py-32">
      <p className="text-slate-500 text-sm">Lead not found.</p>
    </div>
  )

  const currentStatus = STATUS_OPTIONS.find(o => o.value === lead.status)
  const tierLabel = lead.contact_tier === 1 ? 'Email + Phone' : lead.contact_tier === 2 ? 'Email only' : lead.contact_tier === 3 ? 'Phone only' : null
  const tierColor = lead.contact_tier === 1 ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : lead.contact_tier === 2 ? 'text-sky-700 bg-sky-50 border-sky-200' : 'text-slate-600 bg-slate-50 border-slate-200'

  return (
    <div className="px-8 py-7 min-h-full">

      {/* Back */}
      <button onClick={() => navigate('/')} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-700 mb-6 transition-colors duration-150 cursor-pointer">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
        </svg>
        Back to Leads
      </button>

      <div className="grid grid-cols-3 gap-5">

        {/* Left col */}
        <div className="col-span-2 space-y-4">

          {isAdmin && id && <LeadPitchPanel leadId={id} hasWebsite={!!lead.website_url} />}

          {/* Business info card */}
          <div className="bg-white rounded-2xl shadow-card p-6">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h1 className="text-xl font-bold text-slate-900 leading-tight">{lead.business_name}</h1>
                <p className="text-sm text-slate-400 mt-0.5 capitalize">{lead.category}</p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {currentStatus && (
                    <span className={`inline-flex items-center text-xs border px-2.5 py-0.5 rounded-full font-semibold ${currentStatus.color}`}>
                      {currentStatus.label}
                    </span>
                  )}
                  {tierLabel && (
                    <span className={`text-xs border px-2.5 py-0.5 rounded-full font-medium ${tierColor}`}>
                      {tierLabel}
                    </span>
                  )}
                  {lead.deployed_at && (
                    <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full font-medium">
                      Deployed {fmtDate(lead.deployed_at)}
                    </span>
                  )}
                  {lead.email_sent && (
                    <span className="text-xs bg-sky-50 text-sky-700 border border-sky-200 px-2.5 py-0.5 rounded-full font-medium">
                      Email sent
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4">
              {!lead.email && lead.email_search_done && (
                <div>
                  <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-0.5">Email</p>
                  <p className="text-sm font-medium text-amber-600/70 italic">No email found</p>
                </div>
              )}
              {[
                { label: 'Phone', value: lead.phone, href: lead.phone ? `tel:${lead.phone}` : undefined },
                { label: 'Email', value: lead.email, href: lead.email ? `mailto:${lead.email}` : undefined },
                { label: 'City', value: lead.city },
                { label: 'State', value: lead.state },
                { label: 'Rating', value: lead.rating ? `${lead.rating} ★  (${lead.review_count} reviews)` : null },
              ].map(({ label, value, href }) => value ? (
                <div key={label}>
                  <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-0.5">{label}</p>
                  {href
                    ? <a href={href} className="text-sm font-medium text-[#0369A1] hover:underline">{value}</a>
                    : <p className="text-sm font-medium text-slate-700">{value}</p>
                  }
                </div>
              ) : null)}
            </div>

            {lead.sources && lead.sources.length > 0 && (
              <div className="mt-5 pt-5 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Sources</p>
                <div className="flex flex-wrap gap-1.5">
                  {lead.sources.map(s => (
                    <span key={s} className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium capitalize">
                      {s.replace('_', ' ')}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {lead.google_maps_url && (
              <a href={lead.google_maps_url} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 mt-4 text-xs text-[#0369A1] hover:underline">
                View on Google Maps →
              </a>
            )}
          </div>

          {/* Notes card */}
          <div className="bg-white rounded-2xl shadow-card p-6">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">Notes</h2>
            <textarea
              value={notes} onChange={e => setNotes(e.target.value)} rows={4}
              placeholder="Add notes about this lead…"
              className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-3 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] resize-none text-slate-700 placeholder-slate-300 transition-all duration-150"
            />
            <button onClick={saveNotes} disabled={saving}
              className="mt-2 text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-3.5 py-2 rounded-lg transition-colors duration-150 disabled:opacity-50 cursor-pointer">
              {saving ? 'Saving…' : 'Save notes'}
            </button>
          </div>
        </div>

        {/* Right col */}
        <div className="space-y-4">

          {/* Website card */}
          <div className="bg-white rounded-2xl shadow-card p-5">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Website</h2>
            {activeUrl ? (
              <div className="space-y-3">
                <div className="bg-slate-50 rounded-xl px-3 py-2.5">
                  <p className="text-[11px] text-slate-400 break-all leading-relaxed">{activeUrl}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => copyUrl(activeUrl)}
                    className="flex-1 text-xs font-medium border border-slate-200 bg-slate-50 rounded-lg py-2 hover:bg-slate-100 transition-colors duration-150 cursor-pointer text-slate-600">
                    {copied ? '✓ Copied' : 'Copy link'}
                  </button>
                  <a href={activeUrl} target="_blank" rel="noopener noreferrer"
                    className="flex-1 text-xs font-semibold bg-emerald-600 text-white rounded-lg py-2 text-center hover:bg-emerald-700 transition-colors duration-150">
                    Open →
                  </a>
                </div>
                {isAdmin && (
                  <button onClick={() => navigate(`/leads/${id}/template`)}
                    className="w-full text-xs font-semibold text-[#0369A1] border border-[#0369A1]/30 bg-sky-50 rounded-lg py-2 hover:bg-sky-100 hover:border-[#0369A1]/50 transition-colors duration-150 cursor-pointer">
                    Choose Template
                  </button>
                )}
              </div>
            ) : (
              isAdmin ? (
                <button onClick={() => navigate(`/leads/${id}/template`)}
                  className="w-full bg-[#0369A1] hover:bg-[#0284C7] text-white rounded-xl py-3 text-sm font-semibold transition-colors duration-150 cursor-pointer flex items-center justify-center gap-2">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
                  </svg>
                  Select Template
                </button>
              ) : (
                <p className="text-xs text-slate-400 text-center py-2">No website deployed yet.</p>
              )
            )}
          </div>

          {/* Status card */}
          <div className="bg-white rounded-2xl shadow-card p-5">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Status</h2>
            <div className="flex flex-col gap-2">
              {STATUS_OPTIONS.map(o => (
                <button key={o.value} onClick={() => saveStatus(o.value)} disabled={saving}
                  className={`text-xs font-semibold px-3 py-2.5 rounded-lg border transition-all duration-150 disabled:opacity-50 cursor-pointer flex items-center gap-1.5 ${
                    lead.status === o.value
                      ? o.color
                      : 'text-slate-500 bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                  }`}>
                  {lead.status === o.value && (
                    <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0" />
                  )}
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
