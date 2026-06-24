import { useState } from 'react'
import { api } from '../lib/api'

type Variant = 'A' | 'B' | 'C'

const VARIANTS: { id: Variant; label: string; description: string; tag: string; tagColor: string }[] = [
  {
    id: 'A',
    label: 'Dynamic',
    description: 'Fully animated with smooth scroll effects, gradient hero, and micro-interactions. Best for restaurants, beauty, and lifestyle.',
    tag: 'Most Impressive',
    tagColor: 'bg-blue-100 text-blue-700',
  },
  {
    id: 'B',
    label: 'Professional',
    description: 'Clean layout with subtle transitions. Feels trustworthy and polished. Best for home services, auto, and health.',
    tag: 'Most Popular',
    tagColor: 'bg-emerald-100 text-emerald-700',
  },
  {
    id: 'C',
    label: 'Minimal',
    description: 'No animations, razor-sharp layout. Loads instantly on any device. Best for professional services and older clientele.',
    tag: 'Fastest Load',
    tagColor: 'bg-slate-100 text-slate-600',
  },
]

interface Props {
  leadId: string
  businessName: string
  onClose: () => void
  onDeployed: (previewUrl: string) => void
}

export default function TemplatePicker({ leadId, businessName, onClose, onDeployed }: Props) {
  const [selected, setSelected] = useState<Variant>('B')
  const [emailTo, setEmailTo] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleDeploy() {
    setLoading(true)
    setError('')
    try {
      const body: { templateVariant: Variant; emailTo?: string } = { templateVariant: selected }
      if (emailTo) body.emailTo = emailTo
      const data = await api.post<{ previewUrl: string }>(`/deploy/${leadId}`, body)
      onDeployed(data.previewUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Deploy failed')
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Choose a Template</h2>
            <p className="text-xs text-slate-400 mt-0.5">{businessName}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none w-6 h-6 flex items-center justify-center">×</button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {VARIANTS.map(v => (
              <button
                key={v.id}
                onClick={() => setSelected(v.id)}
                className={`text-left p-4 rounded-xl border-2 transition-all ${
                  selected === v.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${
                    selected === v.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>{v.id}</div>
                  {selected === v.id && (
                    <span className="text-blue-600">
                      <svg width="16" height="16" fill="currentColor" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                    </span>
                  )}
                </div>
                <p className="font-semibold text-sm text-slate-900 mb-1">{v.label}</p>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${v.tagColor}`}>{v.tag}</span>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">{v.description}</p>
              </button>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Email preview link to business <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="email" value={emailTo} onChange={e => setEmailTo(e.target.value)}
              placeholder="owner@business.com"
              className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-slate-400 mt-1">Leave blank to just copy the link manually</p>
          </div>

          {error && <p className="text-red-500 text-sm">{error}</p>}

          <div className="flex gap-3">
            <button onClick={onClose}
              className="flex-1 border border-slate-300 text-slate-700 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50 transition-colors">
              Cancel
            </button>
            <button onClick={handleDeploy} disabled={loading}
              className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50 transition-colors">
              {loading ? 'Deploying...' : `Deploy Template ${selected}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
