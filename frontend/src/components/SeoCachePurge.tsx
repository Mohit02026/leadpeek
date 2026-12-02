import { useState } from 'react'
import { api } from '../lib/api'
import { INPUT } from './SeoLocationFields'

// Removes stored answers from earlier runs that match a word: a domain, a business name, a keyword or a city. It first counts what
// would go; nothing is removed until the button that names the count is pressed. Removed answers are bought again by the next run.

interface Purged { count: number; sample: string[]; deleted: boolean }

export default function SeoCachePurge() {
  const [match, setMatch] = useState('')
  const [found, setFound] = useState<{ word: string; result: Purged } | null>(null)
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const word = match.trim()

  async function call(apply: boolean) {
    setBusy(true)
    setError('')
    setDone('')
    try {
      const result = await api.post<Purged>('/seo/cache/purge', { match: word, apply })
      if (apply) { setFound(null); setDone(`Removed ${result.count} stored answer${result.count === 1 ? '' : 's'} matching "${word}".`) }
      else setFound({ word, result })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the stored answers')
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="mt-3 rounded-2xl bg-white px-5 py-3 shadow-card">
      <summary className="cursor-pointer text-sm font-semibold text-slate-700">Stored answers from earlier runs</summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-xs text-slate-500">Searches already bought are reused for 72 hours when the request is identical. If a run went in on a wrong keyword, business name or site, remove what it stored here. Type a domain, business name, keyword or city.</p>
        <form onSubmit={e => { e.preventDefault(); if (word.length >= 3) void call(false) }} className="flex flex-wrap items-center gap-2">
          <input value={match} onChange={e => { setMatch(e.target.value); setFound(null); setDone('') }} placeholder="remvoal, ampaesthetics.com, Henderson" maxLength={120} aria-label="Word to find in stored answers" className={`${INPUT} sm:max-w-sm`} />
          <button type="submit" disabled={busy || word.length < 3} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Find</button>
        </form>
        {found && found.result.count === 0 && <p className="text-xs text-slate-600">Nothing stored matches "{found.word}".</p>}
        {found && found.result.count > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-slate-600">{found.result.count} stored answer{found.result.count === 1 ? '' : 's'} match "{found.word}". Newest:</p>
            <ul className="space-y-1 text-xs text-slate-500">{found.result.sample.map(s => <li key={s} className="break-all">{s}</li>)}</ul>
            <button type="button" disabled={busy} onClick={() => void call(true)} className="min-h-[44px] rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">Remove {found.result.count} stored answer{found.result.count === 1 ? '' : 's'}</button>
          </div>
        )}
        {done && <p role="status" className="text-xs font-semibold text-emerald-700">{done}</p>}
        {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
      </div>
    </details>
  )
}
