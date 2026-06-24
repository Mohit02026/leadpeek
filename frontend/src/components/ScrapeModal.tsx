import { useState } from 'react'
import { api } from '../lib/api'

const CATEGORIES = [
  { label: 'Home Services', options: ['Plumber', 'Electrician', 'Roofer', 'HVAC'] },
  { label: 'Beauty & Personal Care', options: ['Barbershop', 'Hair Salon', 'Nail Salon', 'Esthetician'] },
  { label: 'Restaurants & Food', options: ['Restaurant', 'Food Truck', 'Catering', 'Bakery'] },
  { label: 'Auto Services', options: ['Auto Repair', 'Car Detailing', 'Tire Shop', 'Towing'] },
  { label: 'Health & Wellness', options: ['Chiropractor', 'Massage Therapy', 'Physical Therapy', 'Acupuncture'] },
  { label: 'Pet Services', options: ['Dog Groomer', 'Pet Sitting', 'Dog Training', 'Pet Boarding'] },
  { label: 'Cleaning Services', options: ['House Cleaning', 'Commercial Cleaning', 'Laundry'] },
  { label: 'Professional Services', options: ['Accountant', 'Notary', 'Insurance Agent'] },
]

interface Props {
  onClose: () => void
  onStarted: (campaignId: string) => void
}

export default function ScrapeModal({ onClose, onStarted }: Props) {
  const [location, setLocation] = useState('')
  const [category, setCategory] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!category) { setError('Select a category'); return }
    setLoading(true)
    setError('')
    try {
      const data = await api.post<{ campaignId: string }>('/search', { location, category })
      onStarted(data.campaignId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start scrape')
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">New Scrape</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none w-6 h-6 flex items-center justify-center">×</button>
        </div>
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
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 border border-slate-300 text-slate-700 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50 transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50 transition-colors">
              {loading ? 'Starting...' : 'Find Leads'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
