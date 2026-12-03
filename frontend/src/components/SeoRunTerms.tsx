import { useState } from 'react'
import { api } from '../lib/api'
import type { TermRow, TermsAnswer, TermsQuestion } from '../lib/seoTypes'
import { INPUT, LABEL } from './SeoLocationFields'

// The search terms a running report is about to buy volume for. Whatever is ticked or added is what gets searched,
// so the admin confirms the list here; the server re-checks the same limit.

const MAX_TERMS = 8
const NOT_MEASURED = 'Google does not publish a volume for this phrase. It is still searched.'

const key = (s: string): string => s.trim().toLowerCase()
const words = (s: string): string[] => s.toLowerCase().match(/[a-z]{4,}/g) ?? []

function unique(list: string[]): string[] {
  const seen = new Set<string>()
  return list.filter(s => {
    const k = key(s)
    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const parseList = (text: string): string[] => unique(text.split(/[\n,]+/).map(s => s.trim()))

const sameSet = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every(x => b.some(y => key(y) === key(x)))

// True when no word of 4+ letters in the chosen terms appears in Google's main category words.
function missesPrimaries(chosen: string[], primaries: string[]): boolean {
  const primaryWords = new Set(primaries.flatMap(words))
  if (primaryWords.size === 0) return false
  return !chosen.flatMap(words).some(w => primaryWords.has(w))
}

const volumeText = (volume: number | null): string =>
  volume === null ? 'not measured' : `${volume.toLocaleString()} searches a month`

function TermItem({ row, checked, onToggle }: { row: TermRow; checked: boolean; onToggle: () => void }) {
  return (
    <li>
      <label className="flex min-h-[44px] cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs">
        <input type="checkbox" checked={checked} onChange={onToggle} className="h-4 w-4 shrink-0" />
        <span className="font-semibold text-slate-800">{row.term}</span>
        {row.primary && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-800">Google's main category</span>}
        {row.suggested && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">suggested</span>}
        <span className="ml-auto tabular-nums text-slate-600" title={row.volume === null ? NOT_MEASURED : undefined}>{volumeText(row.volume)}</span>
      </label>
    </li>
  )
}

export default function SeoRunTerms({ reportId, question, onAnswered }: { reportId: string; question: TermsQuestion; onAnswered: () => void }) {
  const suggested = question.terms.filter(t => t.suggested).map(t => t.term)
  const [ticked, setTicked] = useState<string[]>(suggested)
  const [addedText, setAddedText] = useState(question.typedServices.join(', '))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const added = parseList(addedText)
  const chosen = unique([...ticked, ...added])
  const isTicked = (term: string): boolean => ticked.some(t => key(t) === key(term))
  const tooMany = chosen.length > MAX_TERMS
  const addedTooMany = added.length > MAX_TERMS
  const noneChosen = chosen.length === 0
  const missing = !noneChosen && missesPrimaries(chosen, question.primaries)
  const sameAsSuggested = added.length === 0 && sameSet(ticked, suggested)

  function toggle(term: string) {
    setTicked(list => (list.some(t => key(t) === key(term)) ? list.filter(t => key(t) !== key(term)) : [...list, term]))
  }

  async function send(answer: TermsAnswer) {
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

  const useThese: TermsAnswer = sameAsSuggested ? { choice: 'suggested' } : { choice: 'terms', terms: chosen }

  return (
    <section aria-label="Check the search terms before the searches start" className="mb-5 space-y-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-4 text-sm text-amber-950">
      <div>
        <p className="font-semibold">Check the search terms before the searches start</p>
        <p className="mt-1 text-xs text-amber-800">These are the phrases the report will search. Nothing from them has been bought yet. Pick the ones you want, or add your own.</p>
      </div>
      {question.terms.length === 0 && <p className="text-xs text-amber-800">No terms were suggested. Add your own below.</p>}
      {question.terms.length > 0 && (
        <ul className="divide-y divide-amber-200 rounded-lg border border-amber-200 bg-white">
          {question.terms.map(row => (
            <TermItem key={row.term} row={row} checked={isTicked(row.term)} onToggle={() => toggle(row.term)} />
          ))}
        </ul>
      )}
      <label className="block"><span className={LABEL}>Add your own terms</span>
        <input value={addedText} onChange={e => setAddedText(e.target.value)} placeholder="facelift, rhinoplasty" className={INPUT} /></label>
      <p className="text-xs text-amber-800">Separate terms with commas. Up to {MAX_TERMS} terms in total.</p>
      {missing && <p role="status" className="rounded-md border border-amber-500 bg-white px-3 py-2 text-xs font-semibold text-red-800">None of the chosen terms mention {question.primaries.join(' / ')}, Google's main category for this business.</p>}
      {tooMany && <p role="status" className="text-xs font-semibold text-red-800">Up to {MAX_TERMS} terms per report. You have {chosen.length}; untick or remove some.</p>}
      {noneChosen && <p role="status" className="text-xs font-semibold text-red-800">Pick at least one term.</p>}
      {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || tooMany || noneChosen} onClick={() => void send(useThese)}
          className="min-h-[44px] rounded-lg bg-[#0369A1] px-4 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50">Use these terms</button>
        <button type="button" disabled={busy || added.length === 0 || addedTooMany} onClick={() => void send({ choice: 'terms', terms: added })}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Use my own terms only</button>
        <button type="button" disabled={busy} onClick={() => void send({ choice: 'cancel' })}
          className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Stop this report</button>
      </div>
    </section>
  )
}
