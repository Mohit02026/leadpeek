import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { SeoReportDetail } from '../lib/seoTypes'

interface PitchRow {
  id: string
  status: 'generating' | 'done' | 'failed'
  provider: 'anthropic' | 'file'
  attempts: number
  checks: Array<{ rule: string; ok: boolean; detail?: string; kind?: 'qa' | 'quality'; must?: boolean }>
  error: string | null
  html_template_id: string | null
}

// An AI-written redesign of the business's page. When it passes the checks it
// is saved as a reusable template, so it can be picked for any lead from the
// template editor afterwards, like the built-in templates.
export default function SeoRedesign({ report }: { report: SeoReportDetail }) {
  const navigate = useNavigate()
  const [rows, setRows] = useState<PitchRow[]>([])
  const [engine, setEngine] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const latest = rows[0]
  const generating = latest?.status === 'generating'

  const load = useCallback(() => {
    api.get<PitchRow[]>(`/pitch?reportId=${report.id}`).then(setRows).catch(() => {})
  }, [report.id])

  useEffect(() => {
    load()
    api.get<{ provider: string | null }>('/pitch/engine').then(r => setEngine(r.provider)).catch(() => setEngine(null))
  }, [load])

  useEffect(() => {
    if (!generating) return
    const timer = setInterval(load, 3000)
    return () => clearInterval(timer)
  }, [generating, load])

  async function start() {
    setBusy(true)
    setError('')
    try {
      await api.post('/pitch', { reportId: report.id })
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  async function useDesign(templateId: string) {
    setBusy(true)
    try {
      const { leadId } = await api.post<{ leadId: string }>(`/seo/${report.id}/lead`, {})
      navigate(`/leads/${leadId}/template?type=${encodeURIComponent(report.business_type)}&template=html-${templateId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
      setBusy(false)
    }
  }

  const checks = latest?.checks ?? []
  const qa = checks.filter(c => c.kind !== 'quality')
  const quality = checks.filter(c => c.kind === 'quality')
  const mustFails = quality.filter(c => !c.ok && c.must)
  const failedChecks = qa.filter(c => !c.ok)

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800 mb-1">AI redesign page</h3>
      <p className="text-xs text-slate-500 mb-2">
        Writes a new page design for this business from the report's findings. A design that passes the checks is saved as a template you can use with any lead.
        {engine === 'file' && ' Local mode: a Claude Code session writes the page.'}
        {engine === null && ' No AI engine is configured on this server.'}
      </p>
      <button onClick={start} disabled={busy || generating || !engine}
        className="rounded-lg border border-[#0369A1]/30 bg-sky-50 px-4 py-2 text-sm font-semibold text-[#0369A1] hover:bg-sky-100 disabled:opacity-50">
        {generating ? 'Writing the page…' : latest ? 'Generate another' : 'Generate redesign page'}
      </button>
      {generating && <p className="mt-2 text-xs text-slate-500">Attempt {Math.max(latest.attempts, 1)}. This takes a few minutes.</p>}
      {latest?.status === 'done' && latest.html_template_id && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2">
          <div className="flex items-center gap-3">
            <span className="flex-1 text-xs text-emerald-800">Saved under "AI-generated templates" in the template editor. Safety checks: {qa.length} of {qa.length} passed.</span>
            <button onClick={() => useDesign(latest.html_template_id as string)} disabled={busy}
              className="text-xs font-semibold text-[#0369A1] hover:underline disabled:opacity-50">Preview and deploy</button>
          </div>
          {quality.length > 0 && (
            <div className={`mt-2 rounded-md px-2 py-1.5 text-xs ${mustFails.length ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>
              <p className="font-semibold">
                Design quality: {quality.filter(c => c.ok).length} of {quality.length} criteria met.
                {mustFails.length ? ` ${mustFails.length} must-have ${mustFails.length === 1 ? 'criterion' : 'criteria'} missed, so it needs review before it goes to a client.` : ' Still needs your visual sign-off.'}
              </p>
              {mustFails.map(c => <p key={c.rule} className="mt-0.5">{c.rule}: {c.detail}</p>)}
            </div>
          )}
        </div>
      )}
      {latest?.status === 'failed' && (
        <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          <p className="font-semibold">{latest.error ?? 'Generation failed'}</p>
          {failedChecks.map(c => <p key={c.rule} className="mt-1">{c.rule}: {c.detail}</p>)}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
