import { useState } from 'react'
import { api } from '../lib/api'
import type { ReviewAnswer, ReviewQuestion } from '../lib/seoTypes'
import { INPUT, LABEL } from './SeoLocationFields'

// The check a running report waits on before it buys anything: does the business fit, and is what was typed spelled right.
// Whatever is chosen here, the report is made (or the user stops it); nothing is blocked.

const HEADLINE: Record<ReviewQuestion['fit'], string> = {
  no: 'Google describes this business differently from what you typed',
  maybe: "Google's picture of this business is mixed",
  yes: 'Check the spelling before the searches start',
}

const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const replaced = (text: string, from: string, to: string): string => text.replace(new RegExp(escaped(from), 'gi'), to)

export default function SeoRunReview({ reportId, question, onAnswered }: { reportId: string; question: ReviewQuestion; onAnswered: () => void }) {
  const [type, setType] = useState(question.typedType)
  const [services, setServices] = useState(question.typedServices.join(', '))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState(false)
  const categories = [...new Set(question.google.flatMap(g => g.categories))]
  const typedOk = type.trim().length >= 2

  async function send(answer: ReviewAnswer) {
    setBusy(true)
    setError('')
    try {
      await api.post(`/seo/${reportId}/review`, answer)
      onAnswered()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The answer could not be sent. Try again.')
      setBusy(false)
    }
  }

  const apply = (from: string, to: string) => { setType(t => replaced(t, from, to)); setServices(s => replaced(s, from, to)) }
  const typedAnswer = (): ReviewAnswer => ({ choice: 'typed', type: type.trim(), services: services.split(/[\n,]+/).map(s => s.trim()).filter(Boolean), ...(fresh ? { fresh: true } : {}) })

  return (
    <section aria-label="Check before the searches start" className="mb-5 space-y-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-4 text-sm text-amber-950">
      <div>
        <p className="font-semibold">{HEADLINE[question.fit]}</p>
        <p className="mt-1">{question.reason}</p>
        <p className="mt-1 text-xs text-amber-800">No searches have been bought for this business yet.{question.source === 'wordlist' ? ' Checked with a word list; the AI check was not available.' : ''}</p>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto,1fr]">
        <dt className="font-semibold">You typed</dt>
        <dd>{question.typedType || 'no business type'}{question.typedServices.length ? `; services: ${question.typedServices.join(', ')}` : ''}</dd>
        <dt className="font-semibold">Google lists</dt>
        <dd>{categories.length ? categories.join(', ') : 'no categories'}</dd>
      </dl>
      {question.fixes.length > 0 && (
        <ul className="space-y-1.5">
          {question.fixes.map(f => (
            <li key={f.typed} className="flex flex-wrap items-center gap-2 text-xs">
              <span>Did you mean <b>{f.suggestion}</b> instead of <b>{f.typed}</b>?</span>
              <button type="button" onClick={() => apply(f.typed, f.suggestion)} className="min-h-[32px] rounded-md border border-amber-400 bg-white px-2.5 font-semibold hover:bg-amber-100">Use {f.suggestion}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className={LABEL}>Search as (business type)</span>
          <input value={type} onChange={e => setType(e.target.value)} placeholder="Med spa" className={INPUT} /></label>
        <label className="block"><span className={LABEL}>Main services (optional)</span>
          <input value={services} onChange={e => setServices(e.target.value)} placeholder="laser hair removal, microneedling" className={INPUT} /></label>
      </div>
      <p className="text-xs text-amber-800">Searching as what you typed uses your business type instead of Google's main category. Services with no search volume are dropped, so a mistyped one costs nothing.</p>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" checked={fresh} onChange={e => setFresh(e.target.checked)} className="mt-0.5" />
        <span>Fetch fresh from here on. Ignore stored answers from earlier runs and buy the searches again (costs more calls).</span>
      </label>
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || !typedOk} onClick={() => void send(typedAnswer())}
          className="min-h-[44px] rounded-lg bg-[#0369A1] px-4 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50">Continue searching as typed</button>
        <button type="button" disabled={busy} onClick={() => void send({ choice: 'google', ...(fresh ? { fresh: true } : {}) })}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Continue with Google's categories</button>
        <button type="button" disabled={busy} onClick={() => void send({ choice: 'cancel' })}
          className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Stop this report</button>
      </div>
    </section>
  )
}
