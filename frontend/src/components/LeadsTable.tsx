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

const STATUS_STYLES: Record<LeadStatus, string> = {
  new:             'bg-sky-50 text-sky-700 border-sky-200',
  called:          'bg-violet-50 text-violet-700 border-violet-200',
  tried:           'bg-amber-50 text-amber-700 border-amber-200',
  callback:        'bg-orange-50 text-orange-700 border-orange-200',
  interested:      'bg-green-50 text-green-700 border-green-200',
  not_interested:  'bg-slate-50 text-slate-500 border-slate-200',
  converted:       'bg-emerald-50 text-emerald-700 border-emerald-200',
  do_not_call:     'bg-red-50 text-red-600 border-red-200',
}

const SOURCE_LABELS: Record<string, string> = {
  google_maps: 'Maps',
  geoapify: 'Geo',
  osm: 'OSM',
}

const SOURCE_STYLES: Record<string, string> = {
  google_maps: 'bg-blue-50 text-blue-500',
  geoapify:    'bg-violet-50 text-violet-500',
  osm:         'bg-emerald-50 text-emerald-600',
}

function ContactCell({ lead }: { lead: Lead }) {
  return (
    <div className="space-y-0.5 min-w-[140px]">
      {lead.email ? (
        <a href={`mailto:${lead.email}`} onClick={e => e.stopPropagation()}
          className="text-xs text-[#0369A1] hover:underline block truncate max-w-[180px] font-medium">
          {lead.email}
        </a>
      ) : lead.email_search_done ? (
        <span className="text-xs text-amber-600/70 italic">No email found</span>
      ) : (
        <span className="text-xs text-slate-300">—</span>
      )}
      {lead.phone ? (
        <a href={`tel:${lead.phone}`} onClick={e => e.stopPropagation()}
          className="text-xs text-slate-400 hover:text-slate-600 block transition-colors duration-150">
          {lead.phone}
        </a>
      ) : null}
    </div>
  )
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
      <div className="flex flex-col items-center justify-center py-24">
        <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center mb-4">
          <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-slate-600">No leads yet</p>
        <p className="text-sm text-slate-400 mt-1">Run a scrape to find businesses without websites</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[760px]">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/60">
            {['Business', 'Contact', 'Location', 'Category', 'Rating', 'Site', 'Status'].map(h => (
              <th key={h} className="px-5 py-3.5 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {leads.map(lead => (
            <tr key={lead.id}
              className="border-b border-slate-50 hover:bg-slate-50/70 transition-colors duration-150 group cursor-pointer">

              {/* Business */}
              <td className="px-5 py-4 max-w-[240px]">
                <div className="flex items-center gap-2">
                  <Link to={`/leads/${lead.id}`}
                    className="font-semibold text-slate-800 truncate block group-hover:text-[#0369A1] transition-colors duration-150 leading-snug">
                    {lead.business_name}
                  </Link>
                  {lead.google_maps_url && (
                    <a href={lead.google_maps_url} target="_blank" rel="noopener noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="flex-shrink-0 text-slate-300 hover:text-[#0369A1] transition-colors duration-150">
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                      </svg>
                    </a>
                  )}
                </div>
                {lead.sources && lead.sources.length > 0 && (
                  <div className="flex gap-1 mt-1.5">
                    {lead.sources.map(s => (
                      <span key={s} className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${SOURCE_STYLES[s] ?? 'bg-slate-100 text-slate-500'}`}>
                        {SOURCE_LABELS[s] ?? s}
                      </span>
                    ))}
                  </div>
                )}
              </td>

              {/* Contact */}
              <td className="px-5 py-4">
                <ContactCell lead={lead} />
              </td>

              {/* Location */}
              <td className="px-5 py-4 text-slate-500 text-sm whitespace-nowrap">
                {lead.city ? (
                  <span>{lead.city}{lead.state ? `, ${lead.state}` : ''}</span>
                ) : '—'}
              </td>

              {/* Category */}
              <td className="px-5 py-4">
                <span className="text-xs bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full capitalize font-medium whitespace-nowrap">
                  {lead.category}
                </span>
              </td>

              {/* Rating */}
              <td className="px-5 py-4 text-slate-500 text-sm whitespace-nowrap">
                {lead.rating ? (
                  <span className="flex items-center gap-1">
                    <svg className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                    <span className="font-medium text-slate-700">{lead.rating}</span>
                    {lead.review_count ? <span className="text-slate-400 text-[11px]">({lead.review_count})</span> : null}
                  </span>
                ) : <span className="text-slate-300">—</span>}
              </td>

              {/* Site — deploy_count is the reliable deployed signal; preview_url
                  alone is pre-populated as a placeholder slug for every scraped
                  lead well before any real deploy happens. */}
              <td className="px-5 py-4">
                {lead.deploy_count && lead.deploy_count > 0 && lead.preview_url ? (
                  <a href={`${window.location.origin}${lead.preview_url}`} target="_blank" rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition-colors duration-150">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
                    Live
                  </a>
                ) : (
                  <span className="text-xs text-slate-300">—</span>
                )}
              </td>

              {/* Status */}
              <td className="px-5 py-4">
                <select
                  value={lead.status}
                  disabled={updatingId === lead.id}
                  onChange={e => handleStatusChange(lead.id, e.target.value as LeadStatus)}
                  onClick={e => e.stopPropagation()}
                  className={`text-xs border rounded-full px-3 py-1.5 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0369A1]/30 disabled:opacity-40 cursor-pointer appearance-none transition-colors duration-150 ${STATUS_STYLES[lead.status]}`}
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
