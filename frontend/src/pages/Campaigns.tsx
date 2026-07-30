import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { Campaign } from '../types'

const STATUS_STYLE: Record<Campaign['status'], string> = {
  pending: 'bg-slate-100 text-slate-600',
  running: 'bg-sky-100 text-sky-700',
  done: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-600',
}

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    api.get<Campaign[]>('/campaigns')
      .then(setCampaigns)
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="px-8 py-7 min-h-full">

      {/* Header */}
      <div className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Campaigns</h1>
        <p className="text-sm text-slate-400 mt-0.5">All Google Maps scrape jobs</p>
      </div>

      <div className="bg-white rounded-2xl shadow-card overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <svg className="animate-spin w-5 h-5 text-slate-400 mb-3" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-sm text-slate-400">Loading campaigns…</p>
          </div>
        ) : campaigns.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-slate-600">No campaigns yet</p>
            <p className="text-sm text-slate-400 mt-1">Start a scrape from the Leads page</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  {['Location', 'Category', 'Status', 'Found', 'No Website', 'Date', ''].map(h => (
                    <th key={h} className="px-6 py-3.5 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {campaigns.map(c => (
                  <tr key={c.id} className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors duration-150">
                    <td className="px-6 py-4 font-semibold text-slate-800 capitalize">{c.location}</td>
                    <td className="px-6 py-4 text-slate-500 capitalize">{c.category}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${STATUS_STYLE[c.status]}`}>
                        {c.status === 'running' && (
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                        )}
                        {c.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-500 font-medium">{c.total_found ?? '—'}</td>
                    <td className="px-6 py-4">
                      {c.no_website_count != null
                        ? <span className="font-semibold text-emerald-600">{c.no_website_count}</span>
                        : <span className="text-slate-400">—</span>
                      }
                    </td>
                    <td className="px-6 py-4 text-slate-400 whitespace-nowrap text-xs">{fmt(c.created_at)}</td>
                    <td className="px-6 py-4">
                      <button onClick={() => navigate(`/?campaign_id=${c.id}`)}
                        className="text-xs text-[#0369A1] hover:text-[#0284C7] font-semibold transition-colors duration-150 cursor-pointer">
                        View Leads →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
