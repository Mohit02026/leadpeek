import { useState, useEffect, useRef } from 'react'
import { api } from '../lib/api'
import { Campaign } from '../types'

const CATEGORIES = [
  { label: 'Home Services', options: ['Plumber', 'Electrician', 'HVAC', 'Roofer', 'Painter', 'Landscaper', 'Pest Control'] },
  { label: 'Health & Medical', options: ['Dentist', 'Chiropractor', 'Physical Therapist', 'Optometrist', 'Massage Therapist'] },
  { label: 'Professional Services', options: ['Accountant', 'Lawyer', 'Insurance Agent', 'Financial Advisor', 'Real Estate Agent'] },
  { label: 'Auto Services', options: ['Auto Repair', 'Auto Body Shop', 'Car Detailing', 'Tire Shop'] },
  { label: 'Beauty & Wellness', options: ['Nail Salon', 'Spa', 'Esthetician', 'Hair Salon'] },
  { label: 'Pet Services', options: ['Dog Groomer', 'Veterinarian', 'Pet Boarding', 'Dog Training'] },
  { label: 'Creative & Events', options: ['Photographer', 'Videographer', 'Caterer', 'Event Planner'] },
  { label: 'Fitness & Education', options: ['Personal Trainer', 'Yoga Studio', 'Dance Studio', 'Music Teacher', 'Tutor'] },
  { label: 'Construction & Design', options: ['General Contractor', 'Remodeler', 'Interior Designer', 'House Cleaning'] },
]

const DEPTH_OPTIONS = [
  { value: 50, label: 'Quick', sub: '~50 results' },
  { value: 100, label: 'Standard', sub: '~100 results' },
  { value: 200, label: 'Deep', sub: '~200 results' },
]

type Stage = 'form' | 'running' | 'done' | 'failed'

interface Props {
  onClose: () => void
  onStarted: (campaignId: string) => void
}

export default function ScrapeModal({ onClose, onStarted }: Props) {
  const [location, setLocation] = useState('')
  const [category, setCategory] = useState('')
  const [limit, setLimit] = useState(100)
  const [stage, setStage] = useState<Stage>('form')
  const [error, setError] = useState('')
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!category) { setError('Select a category'); return }
    setStage('running')
    setError('')

    try {
      const data = await api.post<{ campaignId: string }>('/search', { location, category, limit })
      const id = data.campaignId

      pollRef.current = setInterval(async () => {
        try {
          const c = await api.get<Campaign>(`/campaigns/${id}`)
          setCampaign(c)
          if (c.status === 'done') {
            clearInterval(pollRef.current!)
            setStage('done')
          } else if (c.status === 'failed') {
            clearInterval(pollRef.current!)
            setStage('failed')
          }
        } catch {
          clearInterval(pollRef.current!)
          setStage('failed')
          setError('Lost connection to server')
        }
      }, 2500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start scrape')
      setStage('form')
    }
  }

  function handleViewLeads() {
    if (campaign) onStarted(campaign.id)
  }

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">New Scrape</h2>
          {stage !== 'running' && (
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors duration-150 cursor-pointer w-7 h-7 flex items-center justify-center rounded-md hover:bg-slate-100">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {stage === 'form' && (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Location</label>
              <input
                value={location} onChange={e => setLocation(e.target.value)}
                placeholder="e.g. Austin, TX" required
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Category</label>
              <select
                value={category} onChange={e => setCategory(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Select category...</option>
                {CATEGORIES.map(g => (
                  <optgroup key={g.label} label={g.label}>
                    {g.options.map(o => <option key={o} value={o}>{o}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Search Depth</label>
              <div className="grid grid-cols-3 gap-2">
                {DEPTH_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLimit(opt.value)}
                    className={`py-2 px-3 rounded-lg border text-sm font-medium transition-colors duration-150 text-center cursor-pointer ${
                      limit === opt.value
                        ? 'border-[#0369A1] bg-blue-50 text-[#0369A1]'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block">{opt.label}</span>
                    <span className="block text-xs font-normal mt-0.5 opacity-70">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </div>
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={onClose}
                className="flex-1 border border-slate-300 text-slate-700 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50 transition-colors duration-150 cursor-pointer">
                Cancel
              </button>
              <button type="submit"
                className="flex-1 bg-[#0369A1] text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-[#0284C7] transition-colors duration-150 cursor-pointer">
                Find Leads
              </button>
            </div>
          </form>
        )}

        {stage === 'running' && (
          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-blue-50 mb-4">
              <svg className="animate-spin h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
            <p className="font-semibold text-slate-900 mb-1">Searching all sources…</p>
            <p className="text-sm text-slate-400">
              Finding <span className="font-medium text-slate-600">{category}</span> businesses in{' '}
              <span className="font-medium text-slate-600">{location}</span>
            </p>
            {campaign && (
              <p className="mt-3 text-xs text-slate-400">
                {campaign.total_found
                  ? `${campaign.total_found} found so far…`
                  : 'Scanning…'}
              </p>
            )}
            <p className="mt-4 text-xs text-slate-300">This usually takes 1–3 minutes</p>
          </div>
        )}

        {stage === 'done' && campaign && (
          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-50 mb-4">
              <svg className="h-7 w-7 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="font-semibold text-slate-900 mb-1">Scrape complete</p>
            <p className="text-sm text-slate-500 mb-4">
              Found{' '}
              <span className="font-bold text-slate-900">{campaign.total_found ?? 0}</span> businesses —{' '}
              <span className="font-bold text-emerald-700">{campaign.no_website_count ?? 0}</span> without a website
            </p>
            <button
              onClick={handleViewLeads}
              className="w-full bg-[#0369A1] text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-[#0284C7] transition-colors duration-150 cursor-pointer"
            >
              View New Leads →
            </button>
          </div>
        )}

        {stage === 'failed' && (
          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-red-50 mb-4">
              <svg className="h-7 w-7 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="font-semibold text-slate-900 mb-1">Scrape failed</p>
            <p className="text-sm text-slate-400 mb-4">{error || 'Something went wrong. Check your Apify key.'}</p>
            <div className="flex gap-3">
              <button onClick={onClose}
                className="flex-1 border border-slate-300 text-slate-700 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50">
                Close
              </button>
              <button onClick={() => { setStage('form'); setError('') }}
                className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-blue-500">
                Try Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
