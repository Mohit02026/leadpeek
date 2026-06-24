import { useState, useEffect, useCallback } from 'react'
import Navbar from '../components/Navbar'
import LeadsTable from '../components/LeadsTable'
import ScrapeModal from '../components/ScrapeModal'
import { api } from '../lib/api'
import { Lead, LeadStatus, LeadsStats } from '../types'

const STATUS_FILTERS = [
  { value: '', label: 'All Status' }, { value: 'new', label: 'New' },
  { value: 'called', label: 'Called' }, { value: 'callback', label: 'Callback' },
  { value: 'interested', label: 'Interested' }, { value: 'converted', label: 'Converted' },
  { value: 'not_interested', label: 'Not Interested' }, { value: 'do_not_call', label: 'Do Not Call' },
]

export default function Dashboard() {
  const [leads, setLeads] = useState<Lead[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<LeadsStats>({ total: 0, new: 0, called: 0, converted: 0 })
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [showScrape, setShowScrape] = useState(false)

  const fetchLeads = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' })
      if (statusFilter) params.set('status', statusFilter)
      const data = await api.get<{ leads: Lead[]; total: number; stats: LeadsStats }>(`/leads?${params}`)
      setLeads(data.leads)
      setTotal(data.total)
      setStats(data.stats)
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter])

  useEffect(() => { fetchLeads() }, [fetchLeads])

  function handleStatusUpdate(id: string, status: LeadStatus) {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status } : l))
  }

  function handleScrapeStarted(_id: string) {
    setShowScrape(false)
    setTimeout(fetchLeads, 1500)
  }

  const statCards = [
    { label: 'Total Leads', value: stats.total, color: 'text-slate-900' },
    { label: 'New', value: stats.new, color: 'text-blue-600' },
    { label: 'Called', value: stats.called, color: 'text-purple-600' },
    { label: 'Converted', value: stats.converted, color: 'text-emerald-600' },
  ]

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-7xl mx-auto px-6 py-8">

        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Leads</h1>
            <p className="text-slate-400 text-sm mt-0.5">{stats.total} businesses without a website</p>
          </div>
          <button onClick={() => setShowScrape(true)}
            className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors shadow-sm">
            + New Scrape
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          {statCards.map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-slate-200 px-5 py-4">
              <p className="text-xs text-slate-400 mb-1 font-medium uppercase tracking-wide">{s.label}</p>
              <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 mb-4 px-4 py-3 flex gap-3 items-center">
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
            className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
            {STATUS_FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {statusFilter && (
            <button onClick={() => { setStatusFilter(''); setPage(1) }}
              className="text-xs text-slate-400 hover:text-slate-600">Clear filter</button>
          )}
          <span className="ml-auto text-xs text-slate-400">{total} result{total !== 1 ? 's' : ''}</span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 px-6 py-5">
          {loading
            ? <div className="text-center py-20 text-slate-400 text-sm">Loading leads...</div>
            : <LeadsTable leads={leads} onUpdate={handleStatusUpdate} />
          }
        </div>

        {total > 50 && (
          <div className="flex justify-between items-center mt-4 text-sm text-slate-500">
            <span>Page {page} of {Math.ceil(total / 50)}</span>
            <div className="flex gap-2">
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50 transition-colors">← Prev</button>
              <button disabled={page * 50 >= total} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50 transition-colors">Next →</button>
            </div>
          </div>
        )}
      </main>

      {showScrape && <ScrapeModal onClose={() => setShowScrape(false)} onStarted={handleScrapeStarted} />}
    </div>
  )
}
