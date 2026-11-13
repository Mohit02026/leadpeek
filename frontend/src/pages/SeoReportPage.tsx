import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import '@fontsource/lato/400.css'
import '@fontsource/lato/700.css'
import type { SeoReportData } from '../lib/seoTypes'

// Public landing page for a generated SEO report. Same visual language as the
// PDF, but deliberately neutral — no agency name, proof or sales pages — so the
// link can be handed to anyone as is.

interface PublicReport {
  templateId: string | null
  report: SeoReportData
}

const NAVY = '#0B1F3A'
const PALE = '#F1E8E8'
const GOLD = '#BC8F3D'
const RED = '#B3281F'
const HEAD = "'Barlow Condensed', 'Arial Narrow', sans-serif"
const BODY = "'Lato', system-ui, sans-serif"

const fmt = (n: number) => n.toLocaleString('en-US')

function Section({ dark, kicker, lines, children }: { dark: boolean; kicker: string; lines: string[]; children: ReactNode }) {
  return (
    <section style={{ background: dark ? NAVY : PALE, color: dark ? '#fff' : NAVY, fontFamily: BODY }} className="px-6 py-16 md:py-20">
      <div className="mx-auto max-w-4xl">
        <p style={{ color: GOLD }} className="mb-4 text-[11px] font-bold uppercase tracking-[0.28em]">{kicker}</p>
        <h2 style={{ fontFamily: HEAD }} className="mb-8 text-4xl font-extrabold uppercase leading-[0.98] md:text-6xl">
          {lines.map(l => <span key={l} className="block">{l}</span>)}
        </h2>
        {children}
      </div>
    </section>
  )
}

function Pill({ text, tone }: { text: string; tone: 'good' | 'mid' | 'bad' }) {
  const style = tone === 'good' ? { background: '#14523F', color: '#7FE0B8' } : tone === 'mid' ? { background: '#5E4A1E', color: '#E8C16A' } : { background: '#5A2A33', color: '#F2A3A3' }
  return <span style={style} className="inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide">{text}</span>
}

function Hero({ r }: { r: SeoReportData }) {
  const n = r.narrative
  const date = new Date(r.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()
  return (
    <header style={{ background: `radial-gradient(circle at 85% 40%, #1B3F72 0%, ${NAVY} 60%)`, color: '#fff', fontFamily: BODY }} className="px-6 py-20 md:py-28">
      <div className="mx-auto max-w-4xl">
        <p style={{ color: GOLD }} className="mb-6 text-[11px] font-bold uppercase tracking-[0.28em]">Prepared for {(r.businessName || r.domain).toUpperCase()} · {date}</p>
        <h1 style={{ fontFamily: HEAD }} className="text-5xl font-extrabold uppercase leading-[0.95] md:text-8xl">
          {n.coverLines.map(l => <span key={l} className="block">{l}</span>)}
          <span style={{ color: GOLD }} className="block">{n.coverGold}</span>
        </h1>
        <p className="mt-8 max-w-xl text-base leading-relaxed text-slate-300">{n.intro}</p>
        <div className="mt-8 flex flex-wrap gap-2">
          {n.chips.map(c => <span key={c} className="rounded-full border border-slate-600 px-3 py-1 text-[10px] font-bold tracking-widest text-slate-300">{c}</span>)}
        </div>
      </div>
    </header>
  )
}

function Short({ r }: { r: SeoReportData }) {
  const n = r.narrative
  return (
    <Section dark={false} kicker="The short version" lines={n.shortHeadline}>
      <div className="grid border border-[#D8CDCD] md:grid-cols-3">
        {n.stats.map((s, i) => (
          <div key={s.label} className={`p-6 ${i ? 'border-t md:border-l md:border-t-0' : ''} border-[#D8CDCD]`}>
            <p style={{ fontFamily: HEAD, color: s.tone === 'bad' ? RED : NAVY }} className="text-6xl font-extrabold uppercase leading-none">{s.value}</p>
            <p style={{ fontFamily: HEAD }} className="mt-2 text-lg font-bold uppercase">{s.label}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.text}</p>
          </div>
        ))}
      </div>
      <div style={{ background: NAVY }} className="mt-6 p-7 text-white">
        <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.25em] text-slate-300">Fix this today</p>
        <p style={{ fontFamily: HEAD }} className="text-2xl font-bold uppercase">{n.fixToday.title}</p>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{n.fixToday.text}</p>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {[["What's working", n.working], ["What's not", n.notWorking]].map(([t, body]) => (
          <div key={t} className="border border-[#D8CDCD] bg-white p-6">
            <p style={{ fontFamily: HEAD }} className="mb-2 text-xl font-bold uppercase">{t}</p>
            <p className="text-sm leading-relaxed text-slate-600">{body}</p>
          </div>
        ))}
      </div>
    </Section>
  )
}

