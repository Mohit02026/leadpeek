import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import LeadsTable from '../components/LeadsTable'
import ScrapeModal from '../components/ScrapeModal'
import { api } from '../lib/api'
import { getUser } from '../lib/auth'
import { Lead, LeadStatus, LeadsStats, Campaign } from '../types'

const STATUS_FILTERS = [
  { value: '', label: 'All Status' }, { value: 'new', label: 'New' },
  { value: 'called', label: 'Called' }, { value: 'callback', label: 'Callback' },
  { value: 'interested', label: 'Interested' }, { value: 'converted', label: 'Converted' },
  { value: 'not_interested', label: 'Not Interested' }, { value: 'do_not_call', label: 'Do Not Call' },
]

const statCards = (stats: LeadsStats) => [
  {
    label: 'Total Leads', value: stats.total, valueColor: 'text-slate-900',
    iconBg: 'bg-slate-100', iconColor: 'text-slate-500',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />,
  },
  {
    label: 'New', value: stats.new, valueColor: 'text-[#0369A1]',
    iconBg: 'bg-sky-50', iconColor: 'text-[#0369A1]',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />,
  },
  {
    label: 'Called', value: stats.called, valueColor: 'text-violet-600',
    iconBg: 'bg-violet-50', iconColor: 'text-violet-500',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />,
  },
  {
    label: 'Converted', value: stats.converted, valueColor: 'text-emerald-600',
    iconBg: 'bg-emerald-50', iconColor: 'text-emerald-500',
    icon: <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
  },
]

export default function Dashboard() {
  const [searchParams] = useSearchParams()
  const user = getUser()
  const isAdmin = user?.role === 'admin'

  const [leads, setLeads] = useState<Lead[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<LeadsStats>({ total: 0, new: 0, called: 0, converted: 0 })
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [campaignFilter, setCampaignFilter] = useState(searchParams.get('campaign_id') ?? '')
  const [nameSearch, setNameSearch] = useState('')
  const [debouncedName, setDebouncedName] = useState('')
  const [page, setPage] = useState(1)
  const [showScrape, setShowScrape] = useState(false)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [enrichPending, setEnrichPending] = useState(0)
  const [enriching, setEnriching] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedName(nameSearch); setPage(1) }, 400)
    return () => clearTimeout(t)
  }, [nameSearch])

  useEffect(() => {
    api.get<Campaign[]>('/campaigns').then(setCampaigns).catch(() => {})
  }, [])

  useEffect(() => {
    if (!isAdmin) return
    api.get<{ pending: number }>('/enrich/status').then(d => setEnrichPending(d.pending)).catch(() => {})
  }, [isAdmin])

  async function handleEnrich() {
    setEnriching(true)
    try {
      await api.post('/enrich', {})
    } finally {
      setEnriching(false)
      setTimeout(() => {
        api.get<{ pending: number }>('/enrich/status').then(d => setEnrichPending(d.pending)).catch(() => {})
      }, 3000)
    }
  }

  const fetchLeads = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' })
      if (statusFilter) params.set('status', statusFilter)
      if (campaignFilter) params.set('campaign_id', campaignFilter)
      if (debouncedName) params.set('name', debouncedName)
      const data = await api.get<{ leads: Lead[]; total: number; stats: LeadsStats }>(`/leads?${params}`)
      setLeads(data.leads)
      setTotal(data.total)
      setStats(data.stats)
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, campaignFilter, debouncedName])

  useEffect(() => { fetchLeads() }, [fetchLeads])

  function handleStatusUpdate(id: string, status: LeadStatus) {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status } : l))
  }

  function handleScrapeStarted(_id: string) {
    setShowScrape(false)
    fetchLeads()
  }

  function clearFilters() {
    setStatusFilter(''); setCampaignFilter(''); setNameSearch(''); setPage(1)
  }

  const hasFilters = statusFilter || campaignFilter || debouncedName
  const cards = statCards(stats)

  return (
    <div className="px-8 py-7 min-h-full">

      {/* Page header */}
      <div className="flex items-start justify-between mb-7">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Leads</h1>
          <p className="text-sm text-slate-400 mt-0.5">{stats.total.toLocaleString()} businesses without a website</p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            {enrichPending > 0 && (
              <button onClick={handleEnrich} disabled={enriching}
                className="flex items-center gap-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-4 py-2.5 shadow-card transition-all duration-150 disabled:opacity-50 cursor-pointer">
                {enriching
                  ? <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                  : <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23-.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21a48.309 48.309 0 01-8.135-.687c-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
                }
                Enrich
                <span className="bg-amber-100 text-amber-700 text-[11px] font-bold px-1.5 py-0.5 rounded-md">{enrichPending}</span>
              </button>
            )}
            <button onClick={() => setShowScrape(true)}
              className="flex items-center gap-2 bg-[#0369A1] hover:bg-[#0284C7] text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-card-md transition-all duration-150 cursor-pointer">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              New Scrape
            </button>
          </div>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {cards.map(s => (
          <div key={s.label} className="bg-white rounded-2xl shadow-card p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.iconBg}`}>
                <svg className={`w-[18px] h-[18px] ${s.iconColor}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  {s.icon}
                </svg>
              </div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{s.label}</p>
            </div>
            <p className={`text-[32px] font-bold tracking-tight leading-none ${s.valueColor}`}>{s.value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div className="bg-white rounded-2xl shadow-card mb-4 px-4 py-3 flex flex-wrap gap-2.5 items-center">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input value={nameSearch} onChange={e => setNameSearch(e.target.value)}
            placeholder="Search businesses…"
            className="pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] w-48 transition-all duration-150" />
        </div>

        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
          className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] cursor-pointer">
          {STATUS_FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>

        {campaigns.length > 0 && (
          <select value={campaignFilter} onChange={e => { setCampaignFilter(e.target.value); setPage(1) }}
            className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 focus:border-[#0369A1] cursor-pointer max-w-[200px]">
            <option value="">All Campaigns</option>
            {campaigns.map(c => <option key={c.id} value={c.id}>{c.location} — {c.category}</option>)}
          </select>
        )}

        {hasFilters && (
          <button onClick={clearFilters} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700 transition-colors duration-150 cursor-pointer">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            Clear
          </button>
        )}

        <span className="ml-auto text-xs text-slate-400 font-medium">{total.toLocaleString()} result{total !== 1 ? 's' : ''}</span>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-card overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center mb-3">
              <svg className="animate-spin w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
            <p className="text-sm text-slate-400">Loading leads…</p>
          </div>
        ) : (
          <LeadsTable leads={leads} onUpdate={handleStatusUpdate} />
        )}
      </div>

      {/* Pagination */}
      {total > 50 && (
        <div className="flex justify-between items-center mt-4">
          <span className="text-sm text-slate-400">Page {page} of {Math.ceil(total / 50)}</span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
              className="px-3 py-1.5 text-sm border border-slate-200 bg-white rounded-lg disabled:opacity-40 hover:bg-slate-50 transition-colors duration-150 shadow-card cursor-pointer">
              ← Prev
            </button>
            <button disabled={page * 50 >= total} onClick={() => setPage(p => p + 1)}
              className="px-3 py-1.5 text-sm border border-slate-200 bg-white rounded-lg disabled:opacity-40 hover:bg-slate-50 transition-colors duration-150 shadow-card cursor-pointer">
              Next →
            </button>
          </div>
        </div>
      )}

      {showScrape && <ScrapeModal onClose={() => setShowScrape(false)} onStarted={handleScrapeStarted} />}
    </div>
  )
}
