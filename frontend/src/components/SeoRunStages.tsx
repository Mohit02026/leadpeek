import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { isTermsQuestion, type RunStageState, type RunStatus } from '../lib/seoTypes'
import SeoRunReview from './SeoRunReview'
import SeoRunTerms from './SeoRunTerms'

// Live view of a running 13-page report: one line per pipeline stage, the calls used against the
// cap, and a clock. Polls the status endpoint and tells the page when the run has ended.

const LABELS: Record<string, string> = {
  locations: 'Finding the Google profiles',
  review: 'Checking the business and the spelling',
  treatments: 'Choosing the searches',
  standing: 'Ranking at each front door and city',
  grids: 'Map rank grids',
  aiCheck: 'Asking four AI assistants',
  otherNames: 'Looking for other names at your doors',
  backlinks: 'Backlinks',
  volumes: 'Monthly search volumes',
  profiles: 'Comparing Google profiles',
  siteAudit: 'Site audit',
  website: 'Reading the website',
  derive: 'Working out findings and the plan',
  narrative: 'Writing the report',
  render: 'Drawing the PDF',
}

const POLL_MS = 2000

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function Dot({ state }: { state: RunStageState }) {
  if (state === 'done') return <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-bold text-white">✓</span>
  if (state === 'unavailable') return <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[11px] font-bold text-white">!</span>
  if (state === 'skipped') return <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-300 text-[11px] font-bold text-white">–</span>
  if (state === 'running' || state === 'waiting') return <span className="h-5 w-5 animate-spin rounded-full border-2 border-sky-200 border-t-[#0369A1]" />
  return <span className="h-5 w-5 rounded-full border-2 border-slate-200" />
}

export default function SeoRunStages({ reportId, startedAt, onEnded }: { reportId: string; startedAt: string; onEnded: () => void }) {
  const [status, setStatus] = useState<RunStatus | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const [version, setVersion] = useState(0)
  const reload = () => setVersion(v => v + 1)

  useEffect(() => {
    let live = true
    const load = () => api.get<RunStatus>(`/seo/${reportId}/status`).then(s => {
      if (!live) return
      setStatus(s)
      if (s.status !== 'running') onEnded()
    }).catch(() => undefined)
    void load()
    const poll = setInterval(() => void load(), POLL_MS)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { live = false; clearInterval(poll); clearInterval(tick) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportId, version])

  const review = status?.review
  const stages = status?.stages ?? []
  const finished = stages.filter(s => s.state !== 'pending' && s.state !== 'running' && s.state !== 'waiting').length
  const percent = stages.length ? Math.min(96, Math.round((finished / stages.length) * 100)) : 0
  const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000))

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
        <span className="font-semibold text-slate-700">Working on it…</span>
        <span className="tabular-nums">{status ? `${status.callsUsed} of ${status.maxCalls ?? '?'} calls · ` : ''}{clock(elapsed)} elapsed</span>
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#0369A1] transition-all duration-700" style={{ width: `${Math.max(percent, 6)}%` }} />
      </div>
      {review && isTermsQuestion(review) && <SeoRunTerms key="terms" reportId={reportId} question={review} onAnswered={reload} />}
      {review && !isTermsQuestion(review) && <SeoRunReview key={review.reason} reportId={reportId} question={review} onAnswered={reload} />}
      <ol className="space-y-2.5">
        {stages.map(s => (
          <li key={s.stage} className={`flex items-start gap-3 ${s.state === 'pending' ? 'opacity-45' : ''}`}>
            <Dot state={s.state} />
            <div className="min-w-0">
              <p className={`text-sm ${s.state === 'running' ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{LABELS[s.stage] ?? s.stage}</p>
              {s.detail && s.state !== 'pending' && <p className={`break-words text-xs ${s.state === 'unavailable' ? 'text-amber-700' : 'text-slate-400'}`}>{s.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
