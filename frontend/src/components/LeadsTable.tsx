import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Lead, LeadStatus } from '../types'
import { api } from '../lib/api'

const STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'called', label: 'Called' },
  { value: 'tried', label: 'Tried' },
  { value: 'callback', label: 'Callback' },
  { value: 'interested', label: 'Interested' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'converted', label: 'Converted' },
  { value: 'do_not_call', label: 'Do Not Call' },
]

const STATUS_COLOR: Record<LeadStatus, string> = {
  new: 'text-blue-700', called: 'text-purple-700', tried: 'text-yellow-700',
  callback: 'text-orange-700', interested: 'text-green-700', not_interested: 'text-slate-500',
  converted: 'text-emerald-700', do_not_call: 'text-red-600',
}

interface Props {
  leads: Lead[]
  onUpdate: (id: string, status: LeadStatus) => void
}

export default function LeadsTable({ leads, onUpdate }: Props) {
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  async function handleStatusChange(id: string, status: LeadStatus) {
    setUpdatingId(id)
    try {
      await api.patch(`/leads/${id}/status`, { status })
      onUpdate(id, status)
    } finally {
      setUpdatingId(null)
    }
  }

  if (!leads.length) {
    return (
      <div className="text-center py-20">
        <div className="text-4xl mb-3">🔍</div>
        <p className="text-slate-600 font-medium">No leads yet</p>
        <p className="text-slate-400 text-sm mt-1">Run a scrape to find businesses without websites</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto -mx-6 px-6">
      <table className="w-full text-sm min-w-[700px]">
        <thead>
          <tr className="border-b border-slate-100">
            {['Business', 'Phone', 'City', 'Category', 'Rating', 'Preview', 'Status'].map(h => (
              <th key={h} className="pb-3 pr-6 text-left text-xs font-medium text-slate-400 uppercase tracking-wide">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {leads.map(lead => (
            <tr key={lead.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
              <td className="py-3 pr-6 font-medium text-slate-900 max-w-[180px]">
                <Link to={`/leads/${lead.id}`} className="truncate block hover:text-blue-600 transition-colors">
                  {lead.business_name}
                </Link>
              </td>
              <td className="py-3 pr-6 text-slate-600 whitespace-nowrap">{lead.phone ?? '—'}</td>
              <td className="py-3 pr-6 text-slate-600">{lead.city ?? '—'}</td>
              <td className="py-3 pr-6 text-slate-500 capitalize">{lead.category}</td>
              <td className="py-3 pr-6 text-slate-500">{lead.rating ? `${lead.rating}★` : '—'}</td>
              <td className="py-3 pr-6">
                {lead.preview_url ? (
                  <a href={`https://leadpeek.vercel.app${lead.preview_url}`} target="_blank" rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-500 text-xs font-medium underline-offset-2 hover:underline">
                    View →
                  </a>
                ) : <span className="text-slate-300 text-xs">No template</span>}
              </td>
              <td className="py-3">
                <select
                  value={lead.status}
                  disabled={updatingId === lead.id}
                  onChange={e => handleStatusChange(lead.id, e.target.value as LeadStatus)}
                  className={`text-xs border border-slate-200 rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-40 cursor-pointer ${STATUS_COLOR[lead.status]}`}
                >
                  {STATUS_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
