import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

// Expiring share links for one finished page: pick how long a link lasts (any number of minutes, hours or days), create it,
// and watch it count down. A link can be revoked at any time; an expired or revoked link stops opening the page.

interface Link { id: string; createdAt: string; expiresAt: string; revokedAt?: string; url: string }
const UNITS = { minutes: 1, hours: 60, days: 1440 } as const
type Unit = keyof typeof UNITS

const two = (n: number): string => String(n).padStart(2, '0')
export function remaining(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return `${d > 0 ? `${d}d ` : ''}${two(h)}:${two(m)}:${two(s % 60)}`
}

export default function ShareLinks({ runId }: { runId: string }) {
  const [links, setLinks] = useState<Link[]>([])
  const [amount, setAmount] = useState('24')
  const [unit, setUnit] = useState<Unit>('hours')
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [copied, setCopied] = useState('')

  const load = useCallback(() => api.get<{ links: Link[] }>(`/pitch-one-shot/${runId}/links`).then(r => setLinks(r.links)).catch(() => undefined), [runId])
  useEffect(() => { void load() }, [load])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  async function create() {
    const minutes = Math.round(Number(amount) * UNITS[unit])
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 525_600) { setError('Expiry must be between 1 minute and 1 year'); return }
    setError('')
    try { const l = await api.post<Link>(`/pitch-one-shot/${runId}/links`, { minutes }); setLinks(prev => [l, ...prev]) } catch (e) { setError(e instanceof Error ? e.message : 'Could not create the link') }
  }

  async function revoke(id: string) {
    try { await api.delete(`/pitch-one-shot/${runId}/links/${id}`); setLinks(prev => prev.map(l => (l.id === id ? { ...l, revokedAt: new Date().toISOString() } : l))) } catch { setError('Could not revoke the link') }
  }

  const copy = (l: Link) => { void navigator.clipboard.writeText(`${window.location.origin}${l.url}`); setCopied(l.id); setTimeout(() => setCopied(''), 1500) }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor={`exp-${runId}`} className="block text-xs font-semibold text-slate-500 mb-1">Link expires after</label>
          <div className="flex gap-2">
            <input id={`exp-${runId}`} type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} className="w-20 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            <select aria-label="Expiry unit" value={unit} onChange={e => setUnit(e.target.value as Unit)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
              <option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option>
            </select>
            <button onClick={create} className="bg-slate-900 text-white text-sm font-semibold rounded-lg px-4 py-2 cursor-pointer">Create link</button>
          </div>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 mt-2">{error}</p>}
      {links.length > 0 && (
        <ul className="mt-3 space-y-2">
          {links.map(l => {
            const left = Date.parse(l.expiresAt) - now
            const state = l.revokedAt ? 'Revoked' : left <= 0 ? 'Expired' : null
            return (
              <li key={l.id} className="bg-slate-50 rounded-lg px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className={`tabular-nums font-semibold ${state ? 'text-slate-400' : 'text-emerald-700'}`}>{state ?? `Expires in ${remaining(left)}`}</span>
                  <span className="flex items-center gap-3 text-xs">
                    {!state && <button onClick={() => copy(l)} className="text-sky-600 font-semibold cursor-pointer">{copied === l.id ? 'Copied' : 'Copy link'}</button>}
                    {!state && <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-sky-600 font-semibold">Open</a>}
                    {!state && <button onClick={() => revoke(l.id)} className="text-red-600 font-semibold cursor-pointer">Revoke</button>}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">Created {new Date(l.createdAt).toLocaleString()} · ends {new Date(l.expiresAt).toLocaleString()}</p>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
