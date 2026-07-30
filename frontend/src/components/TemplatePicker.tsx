import { useState, useEffect } from 'react'
import { api } from '../lib/api'
import PagePreview from './PagePreview'
import type { PageData } from './LandingPage'

type Variant = 'A' | 'B' | 'C'

interface Props {
  leadId: string
  businessName: string
  leadEmail?: string | null
  onClose: () => void
  onDeployed: (previewUrl: string) => void
}

const VARIANT_LABELS: Record<Variant, { label: string; tag: string }> = {
  A: { label: 'Dynamic', tag: 'Gradient hero' },
  B: { label: 'Professional', tag: 'Clean & polished' },
  C: { label: 'Minimal', tag: 'Fastest load' },
}

export default function TemplatePicker({ leadId, businessName, leadEmail, onClose, onDeployed }: Props) {
  const [variant, setVariant] = useState<Variant>('B')
  const [emailTo, setEmailTo] = useState(leadEmail ?? '')
  const [loading, setLoading] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<PageData | null>(null)

  // Fetch content whenever variant changes
  useEffect(() => {
    setLoading(true)
    setError('')
    api.get<PageData>(`/deploy/${leadId}/preview?variant=${variant}`)
      .then(d => setData({ ...d, template_variant: variant }))
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load preview'))
      .finally(() => setLoading(false))
  }, [leadId, variant])

  function update(patch: Partial<PageData>) {
    setData(prev => prev ? { ...prev, ...patch } : prev)
  }
  function updateHero(patch: Partial<PageData['hero']>) {
    setData(prev => prev ? { ...prev, hero: { ...prev.hero, ...patch } } : prev)
  }
  function updateServices(raw: string) {
    setData(prev => prev ? { ...prev, services: raw.split('\n') } : prev)
  }

  async function handleDeploy() {
    if (!data) return
    setDeploying(true)
    setError('')
    try {
      const body: Record<string, unknown> = {
        templateVariant: variant,
        contentOverrides: {
          tagline: data.tagline,
          hero: data.hero,
          services: data.services.map(s => s.trim()).filter(Boolean),
        },
      }
      if (emailTo.trim()) body.emailTo = emailTo.trim()
      const res = await api.post<{ previewUrl: string; slug: string }>(`/deploy/${leadId}`, body)
      // Use local URL so the page loads from this app
      const localUrl = `${window.location.origin}/generated/${res.slug}`
      onDeployed(localUrl)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Deploy failed')
      setDeploying(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full shadow-2xl flex flex-col" style={{ maxWidth: 980, maxHeight: '92vh' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 flex-shrink-0">
          <div className="flex items-center gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Deploy Landing Page</h2>
              <p className="text-xs text-slate-400">{businessName}</p>
            </div>
            <div className="flex gap-1.5 ml-2">
              {(['A', 'B', 'C'] as Variant[]).map(v => (
                <button key={v} onClick={() => setVariant(v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    variant === v ? 'bg-[#0369A1] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}>
                  {v} · {VARIANT_LABELS[v].label}
                </button>
              ))}
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none w-7 h-7 flex items-center justify-center">×</button>
        </div>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">

          {/* Left: edit fields */}
          <div className="w-72 flex-shrink-0 border-r border-slate-100 overflow-y-auto p-4 space-y-4">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Edit Content</p>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tagline</label>
              <input value={data?.tagline ?? ''} onChange={e => update({ tagline: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Headline</label>
              <textarea value={data?.hero.headline ?? ''} rows={2}
                onChange={e => updateHero({ headline: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Subheadline</label>
              <textarea value={data?.hero.subheadline ?? ''} rows={3}
                onChange={e => updateHero({ subheadline: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">CTA Button</label>
              <input value={data?.hero.cta ?? ''} onChange={e => updateHero({ cta: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Services <span className="text-slate-400 font-normal">(one per line)</span></label>
              <textarea value={data?.services.join('\n') ?? ''} rows={7}
                onChange={e => updateServices(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none font-mono" />
            </div>

            <div className="border-t border-slate-100 pt-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email to owner <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input type="email" value={emailTo} onChange={e => setEmailTo(e.target.value)}
                placeholder="owner@business.com"
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>

          {/* Right: preview */}
          <div className="flex-1 overflow-hidden bg-slate-100 relative">
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-100 z-10">
                <div className="flex items-center gap-2 text-slate-400 text-sm">
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Loading preview…
                </div>
              </div>
            )}
            <div className="h-full overflow-y-auto">
              <div className="flex items-start justify-center p-4">
                {/* Phone mockup frame */}
                <div className="relative">
                  <div className="bg-slate-800 rounded-[32px] p-2 shadow-2xl" style={{ width: 380 }}>
                    <div className="bg-slate-700 rounded-t-xl h-5 flex items-center justify-center gap-1 mb-0.5">
                      <div className="w-14 h-1.5 bg-slate-600 rounded-full" />
                    </div>
                    <div className="overflow-hidden rounded-b-xl bg-white" style={{ maxHeight: 620, overflowY: 'auto' }}>
                      {data && !loading ? (
                        <PagePreview data={data} />
                      ) : (
                        <div className="h-96 flex items-center justify-center text-slate-300 text-xs">
                          {error || 'Loading…'}
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-center text-[10px] text-slate-400 mt-2">Mobile preview</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-100 flex-shrink-0 bg-slate-50 rounded-b-2xl">
          <div className="text-xs text-slate-400">
            Variant <strong className="text-slate-600">{variant} — {VARIANT_LABELS[variant].label}</strong>
            {emailTo.trim() && <span className="ml-2">· Email will be sent to <strong>{emailTo}</strong></span>}
          </div>
          {error && <p className="text-red-500 text-xs mr-auto ml-4">{error}</p>}
          <div className="flex gap-2.5">
            <button onClick={onClose}
              className="border border-slate-300 text-slate-700 rounded-lg px-4 py-2 text-sm font-medium hover:bg-white transition-colors">
              Cancel
            </button>
            <button onClick={handleDeploy} disabled={deploying || loading || !data}
              className="bg-[#0369A1] text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-[#0284C7] disabled:opacity-50 transition-colors flex items-center gap-2">
              {deploying ? (
                <>
                  <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Deploying…
                </>
              ) : emailTo.trim() ? 'Deploy & Send Email' : 'Deploy Website'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
