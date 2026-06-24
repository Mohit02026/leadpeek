import { LeadStatus } from '../types'

const config: Record<LeadStatus, { label: string; className: string }> = {
  new:           { label: 'New',          className: 'bg-blue-100 text-blue-700' },
  called:        { label: 'Called',       className: 'bg-purple-100 text-purple-700' },
  tried:         { label: 'Tried',        className: 'bg-yellow-100 text-yellow-700' },
  callback:      { label: 'Callback',     className: 'bg-orange-100 text-orange-700' },
  interested:    { label: 'Interested',   className: 'bg-green-100 text-green-700' },
  not_interested:{ label: 'Not Interested', className: 'bg-slate-100 text-slate-500' },
  converted:     { label: 'Converted',    className: 'bg-emerald-100 text-emerald-700 font-semibold' },
  do_not_call:   { label: 'Do Not Call',  className: 'bg-red-100 text-red-600' },
}

export default function StatusBadge({ status }: { status: LeadStatus }) {
  const { label, className } = config[status] ?? config.new
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${className}`}>
      {label}
    </span>
  )
}