function Stand({ r }: { r: SeoReportData }) {
  return (
    <Section dark kicker="Where you stand today" lines={r.narrative.standHeadline}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr style={{ color: GOLD }} className="border-b border-slate-700 text-[10px] uppercase tracking-[0.2em]">
              <th className="py-2 pr-3">Search</th><th className="pr-3">Monthly</th><th className="pr-3">Map pack</th><th className="pr-3">Your website</th><th>Who wins instead</th>
            </tr>
          </thead>
          <tbody>
            {r.keywords.map(k => (
              <tr key={k.keyword} className="border-b border-slate-800 align-middle">
                <td style={{ fontFamily: HEAD }} className="py-3 pr-3 text-lg font-bold uppercase">{k.keyword}</td>
                <td className="pr-3 font-bold">{k.volume !== null ? fmt(k.volume) : '—'}</td>
                <td className="pr-3">{!r.businessName ? '—' : k.mapPosition !== null && k.mapPosition <= 3 ? <Pill text={`#${k.mapPosition}`} tone="good" /> : <Pill text="NOT IN TOP 3" tone="bad" />}</td>
                <td className="pr-3">{k.organicRank === null ? <Pill text="NOT RANKED" tone="bad" /> : <Pill text={`#${k.organicRank}`} tone={k.organicRank <= 3 ? 'good' : 'mid'} />}</td>
                <td className="py-3 text-xs text-slate-300">{k.winners.join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ background: '#1D4E8F', fontFamily: HEAD }} className="mt-8 p-6 text-xl font-semibold leading-snug">{r.narrative.standCallout}</p>
      {r.ranked.length > 0 && (
        <div className="mt-10">
          <p style={{ color: GOLD }} className="mb-3 text-[11px] font-bold uppercase tracking-[0.25em]">What you already rank for</p>
          {r.ranked.map(k => (
            <div key={k.keyword} className="flex items-center gap-4 border-b border-slate-800 py-2.5">
              <span style={{ fontFamily: HEAD }} className="flex-1 text-lg font-bold uppercase">{k.keyword}</span>
              <span className="text-xs text-slate-400">{fmt(k.volume)} / month</span>
              <Pill text={`#${k.rank}`} tone={k.rank <= 3 ? 'good' : k.rank <= 10 ? 'mid' : 'bad'} />
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

function Profile({ r }: { r: SeoReportData }) {
  const p = r.profile
  if (!p) return null
  const max = Math.max(1, ...Object.values(p.breakdown))
  return (
    <Section dark={false} kicker="Your Google profile" lines={[`${fmt(p.reviews ?? 0)} REVIEWS.`, 'MAKE EACH ONE COUNT.']}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="border border-[#D8CDCD] bg-white p-6">
          <p style={{ color: GOLD }} className="mb-4 text-[11px] font-bold uppercase tracking-[0.25em]">Reviews by rating · {p.rating?.toFixed(1)} average</p>
          {[5, 4, 3, 2, 1].map(star => (
            <div key={star} className="mb-2 flex items-center gap-3 text-sm">
              <span className="w-6 font-bold">{star}★</span>
              <div className="h-2.5 flex-1 bg-[#E4DADA]"><div style={{ width: `${Math.max(2, ((p.breakdown[star] ?? 0) / max) * 100)}%`, background: star === 1 ? RED : GOLD }} className="h-2.5" /></div>
              <span className="w-10 text-right text-slate-500">{p.breakdown[star] ?? 0}</span>
            </div>
          ))}
        </div>
        <div className="space-y-4 border border-[#D8CDCD] bg-white p-6 text-sm">
          {[['Categories', p.categories.join(', ')], ['Address', p.address], ['Phone on Google', p.phone], ['Profile', p.claimed ? 'Claimed' : 'Not claimed']].map(([k, v]) => (
            <div key={k}><p style={{ color: GOLD }} className="text-[10px] font-bold uppercase tracking-[0.2em]">{k}</p><p>{v || '—'}</p></div>
          ))}
        </div>
      </div>
    </Section>
  )
}

function Backlinks({ r }: { r: SeoReportData }) {
  const b = r.backlinks
  const rows = r.keywords.filter(k => k.volume).sort((a, c) => (c.volume ?? 0) - (a.volume ?? 0))
  if (!b && rows.length === 0) return null
  const max = rows[0]?.volume ?? 1
  return (
    <Section dark kicker="Your backlinks and what people search" lines={['WHO LINKS TO YOU,', 'AND WHAT PEOPLE SEARCH.']}>
      {b && (
        <div className="mb-10 grid gap-4 md:grid-cols-3">
          {[[fmt(b.referringDomains), 'Websites link to you'], [fmt(b.backlinks), 'Links in all'], [b.rank !== null ? String(b.rank) : '—', 'Domain authority score']].map(([v, l]) => (
            <div key={l} className="border border-slate-700 p-5"><p style={{ fontFamily: HEAD, color: GOLD }} className="text-5xl font-extrabold">{v}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-300">{l}</p></div>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <div>
          <p style={{ color: GOLD }} className="mb-4 text-[11px] font-bold uppercase tracking-[0.25em]">Monthly Google searches, by keyword</p>
          {rows.map(k => (
            <div key={k.keyword} className="mb-3 flex items-center gap-3">
              <span style={{ fontFamily: HEAD }} className="w-44 shrink-0 text-base font-bold uppercase">{k.keyword}</span>
              <div className="h-2.5 flex-1 bg-[#1B3355]"><div style={{ width: `${Math.max(2, ((k.volume ?? 0) / max) * 100)}%`, background: GOLD }} className="h-2.5" /></div>
              <span className="w-12 text-right text-sm font-bold">{fmt(k.volume ?? 0)}</span>
            </div>
          ))}
        </div>
      )}
    </Section>
  )
}

function Website({ r }: { r: SeoReportData }) {
  const n = r.narrative
  return (
    <Section dark={false} kicker="Your website" lines={n.websiteHeadline}>
      <p className="mb-8 max-w-xl text-slate-600">{n.websiteIntro}</p>
      <div className="grid border-l border-t border-[#D8CDCD] md:grid-cols-2">
        {n.websiteCards.map(c => (
          <div key={c.title} className="border-b border-r border-[#D8CDCD] bg-white p-6">
            <p style={{ color: GOLD }} className="mb-2 text-[10px] font-bold uppercase tracking-[0.22em]">{c.kicker}</p>
            <p style={{ fontFamily: HEAD }} className="mb-2 text-2xl font-bold uppercase leading-tight">{c.title}</p>
            <p className="text-sm leading-relaxed text-slate-600">{c.text}</p>
          </div>
        ))}
      </div>
      {r.notes.map(t => <p key={t} className="mt-4 text-xs text-slate-500">{t}</p>)}
    </Section>
  )
}

function Plan({ r }: { r: SeoReportData }) {
  return (
    <Section dark kicker="The plan" lines={['IN THE RIGHT ORDER.', "THAT'S THE WHOLE TRICK."]}>
      <p className="mb-10 max-w-xl text-slate-300">{r.narrative.planIntro}</p>
      <ol className="relative">
        <div style={{ background: GOLD }} className="absolute bottom-2 left-[7.25rem] top-2 hidden w-0.5 md:block" />
        {r.narrative.plan.map((p, i) => (
          <li key={p.when} className="mb-7 md:flex md:gap-0">
            <p style={{ color: GOLD }} className="w-28 shrink-0 pt-1 text-[11px] font-bold uppercase tracking-[0.22em]">{p.when}</p>
            <span style={{ borderColor: GOLD, background: i % 2 === 0 ? GOLD : NAVY }} className="relative z-10 mr-5 mt-1.5 hidden h-3 w-3 shrink-0 rounded-full border-2 md:block" />
            <div className="flex-1 border-b border-slate-800 pb-5">
              <p style={{ fontFamily: HEAD }} className="text-2xl font-bold uppercase">{p.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{p.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function Tracking({ r }: { r: SeoReportData }) {
  return (
    <Section dark={false} kicker="How you'll know it's working" lines={['A CHART,', 'NOT A REPORT.']}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead><tr style={{ color: GOLD }} className="border-b border-[#D8CDCD] text-[10px] uppercase tracking-[0.2em]"><th className="py-2">What we track</th><th>Today</th><th>Target</th></tr></thead>
          <tbody>
            {r.narrative.tracking.map(t => (
              <tr key={t.what} className="border-b border-[#D8CDCD]"><td className="py-3 pr-4 font-bold">{t.what}</td><td className="pr-4">{t.today}</td><td>{t.target}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-xs text-slate-500">Targets are what we are working toward, not promises. Rankings change daily; nothing here guarantees a future position.</p>
    </Section>
  )
}

function Report({ r }: { r: SeoReportData }) {
  return (
    <div>
      <Hero r={r} />
      <Short r={r} />
      {r.keywords.length > 0 && <Stand r={r} />}
      <Profile r={r} />
      <Backlinks r={r} />
      <Website r={r} />
      <Plan r={r} />
      <Tracking r={r} />
    </div>
  )
}

export default function SeoReportPage() {
  const { slug } = useParams<{ slug: string }>()
  const [data, setData] = useState<PublicReport | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    document.title = 'SEO report'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.appendChild(robots)
    return () => { robots.remove() }
  }, [])

  useEffect(() => {
    fetch(`/api/seo-reports/${slug}`)
      .then(res => (res.ok ? (res.json() as Promise<PublicReport>) : Promise.reject(new Error('missing'))))
      .then(setData)
      .catch(() => setMissing(true))
  }, [slug])

  if (missing) return <div className="flex h-screen items-center justify-center text-slate-500">This report is not available.</div>
  if (!data) return <div className="flex h-screen items-center justify-center text-slate-400">Loading…</div>
  return <Report r={data.report} />
}
