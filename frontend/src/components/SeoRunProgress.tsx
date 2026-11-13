import { useEffect, useState } from 'react'

// Live view of a running SEO report. The backend reports which step it is on
// (and "crawl:12/50" while crawling); everything here keeps moving until the
// report finishes — a sweeping bar, a pulsing active step and a running clock —
// so a slow step never looks like a frozen page.

const STEPS = [
  { key: 'starting', label: 'Connecting to OpenSEO', hint: 'Starting the crawl in the background' },
  { key: 'rankings', label: 'Checking Google rankings', hint: 'Live searches, map pack and search volumes' },
  { key: 'profile', label: 'Reading Google profile and backlinks', hint: 'Reviews, rating, who links to the site' },
  { key: 'crawl', label: 'Crawling the website', hint: 'Every page, the way Google reads it' },
  { key: 'site', label: 'Checking page code', hint: 'Phone numbers and business schema' },
  { key: 'build', label: 'Building your report', hint: 'Writing the findings and the plan' },
]

const KEYFRAMES = `
@keyframes seoSweep { 0% { transform: translateX(-100%) } 100% { transform: translateX(300%) } }
@keyframes seoRing { 0% { transform: scale(0.8); opacity: 0.7 } 100% { transform: scale(2.1); opacity: 0 } }
`

function parse(progress: string | null): { index: number; done: number; total: number } {
  const [key, detail] = (progress ?? 'starting').split(':')
  const index = Math.max(0, STEPS.findIndex(s => s.key === key))
  const m = /(\d+)\/(\d+)/.exec(detail ?? '')
  return { index, done: m ? Number(m[1]) : 0, total: m ? Number(m[2]) : 0 }
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function StepIcon({ state }: { state: 'done' | 'active' | 'todo' }) {
  if (state === 'done') {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500">
        <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
      </span>
    )
  }
  if (state === 'active') {
    return (
      <span className="relative flex h-6 w-6 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-sky-400" style={{ animation: 'seoRing 1.6s ease-out infinite' }} />
        <svg className="relative h-6 w-6 animate-spin text-[#0369A1]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </span>
    )
  }
  return <span className="h-6 w-6 rounded-full border-2 border-slate-200" />
}

export default function SeoRunProgress({ progress, startedAt }: { progress: string | null; startedAt: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const { index, done, total } = parse(progress)
  const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000))
  const stepFraction = index === 3 && total > 0 ? done / total : 0
  const percent = Math.min(96, Math.round(((index + stepFraction) / STEPS.length) * 100))

  return (
    <div>
      <style>{KEYFRAMES}</style>
      <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
        <span className="font-semibold text-slate-700">Working on it…</span>
        <span className="tabular-nums">{clock(elapsed)} elapsed</span>
      </div>
      <div className="relative mb-5 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#0369A1] transition-all duration-700" style={{ width: `${Math.max(percent, 6)}%` }} />
        <div className="absolute inset-y-0 left-0 w-1/3" style={{ animation: 'seoSweep 1.6s linear infinite', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)' }} />
      </div>
      <ol className="space-y-3">
        {STEPS.map((step, i) => {
          const state = i < index ? 'done' : i === index ? 'active' : 'todo'
          return (
            <li key={step.key} className={`flex items-start gap-3 transition-opacity ${state === 'todo' ? 'opacity-45' : ''}`}>
              <StepIcon state={state} />
              <div>
                <p className={`text-sm ${state === 'active' ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                  {step.label}
                  {state === 'active' && i === 3 && total > 0 && <span className="ml-2 font-normal tabular-nums text-slate-500">{done} of {total} pages</span>}
                </p>
                {state === 'active' && <p className="text-xs text-slate-400">{step.hint}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
