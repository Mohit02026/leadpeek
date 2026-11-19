import { useEffect, useState } from 'react'

// Step view of a page run, in the style of the report's progress screen: a sweeping bar, a pulsing active step and a clock
// that keeps moving while the run works. Finished steps show how long they took and a short note.

export interface RunStep { key: string; startedAt: string; endedAt?: string; detail?: string }
export interface StepRun { status: 'queued' | 'extracting' | 'writing' | 'done' | 'failed'; startedAt: string; finishedAt?: string; steps?: RunStep[]; error?: string }

const STEPS = [
  { key: 'inputs', label: 'Loading the client', hint: 'Facts, photos and brand colours' },
  { key: 'site', label: 'Reading the live site', hint: 'One visit from a residential connection: layout, colours, motion and screenshots' },
  { key: 'write', label: 'Writing the new page', hint: 'The longest step: the whole page is designed and written' },
  { key: 'check', label: 'Checking the page', hint: 'Facts, phone action, SEO, layout, faces and photos' },
  { key: 'repair', label: 'Fixing what the checks found', hint: 'One repair pass, only if something was found', optional: true },
  { key: 'recheck', label: 'Checking again', hint: 'The same checks on the repaired page', optional: true },
  { key: 'save', label: 'Saving the page', hint: 'A permanent copy you can share' },
]

const KEYFRAMES = `
@keyframes pitchSweep { 0% { transform: translateX(-100%) } 100% { transform: translateX(300%) } }
@keyframes pitchRing { 0% { transform: scale(0.8); opacity: 0.7 } 100% { transform: scale(2.1); opacity: 0 } }
`

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

type State = 'done' | 'active' | 'todo' | 'skipped' | 'failed'

function Icon({ state }: { state: State }) {
  if (state === 'done') {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500">
        <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
      </span>
    )
  }
  if (state === 'failed') return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white">!</span>
  if (state === 'skipped') return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-500">–</span>
  if (state === 'active') {
    return (
      <span className="relative flex h-6 w-6 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-sky-400" style={{ animation: 'pitchRing 1.6s ease-out infinite' }} />
        <svg className="relative h-6 w-6 animate-spin text-[#0369A1]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </span>
    )
  }
  return <span className="h-6 w-6 rounded-full border-2 border-slate-200" />
}

export default function PitchRunSteps({ run }: { run: StepRun }) {
  const working = run.status === 'queued' || run.status === 'extracting' || run.status === 'writing'
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!working) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [working])

  const started = new Date(run.startedAt).getTime()
  const end = run.finishedAt ? new Date(run.finishedAt).getTime() : now
  const steps = run.steps ?? []
  const seen = (key: string): RunStep | undefined => steps.find(s => s.key === key)
  const stateOf = (key: string, optional?: boolean): State => {
    const s = seen(key)
    if (s && s.endedAt) return 'done'
    if (s) return run.status === 'failed' ? 'failed' : working ? 'active' : 'done'
    return optional && run.status === 'done' ? 'skipped' : 'todo'
  }
  const states = STEPS.map(s => stateOf(s.key, s.optional))
  const counted = STEPS.filter((s, i) => !(s.optional && states[i] === 'skipped')).length
  const finished = states.filter(s => s === 'done').length
  const percent = run.status === 'done' ? 100 : Math.min(96, Math.round((finished / counted) * 100))

  return (
    <div>
      <style>{KEYFRAMES}</style>
      <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
        <span className="font-semibold text-slate-700">{run.status === 'done' ? 'Finished' : run.status === 'failed' ? 'Stopped' : 'Working on it…'}</span>
        <span className="tabular-nums">{clock((end - started) / 1000)} {working ? 'elapsed' : 'in total'}</span>
      </div>
      <div className="relative mb-5 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-700 ${run.status === 'failed' ? 'bg-red-500' : run.status === 'done' ? 'bg-emerald-500' : 'bg-[#0369A1]'}`} style={{ width: `${Math.max(percent, 6)}%` }} />
        {working && <div className="absolute inset-y-0 left-0 w-1/3" style={{ animation: 'pitchSweep 1.6s linear infinite', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)' }} />}
      </div>
      <ol className="space-y-3">
        {STEPS.map((step, i) => {
          const state = states[i]
          const s = seen(step.key)
          const secs = s ? ((s.endedAt ? new Date(s.endedAt).getTime() : end) - new Date(s.startedAt).getTime()) / 1000 : null
          return (
            <li key={step.key} className={`flex items-start gap-3 transition-opacity ${state === 'todo' || state === 'skipped' ? 'opacity-45' : ''}`}>
              <Icon state={state} />
              <div className="min-w-0 flex-1">
                <p className={`flex items-baseline justify-between gap-3 text-sm ${state === 'active' ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
                  <span>{step.label}{state === 'skipped' && <span className="ml-2 text-xs font-normal text-slate-400">not needed</span>}</span>
                  {secs !== null && <span className="text-xs font-normal tabular-nums text-slate-400">{clock(secs)}</span>}
                </p>
                {state === 'active' && <p className="text-xs text-slate-400">{step.hint}</p>}
                {s?.detail && state !== 'active' && <p className="truncate text-xs text-slate-400">{s.detail}</p>}
                {state === 'failed' && run.error && <p className="text-xs text-red-600">{run.error}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
