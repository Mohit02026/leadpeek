import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { PageData } from '../components/LandingPage'
import { getTemplates, INDUSTRY_GROUPS, GENERAL_TEMPLATES, type Template, type GeneralTemplate } from '../data/templates'
import type { Lead } from '../types'

const DEVICES = [
  { id: 'mobile',  label: 'Mobile',  width: 390,  height: 844 },
  { id: 'tablet',  label: 'Tablet',  width: 768,  height: 1024 },
  { id: 'desktop', label: 'Desktop', width: 1280, height: 800 },
] as const

type DeviceId = typeof DEVICES[number]['id']

interface DeployedVersion {
  slug: string
  version: number
  templateId: string | null
  createdAt: string
  previewUrl: string
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const INPUT = 'w-full bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 text-[13px] text-slate-300 placeholder-white/[0.18] focus:outline-none focus:border-sky-600/50 focus:bg-sky-950/20 transition-all duration-150'
const TEXTAREA = `${INPUT} resize-none leading-relaxed`

function DesignCard({ gt, ai, active, onPick }: { gt: GeneralTemplate; ai: boolean; active: boolean; onPick: (gt: GeneralTemplate) => void }) {
  const accent = ai
    ? { on: 'border-violet-400/60 bg-violet-950/20', badge: 'bg-violet-500/20 text-violet-300' }
    : { on: 'border-rose-500/60 bg-rose-950/20', badge: 'bg-rose-500/20 text-rose-300' }
  return (
    <button onClick={() => onPick(gt)}
      className={`w-full text-left rounded-xl p-3.5 border transition-all duration-150 cursor-pointer ${
        active ? accent.on : 'border-white/[0.06] hover:border-white/15 bg-white/[0.02] hover:bg-white/[0.04]'
      }`}>
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex gap-1.5">
          {gt.swatches.map((c, i) => (
            <div key={i} className="w-4 h-4 rounded-full ring-1 ring-black/20 flex-shrink-0" style={{ backgroundColor: c }} />
          ))}
        </div>
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${accent.badge}`}>{ai ? 'AI generated' : 'Custom'}</span>
      </div>
      <p className="text-[13px] font-semibold text-white/80 leading-none mb-1">{gt.name}</p>
      <p className="text-[11px] text-white/30 leading-snug">{gt.description}</p>
      {ai && gt.tags.length > 0 && <p className="text-[10px] text-violet-300/60 mt-1.5">Made for: {gt.tags.join(', ')}</p>}
    </button>
  )
}

function useContainerSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!ref.current) return
    const el = ref.current
    const obs = new ResizeObserver(entries => {
      const entry = entries[0]
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return [ref, size] as const
}

export default function TemplateEditor() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [selectedType, setSelectedType] = useState('')
  const [templates, setTemplates] = useState<Template[]>([])
  const [selected, setSelected] = useState<Template | null>(null)
  const [data, setData] = useState<PageData | null>(null)
  const [emailTo, setEmailTo] = useState('')
  const [loading, setLoading] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [deployedUrl, setDeployedUrl] = useState('')
  const [live, setLive] = useState(false)
  const [error, setError] = useState('')
  const [device, setDevice] = useState<DeviceId>('desktop')
  const [fullscreen, setFullscreen] = useState(false)
  const [deployCount, setDeployCount] = useState(0)
  const [versions, setVersions] = useState<DeployedVersion[]>([])
  const [savedDesigns, setSavedDesigns] = useState<GeneralTemplate[]>([])
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  const loadVersions = useCallback(() => {
    if (!id) return
    api.get<{ versions: DeployedVersion[] }>(`/deploy/${id}/versions`)
      .then(res => setVersions(res.versions))
      .catch(() => {})
  }, [id])

  useEffect(() => { loadVersions() }, [loadVersions])

  // If this lead was already deployed in an earlier session, show that
  // immediately instead of the editor looking like it's never been live —
  // the previous version has presumably been stable for a while, so no need
  // to re-poll /status for it the way a fresh deploy does.
  // Gated on deploy_count, not lead.published/preview_url — those two get
  // pre-populated for every scraped lead at import time as a placeholder
  // "would-be" slug, long before any real deploy happens.
  useEffect(() => {
    if (!id) return
    api.get<Lead>(`/leads/${id}`).then(lead => {
      const count = lead.deploy_count ?? 0
      if (count > 0 && lead.preview_url) {
        setDeployedUrl(`${window.location.origin}${lead.preview_url}`)
        setLive(true)
      }
      setDeployCount(count)
    }).catch(() => {})
  }, [id])

  function handleTypeChange(type: string) {
    setSelectedType(type)
    if (!type) { setTemplates([]); setSelected(null); return }
    const tpls = getTemplates(type)
    setTemplates(tpls)
    setSelected(tpls[1])
  }

  // Opened from the SEO Reports page with ?type=Plumber: pre-fill the business
  // type so the design picker is ready for that business. Other entry points
  // pass nothing and keep starting empty, as before.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('type')?.toLowerCase()
    const match = INDUSTRY_GROUPS.flatMap(g => g.types).find(t => t.toLowerCase() === wanted)
    if (match) handleTypeChange(match)
    // Runs once on mount; handleTypeChange only sets local state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // AI-written designs saved from SEO reports. Listed beside the general
  // templates; ?template=html-<id> (from the SEO Reports page) preselects one.
  useEffect(() => {
    api.get<GeneralTemplate[]>('/html-templates').then(list => {
      setSavedDesigns(list)
      const wanted = new URLSearchParams(window.location.search).get('template')
      const match = list.find(t => t.id === wanted)
      if (match) handleSelectGeneral(match)
    }).catch(() => {})
    // Runs once on mount; handleSelectGeneral only sets local state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // General templates apply regardless of the lead's own business type — only
  // auto-fill "Business Type" (needed for copy generation) if nothing's
  // already chosen, so it never clobbers an intentional existing pick.
  function handleSelectGeneral(gt: GeneralTemplate) {
    const fallbackType = gt.tags[0]
    if (!selectedType && fallbackType) {
      setSelectedType(fallbackType)
      setTemplates(getTemplates(fallbackType))
    }
    setSelected({
      id: gt.id,
      name: gt.name,
      description: gt.description,
      variant: 'B',
      swatches: gt.swatches,
      badge: 'Custom',
    })
  }

  useEffect(() => {
    if (!id || !selected) return
    setLoading(true)
    api.get<PageData>(`/deploy/${id}/preview?variant=${selected.variant}&category=${encodeURIComponent(selectedType)}`)
      .then(d => {
        const withVariant = { ...d, template_variant: selected.variant, template_id: selected.id }
        setData(withVariant)
        sessionStorage.setItem('template_preview', JSON.stringify(withVariant))
        broadcast(withVariant)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load preview'))
      .finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, selected?.id])

  function broadcast(d: PageData) {
    iframeRef.current?.contentWindow?.postMessage({ type: 'PREVIEW_UPDATE', data: d }, '*')
  }

  // Escape exits full screen if active, otherwise exits the editor (same as Back).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (fullscreen) setFullscreen(false)
      else navigate(`/leads/${id}`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, id, fullscreen])

  const [previewRef, previewSize] = useContainerSize<HTMLDivElement>()

  const update = useCallback((patch: Partial<PageData>) => {
    setData(prev => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      sessionStorage.setItem('template_preview', JSON.stringify(next))
      broadcast(next)
      return next
    })
  }, [])

  const updateHero = useCallback((patch: Partial<PageData['hero']>) => {
    setData(prev => {
      if (!prev) return prev
      const next = { ...prev, hero: { ...prev.hero, ...patch } }
      sessionStorage.setItem('template_preview', JSON.stringify(next))
      broadcast(next)
      return next
    })
  }, [])

  async function handleDeploy() {
    if (!data || !id || !selected) return
    setDeploying(true)
    setError('')
    setLive(false)
    try {
      const body: Record<string, unknown> = {
        templateVariant: selected.variant,
        templateId: selected.id,
        category: selectedType,
        contentOverrides: {
          tagline: data.tagline,
          hero: data.hero,
          services: data.services.filter(Boolean),
        },
      }
      if (emailTo.trim()) body.emailTo = emailTo.trim()
      const res = await api.post<{ slug: string; previewUrl: string }>(`/deploy/${id}`, body)
      setDeployedUrl(res.previewUrl)
      setDeployCount(c => c + 1)
      setLive(true)
      loadVersions()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Deploy failed')
    } finally {
      setDeploying(false)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-[#0D1117] overflow-hidden">

      {/* Top bar — nav + device tabs + deploy, all in one row */}
      <div className="flex-shrink-0 h-14 bg-[#0D1117] border-b border-white/[0.06] px-5 flex items-center gap-4">
        <button onClick={() => navigate(`/leads/${id}`)}
          className="flex items-center gap-1.5 text-sm text-white/40 hover:text-white/80 transition-colors duration-150 cursor-pointer flex-shrink-0">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
          </svg>
          Back
        </button>

        <div className="w-px h-4 bg-white/10 flex-shrink-0" />

        <div className="flex-shrink-0">
          <p className="text-sm font-semibold text-white/80 leading-none">Template Editor</p>
          {selectedType && <p className="text-[11px] text-white/30 mt-0.5">{selectedType}</p>}
        </div>

        {/* Device tabs — centered in remaining space */}
        <div className="flex-1 flex items-center justify-center gap-1 min-w-0">
          {DEVICES.map(d => (
            <button key={d.id} onClick={() => setDevice(d.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer ${
                device === d.id
                  ? 'bg-white/10 text-white'
                  : 'text-white/30 hover:text-white/60 hover:bg-white/[0.04]'
              }`}>
              <DeviceIcon id={d.id} active={device === d.id} />
              {d.label}
              <span className={`text-[10px] ${device === d.id ? 'text-white/40' : 'text-white/20'}`}>{d.width}px</span>
            </button>
          ))}
          <button onClick={() => setFullscreen(v => !v)}
            title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen preview'}
            className="ml-1 flex items-center justify-center w-8 h-8 rounded-lg text-white/30 hover:text-white/70 hover:bg-white/[0.06] transition-all duration-150 cursor-pointer flex-shrink-0">
            <FullscreenIcon active={fullscreen} />
          </button>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {deployedUrl && live && (
            <a href={deployedUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 transition-colors duration-150">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
              Live — View page
            </a>
          )}
          {error && <span className="text-red-400 text-xs">{error}</span>}
          <button onClick={handleDeploy} disabled={deploying || loading || !data || !selected}
            className="bg-[#0369A1] hover:bg-[#0284C7] disabled:opacity-40 text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors duration-150 flex items-center gap-2 cursor-pointer">
            {deploying && (
              <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            )}
            {deployCount > 0 ? 'Deploy New Version' : 'Deploy'}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">

        {/* Left sidebar — hidden in full screen preview mode */}
        {!fullscreen && (
        <div className="w-72 flex-shrink-0 bg-[#0D1117] border-r border-white/[0.05] overflow-y-auto flex flex-col">

          {/* Already-deployed notice — deploying again adds a new numbered
              version rather than replacing this one, so make that explicit. */}
          {deployCount > 0 && (
            <div className="px-4 pt-4">
              <div className="rounded-lg border border-emerald-600/25 bg-emerald-950/20 px-3 py-2.5">
                <p className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Already live — {deployCount} version{deployCount > 1 ? 's' : ''} deployed
                </p>
                <p className="text-[10px] text-white/35 mt-1 leading-relaxed">
                  Deploying again keeps this one live and publishes a new version at its own link — it won't be overwritten.
                </p>
              </div>
            </div>
          )}

          {/* Deployed versions — every past deploy stays live at its own link
              forever now (see page_versions), so list them all here rather
              than only ever showing the current one. */}
          {versions.length > 0 && (
            <div className="px-4 pt-4">
              <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-2">Deployed Versions</p>
              <div className="space-y-1.5">
                {versions.map(v => (
                  <a key={v.slug} href={v.previewUrl} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg border border-white/[0.06] hover:border-sky-600/40 bg-white/[0.02] hover:bg-sky-950/20 transition-all duration-150">
                    <span className="text-white/70 font-semibold">v{v.version}</span>
                    <span className="text-white/30">{fmtDate(v.createdAt)}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Business type picker */}
          <div className="p-4 border-b border-white/[0.05]">
            <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-3">Business Type</p>
            <div className="relative">
              <select
                value={selectedType}
                onChange={e => handleTypeChange(e.target.value)}
                className="w-full appearance-none bg-white/[0.04] border border-white/[0.08] rounded-lg pl-3 pr-9 py-2.5 text-[13px] focus:outline-none focus:border-sky-600/50 focus:bg-sky-950/20 transition-all duration-150 cursor-pointer text-slate-300"
                style={{ colorScheme: 'dark' }}
              >
                <option value="" disabled style={{ background: '#161B22', color: '#64748b' }}>
                  Select a business type…
                </option>
                {INDUSTRY_GROUPS.map(group => (
                  <optgroup key={group.id} label={group.label} style={{ background: '#161B22', color: '#94a3b8' }}>
                    {group.types.map(type => (
                      <option key={type} value={type} style={{ background: '#161B22', color: '#cbd5e1' }}>
                        {type}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                <svg className="w-4 h-4 text-white/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>

          {/* Template picker */}
          {templates.length > 0 && (
            <div className="p-4 border-b border-white/[0.05]">
              <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-3">Style</p>
              <div className="space-y-2">
                {templates.map(t => (
                  <button key={t.id} onClick={() => setSelected(t)}
                    className={`w-full text-left rounded-xl p-3.5 border transition-all duration-150 cursor-pointer ${
                      selected?.id === t.id
                        ? 'border-sky-600/60 bg-sky-950/25'
                        : 'border-white/[0.06] hover:border-white/15 bg-white/[0.02] hover:bg-white/[0.04]'
                    }`}>
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex gap-1.5">
                        {t.swatches.map((c, i) => (
                          <div key={i} className="w-4 h-4 rounded-full ring-1 ring-black/20 flex-shrink-0"
                            style={{ backgroundColor: c }} />
                        ))}
                      </div>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                        t.badge === 'Cinematic' ? 'bg-fuchsia-500/20 text-fuchsia-300' :
                        t.badge === 'Dynamic'   ? 'bg-amber-500/20 text-amber-300' :
                        t.badge === 'Refined'   ? 'bg-emerald-500/20 text-emerald-300' :
                        t.badge === 'Dark'      ? 'bg-white/10 text-white/50' :
                        t.badge === 'Light'     ? 'bg-sky-500/20 text-sky-400' :
                        t.badge === 'Custom'    ? 'bg-rose-500/20 text-rose-300' :
                                                  'bg-white/5 text-white/30'
                      }`}>{t.badge}</span>
                    </div>
                    <p className="text-[13px] font-semibold text-white/80 leading-none mb-1">{t.name}</p>
                    <p className="text-[11px] text-white/30 leading-snug">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* General / on-demand templates — one-off custom builds, applied
              regardless of the lead's business type, so a design built for
              one client's specific ask stays reusable instead of getting lost. */}
          {GENERAL_TEMPLATES.length > 0 && (
            <div className="p-4 border-b border-white/[0.05]">
              <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-3">General / Custom Templates</p>
              <div className="space-y-2">
                {GENERAL_TEMPLATES.map(gt => (
                  <DesignCard key={gt.id} gt={gt} ai={false} active={selected?.id === gt.id} onPick={handleSelectGeneral} />
                ))}
              </div>
            </div>
          )}

          {/* Designs written by AI from an SEO report. Kept apart and labelled
              so nobody mistakes them for hand-built templates. */}
          {savedDesigns.length > 0 && (
            <div className="p-4 border-b border-white/[0.05]">
              <p className="text-[10px] font-bold text-violet-300/70 uppercase tracking-widest mb-1">AI-generated templates</p>
              <p className="text-[11px] text-white/30 leading-snug mb-3">Written by AI from an SEO report. Check the copy and the look before sending one to a client.</p>
              <div className="space-y-2">
                {savedDesigns.map(gt => (
                  <DesignCard key={gt.id} gt={gt} ai active={selected?.id === gt.id} onPick={handleSelectGeneral} />
                ))}
              </div>
            </div>
          )}

          {/* Empty state when no type selected */}
          {templates.length === 0 && (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center mb-3">
                <svg className="w-5 h-5 text-white/20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 7.125C2.25 6.504 2.754 6 3.375 6h6c.621 0 1.125.504 1.125 1.125v3.75c0 .621-.504 1.125-1.125 1.125h-6a1.125 1.125 0 01-1.125-1.125v-3.75zM14.25 8.625c0-.621.504-1.125 1.125-1.125h5.25c.621 0 1.125.504 1.125 1.125v8.25c0 .621-.504 1.125-1.125 1.125h-5.25a1.125 1.125 0 01-1.125-1.125v-8.25zM3.75 16.125c0-.621.504-1.125 1.125-1.125h5.25c.621 0 1.125.504 1.125 1.125v2.25c0 .621-.504 1.125-1.125 1.125h-5.25a1.125 1.125 0 01-1.125-1.125v-2.25z" />
                </svg>
              </div>
              <p className="text-[12px] font-medium text-white/30">Pick a business type above to see templates</p>
            </div>
          )}

          {/* Content fields — only shown once a template is selected */}
          {selected && data && (
            <div className="p-4 space-y-1 flex-1 border-t border-white/[0.05]">
              <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-4">Content</p>

              <Field label="Tagline">
                <input
                  value={data.tagline ?? ''}
                  onChange={e => update({ tagline: e.target.value })}
                  placeholder="e.g. Austin's #1 Plumber"
                  className={INPUT}
                />
              </Field>

              <Field label="Headline">
                <textarea
                  value={data.hero.headline ?? ''}
                  rows={2}
                  onChange={e => updateHero({ headline: e.target.value })}
                  className={TEXTAREA}
                />
              </Field>

              <Field label="Subheadline">
                <textarea
                  value={data.hero.subheadline ?? ''}
                  rows={3}
                  onChange={e => updateHero({ subheadline: e.target.value })}
                  className={TEXTAREA}
                />
              </Field>

              <Field label="CTA Button">
                <input
                  value={data.hero.cta ?? ''}
                  onChange={e => updateHero({ cta: e.target.value })}
                  className={INPUT}
                />
              </Field>

              <Field label="Services">
                <textarea
                  value={data.services.join('\n') ?? ''}
                  rows={7}
                  onChange={e => update({ services: e.target.value.split('\n') })}
                  className={`${TEXTAREA} font-mono text-[12px]`}
                />
                <p className="text-[10px] text-white/20 mt-1">One service per line</p>
              </Field>

              <div className="pt-3 border-t border-white/[0.05]">
                <Field label="Email to owner">
                  <input
                    type="email"
                    value={emailTo}
                    onChange={e => setEmailTo(e.target.value)}
                    placeholder="owner@business.com (optional)"
                    className={INPUT}
                  />
                </Field>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Preview area */}
        <div className="flex-1 flex flex-col overflow-hidden bg-[#080C12]">

          {/* Preview */}
          <div ref={previewRef} className={`flex-1 overflow-auto relative flex justify-center p-3 ${fullscreen ? 'items-start' : 'items-center'}`}>
            {!selected ? (
              <div className="flex flex-col items-center gap-3 text-white/20">
                <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42" />
                </svg>
                <p className="text-sm">Select a business type and style to preview</p>
              </div>
            ) : (
              <>
                {/* Iframe stays mounted across template/tier switches — only ever
                    navigates once. Updates flow through postMessage; destroying and
                    recreating it on every switch (the old behavior) meant every
                    switch reloaded the iframe from scratch and depended on a
                    sessionStorage race to show the right content on remount. */}
                <DeviceFrame device={device} iframeRef={iframeRef} containerSize={previewSize} fitWidthOnly={fullscreen} />
                {loading && (
                  <div className="absolute inset-0 flex items-center justify-center gap-3 text-white/30 bg-[#080C12]/70 backdrop-blur-sm">
                    <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span className="text-sm">Loading preview…</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-2.5">
      <label className="block text-[10px] font-semibold text-white/35 uppercase tracking-widest mb-2">{label}</label>
      {children}
    </div>
  )
}

function FullscreenIcon({ active }: { active: boolean }) {
  const cls = `w-4 h-4 ${active ? 'text-sky-400' : 'text-current'}`
  if (active) return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 9L4.5 4.5M9 9H5.25M9 9V5.25M15 9l4.5-4.5M15 9h3.75M15 9V5.25M9 15l-4.5 4.5M9 15H5.25M9 15v3.75M15 15l4.5 4.5M15 15h3.75M15 15v3.75" />
    </svg>
  )
  return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 4.5H5.25A.75.75 0 004.5 5.25V9m10.5-4.5h3.75a.75.75 0 01.75.75V9m0 6v3.75a.75.75 0 01-.75.75H15m-6 0H5.25a.75.75 0 01-.75-.75V15" />
    </svg>
  )
}

function DeviceIcon({ id, active }: { id: string; active: boolean }) {
  const cls = `w-4 h-4 ${active ? 'text-sky-400' : 'text-current'}`
  if (id === 'mobile') return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <rect x="7" y="2" width="10" height="20" rx="2" strokeLinecap="round" strokeLinejoin="round" />
      <path strokeLinecap="round" d="M12 18h.01" />
    </svg>
  )
  if (id === 'tablet') return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <rect x="4" y="2" width="16" height="20" rx="2" strokeLinecap="round" strokeLinejoin="round" />
      <path strokeLinecap="round" d="M12 18h.01" />
    </svg>
  )
  return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <rect x="2" y="4" width="20" height="14" rx="2" />
      <path strokeLinecap="round" d="M8 20h8M12 18v2" />
    </svg>
  )
}

function DeviceFrame({ device, iframeRef, containerSize, fitWidthOnly = false }: {
  device: DeviceId
  iframeRef: React.MutableRefObject<HTMLIFrameElement | null>
  containerSize: { width: number; height: number }
  /** Full screen mode: fill available width even if the frame ends up taller
   * than the viewport (vertical scroll handles the rest), instead of being
   * capped by whichever dimension is tighter. Short/wide windows are
   * height-bound otherwise, leaving unused width on the sides. */
  fitWidthOnly?: boolean
}) {
  const cfg = DEVICES.find(d => d.id === device)!
  const bezelAllowance = device === 'mobile' ? 40 : device === 'tablet' ? 24 : 60
  const availW = Math.max(containerSize.width - 24, 200)
  const availH = Math.max(containerSize.height - bezelAllowance, 200)
  const scale = containerSize.width === 0
    ? 1
    : fitWidthOnly
      ? Math.min(1, availW / cfg.width)
      : Math.min(1, availW / cfg.width, availH / cfg.height)
  const displayW = Math.round(cfg.width * scale)
  const displayH = Math.round(cfg.height * scale)

  const bezel = device === 'mobile'
    ? 'rounded-[36px] border-[8px] border-white/10 shadow-[0_0_0_1px_rgba(255,255,255,0.05)]'
    : device === 'tablet'
    ? 'rounded-[20px] border-[6px] border-white/10 shadow-[0_0_0_1px_rgba(255,255,255,0.05)]'
    : 'rounded-lg border-[3px] border-white/10 shadow-[0_0_0_1px_rgba(255,255,255,0.05)]'

  return (
    <div className="flex flex-col items-center gap-3 flex-shrink-0">
      <div className={`overflow-hidden bg-white ${bezel}`} style={{ width: displayW, height: displayH }}>
        <iframe
          ref={iframeRef}
          src="/template-frame"
          title={`${cfg.label} preview`}
          style={{
            width: cfg.width, height: cfg.height, border: 'none',
            transform: `scale(${scale})`, transformOrigin: 'top left', display: 'block',
          }}
        />
      </div>
      {device === 'mobile' && <div className="w-20 h-1 bg-white/10 rounded-full" />}
      {device === 'desktop' && (
        <div className="flex flex-col items-center gap-0.5">
          <div className="w-16 h-3 bg-white/5 rounded-b" />
          <div className="w-28 h-1.5 bg-white/10 rounded" />
        </div>
      )}
    </div>
  )
}
