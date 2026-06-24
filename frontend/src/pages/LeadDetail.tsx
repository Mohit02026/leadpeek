import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import StatusBadge from '../components/StatusBadge'
import TemplatePicker from '../components/TemplatePicker'
import { api } from '../lib/api'
import { Lead, LeadStatus } from '../types'

const STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' }, { value: 'called', label: 'Called' },
  { value: 'tried', label: 'Tried' }, { value: 'callback', label: 'Callback' },
  { value: 'interested', label: 'Interested' }, { value: 'not_interested', label: 'Not Interested' },
  { value: 'converted', label: 'Converted' }, { value: 'do_not_call', label: 'Do Not Call' },
]

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [lead, setLead] = useState<Lead | null>(null)
  const [loading, setLoading] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [deployedUrl, setDeployedUrl] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)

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
    } finally {
      setSaving(false)
    }
  }

  async function saveNotes() {
    if (!lead) return
    setSaving(true)
    try {
      await api.patch(`/leads/${id}/status`, { status: lead.status, notes })
    } finally {
      setSaving(false)
    }
  }

  function handleDeployed(url: string) {
    setDeployedUrl(url)
    setShowPicker(false)
    setLead(prev => prev ? { ...prev, preview_url: url.replace('https://leadpeek.vercel.app', ''), published: true } : prev)
  }

  function copyUrl(url: string) {
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const activeUrl = deployedUrl ?? (lead?.preview_url ? `https://leadpeek.vercel.app${lead.preview_url}` : null)

  if (loading) return <div className="min-h-screen bg-slate-50"><Navbar /><div className="p-8 text-slate-400 text-sm">Loading...</div></div>
  if (!lead) return <div className="min-h-screen bg-slate-50"><Navbar /><div className="p-8 text-slate-500">Lead not found.</div></div>

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-4xl mx-auto px-6 py-8">
        <button onClick={() => navigate('/')} className="text-sm text-slate-400 hover:text-slate-600 mb-6 flex items-center gap-1">
          ← Back to dashboard
        </button>

        <div className="grid grid-cols-3 gap-6">
          {/* Left: Business info */}
          <div className="col-span-2 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">{lead.business_name}</h1>
                  <p className="text-slate-400 text-sm mt-0.5 capitalize">{lead.category}</p>
                </div>
                <StatusBadge status={lead.status} />
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  { label: 'Phone', value: lead.phone },
                  { label: 'City', value: lead.city },
                  { label: 'State', value: lead.state },
                  { label: 'Rating', value: lead.rating ? `${lead.rating} ★ (${lead.review_count} reviews)` : null },
                ].map(({ label, value }) => value ? (
                  <div key={label}>
                    <p className="text-xs text-slate-400 mb-0.5">{label}</p>
                    <p className="text-slate-700 font-medium">{value}</p>
                  </div>
                ) : null)}
              </div>
              {lead.google_maps_url && (
                <a href={lead.google_maps_url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 mt-4 text-xs text-blue-600 hover:underline">
                  View on Google Maps →
                </a>
              )}
            </div>

            {/* Notes */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-sm font-semibold text-slate-700 mb-3">Notes</h2>
              <textarea
                value={notes} onChange={e => setNotes(e.target.value)} rows={4}
                placeholder="Add notes about this lead..."
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-slate-700 placeholder-slate-400"
              />
              <button onClick={saveNotes} disabled={saving}
                className="mt-2 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">
                {saving ? 'Saving...' : 'Save notes'}
              </button>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="space-y-4">
            {/* Preview page */}
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="text-sm font-semibold text-slate-700 mb-3">Preview Page</h2>
              {activeUrl ? (
                <div className="space-y-2">
                  <div className="bg-slate-50 rounded-lg p-3 text-xs text-slate-500 break-all">{activeUrl}</div>
                  <div className="flex gap-2">
                    <button onClick={() => copyUrl(activeUrl)}
                      className="flex-1 text-xs border border-slate-300 rounded-lg py-2 hover:bg-slate-50 transition-colors">
                      {copied ? '✓ Copied' : 'Copy link'}
                    </button>
                    <a href={activeUrl} target="_blank" rel="noopener noreferrer"
                      className="flex-1 text-xs bg-blue-600 text-white rounded-lg py-2 text-center hover:bg-blue-500 transition-colors">
                      Open →
                    </a>
                  </div>
                  <button onClick={() => setShowPicker(true)}
                    className="w-full text-xs text-slate-400 hover:text-slate-600 py-1">
                    Change template
                  </button>
                </div>
              ) : (
                <div>
                  {lead.template_slug ? (
                    <button onClick={() => setShowPicker(true)}
                      className="w-full bg-blue-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-blue-500 transition-colors">
                      Deploy Website
                    </button>
                  ) : (
                    <p className="text-xs text-slate-400">No template available for this category.</p>
                  )}
                </div>
              )}
            </div>

            {/* Status */}
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="text-sm font-semibold text-slate-700 mb-3">Status</h2>
              <div className="space-y-1.5">
                {STATUS_OPTIONS.map(o => (
                  <button key={o.value} onClick={() => saveStatus(o.value)} disabled={saving}
                    className={`w-full text-left text-sm px-3 py-2 rounded-lg transition-colors disabled:opacity-50 ${
                      lead.status === o.value
                        ? 'bg-blue-50 text-blue-700 font-medium'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {showPicker && (
        <TemplatePicker
          leadId={lead.id}
          businessName={lead.business_name}
          onClose={() => setShowPicker(false)}
          onDeployed={handleDeployed}
        />
      )}
    </div>
  )
}
