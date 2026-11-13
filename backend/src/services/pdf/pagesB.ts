import { Text, View } from '@react-pdf/renderer'
import type { SeoReportData } from '../../lib/seoReport'
import { C, h, s, heading, pageOf, NAVY_SHELL, PALE_SHELL } from './theme'

const fmt = (n: number) => n.toLocaleString('en-US')
const stamp = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function bigStat(value: string, label: string) {
  return h(View, { key: label, style: { flex: 1, borderWidth: 0.6, borderColor: '#2D4263', padding: 12 } },
    h(Text, { style: [s.h1, { fontSize: 32, color: C.gold }] }, value),
    h(Text, { style: [s.label, { color: '#B9C4D6', marginTop: 4 }] }, label))
}

function volumeBars(r: SeoReportData) {
  const rows = r.keywords.filter(k => k.volume).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
  const max = rows[0]?.volume ?? 1
  return rows.map(k => h(View, { key: k.keyword, style: { flexDirection: 'row', alignItems: 'center', marginBottom: 7 }, wrap: false },
    h(Text, { style: [s.h3, { fontSize: 9.5, width: 150, color: C.white }] }, k.keyword),
    h(View, { style: { flex: 1, height: 9, backgroundColor: '#1B3355', marginRight: 8 } },
      h(View, { style: { width: `${Math.max(2, ((k.volume ?? 0) / max) * 100)}%`, height: 9, backgroundColor: C.gold } })),
    h(Text, { style: [s.body, { width: 36, textAlign: 'right', color: C.white, fontWeight: 700 }] }, fmt(k.volume ?? 0))))
}

export function backlinksPage(r: SeoReportData) {
  const b = r.backlinks
  const bars = volumeBars(r)
  if (!b && !bars.length) return null
  const top = (b?.topDomains ?? []).map(d => h(Text, { key: d.domain, style: [s.body, { color: '#C9D2E0', marginBottom: 3 }] }, `${d.domain}  ·  ${d.backlinks} links`))
  return pageOf(NAVY_SHELL, `Source: OpenSEO backlink overview for ${r.domain} and keyword volumes (Google Ads estimates), ${stamp(r.generatedAt)}.`, [
    heading(NAVY_SHELL, 'Your backlinks and what people search', ['WHO LINKS TO YOU,', 'AND WHAT PEOPLE SEARCH.']),
    b ? h(View, { style: { flexDirection: 'row', gap: 10, marginBottom: 18 } },
      bigStat(fmt(b.referringDomains), 'WEBSITES LINK TO YOU'), bigStat(fmt(b.backlinks), 'LINKS IN ALL'), bigStat(b.rank !== null ? String(b.rank) : '—', 'DOMAIN AUTHORITY SCORE')) : null,
    bars.length ? h(View, { style: { marginBottom: 16 } }, h(Text, { style: [s.label, { marginBottom: 10 }] }, 'MONTHLY GOOGLE SEARCHES, BY KEYWORD'), ...bars) : null,
    top.length ? h(View, { style: { borderWidth: 0.6, borderColor: '#2D4263', padding: 12 } }, h(Text, { style: [s.label, { marginBottom: 8 }] }, 'SITES LINKING TO YOU'), ...top) : null,
  ].filter(Boolean) as never[])
}

function card(c: SeoReportData['narrative']['websiteCards'][number], i: number) {
  return h(View, { key: i, style: { width: '50%', padding: 12, borderWidth: 0.4, borderColor: C.border, backgroundColor: C.white }, wrap: false },
    h(Text, { style: [s.label, { marginBottom: 5 }] }, c.kicker),
    h(Text, { style: [s.h3, { fontSize: 14, color: C.navy, marginBottom: 5 }] }, c.title),
    h(Text, { style: [s.body, { color: C.mutedOnPale, fontSize: 8.5 }] }, c.text))
}

export function websitePage(r: SeoReportData) {
  const n = r.narrative
  const notes = r.notes.map((t, i) => h(Text, { key: i, style: [s.body, { color: C.mutedOnPale, fontSize: 7.5, marginTop: 6 }] }, t))
  return pageOf(PALE_SHELL, `Source: ${r.pagesCrawled} pages of ${r.domain} crawled ${stamp(r.generatedAt)} via OpenSEO; page code checked directly.`, [
    heading(PALE_SHELL, 'Your website', n.websiteHeadline),
    h(Text, { style: [s.body, { color: C.mutedOnPale, width: 420, marginBottom: 14, fontSize: 10 }] }, n.websiteIntro),
    h(View, { style: { flexDirection: 'row', flexWrap: 'wrap' } }, ...n.websiteCards.map(card)),
    ...notes,
  ])
}

function step(p: SeoReportData['narrative']['plan'][number], i: number) {
  const filled = i % 2 === 0
  return h(View, { key: i, style: { flexDirection: 'row', marginBottom: 14 }, wrap: false },
    h(Text, { style: [s.label, { width: 84, paddingTop: 2 }] }, p.when),
    h(View, { style: { width: 16, alignItems: 'center' } },
      h(View, { style: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: C.gold, backgroundColor: filled ? C.gold : C.navy, marginTop: 2 } })),
    h(View, { style: { flex: 1, paddingLeft: 10, paddingBottom: 8, borderBottomWidth: 0.4, borderBottomColor: '#2D4263' } },
      h(Text, { style: [s.h3, { fontSize: 13, color: C.white, marginBottom: 3 }] }, p.title),
      h(Text, { style: [s.body, { color: C.mutedOnNavy, fontSize: 8.5 }] }, p.detail)))
}

export function planPage(r: SeoReportData) {
  const n = r.narrative
  return pageOf(NAVY_SHELL, n.planCloser || "We don't touch what already wins. If it ain't broke, don't fix it.", [
    heading(NAVY_SHELL, 'The plan', ['IN THE RIGHT ORDER.', "THAT'S THE WHOLE TRICK."]),
    h(Text, { style: [s.body, { color: '#C9D2E0', width: 400, marginBottom: 18, fontSize: 10 }] }, n.planIntro),
    h(View, null,
      h(View, { style: { position: 'absolute', left: 91, top: 6, bottom: 20, width: 1.4, backgroundColor: C.gold } }),
      ...n.plan.map(step)),
  ])
}

const workBoxes = (r: SeoReportData): string[][] => [
  ['MONTH-TO-MONTH', "No long-term contract. If we don't move your rankings, you leave."],
  ['NO FAIRY TALES', 'Anyone who guarantees you #1 on Google is lying. We guarantee the work and full visibility into it.'],
  ['NOTHING THAT RISKS YOU', r.narrative.riskNote || 'No bought links, no directory blasts, no fake reviews.'],
  ['WHAT WE NEED FROM YOU', r.narrative.needs || 'Manager access to your Google profile, a login to your website and a 30-minute kickoff.'],
]

export function trackingPage(r: SeoReportData) {
  const col = (w: number, t: string, head = false) => h(Text, { style: head ? [s.label, { width: w }] : [s.body, { width: w, color: C.navy, fontSize: 8.5 }] }, t)
  const rows = r.narrative.tracking.map((t, i) => h(View, { key: i, style: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 0.4, borderBottomColor: C.border }, wrap: false },
    col(170, t.what), col(170, t.today), col(120, t.target)))
  return pageOf(PALE_SHELL, 'Targets are what we are working toward, not promises. Pages and authority take months to build.', [
    heading(PALE_SHELL, "How you'll know it's working", ['A CHART,', 'NOT A REPORT.']),
    h(Text, { style: [s.body, { color: C.mutedOnPale, width: 420, marginBottom: 14, fontSize: 10 }] }, 'A ranking check for every search that books work. Traffic tells you little. Rankings that fill the schedule tell you everything.'),
    h(View, { style: { flexDirection: 'row', paddingBottom: 5, borderBottomWidth: 0.8, borderBottomColor: C.border } }, col(170, 'WHAT WE TRACK', true), col(170, 'TODAY', true), col(120, 'TARGET', true)),
    ...rows,
    h(View, { style: { flexDirection: 'row', gap: 10, marginTop: 22 } },
      ...workBoxes(r).map(([t, d]) => h(View, { key: t, style: { flex: 1, backgroundColor: C.white, borderWidth: 0.6, borderColor: C.border, padding: 11 } },
        h(Text, { style: [s.label, { marginBottom: 4 }] }, t), h(Text, { style: [s.body, { color: C.mutedOnPale, fontSize: 8 }] }, d)))),
  ])
}

const PROOF: Array<[string, string, string]> = [
  ['JOANNA VARGAS · SKINCARE', '433%', 'Return on ad spend, 133% more organic leads, and outranked Sephora and Estée Lauder.'],
  ['KNOCKOUT COLLISION · LOCAL', '100+', 'Keywords at #1 on Google, ahead of every local competitor. #1 on the map for its name.'],
  ['ALBORZI SMILES · HEALTHCARE', '43', 'Keywords on Google page one. 114% more users, 282% more page views.'],
  ['AOP CONSULTANCY · SEO', '46.5K', 'Monthly organic sessions. 2,110 phone inquiries in three months.'],
  ['CODISTE · AI AND SOFTWARE', 'ChatGPT', 'Now names Codiste among the best shops to work for.'],
  ['ABILITY SCHOOL NJ · EDUCATION', '921%', 'Increase in new users from SEO, with 997% session growth.'],
]

export function proofPage() {
  return pageOf(NAVY_SHELL, 'Source: Exchange Four client results.', [
    heading(NAVY_SHELL, 'Proof', ["WE'VE BEATEN SEPHORA", "AND ESTÉE LAUDER."]),
    h(Text, { style: [s.body, { color: '#C9D2E0', marginBottom: 16, fontSize: 10 }] }, 'Anyone can write a case study. These are clients, with names.'),
    h(View, { style: { flexDirection: 'row', flexWrap: 'wrap' } },
      ...PROOF.map(([who, big, text]) => h(View, { key: who, style: { width: '33.33%', padding: 12, borderWidth: 0.4, borderColor: '#2D4263' }, wrap: false },
        h(Text, { style: [s.label, { marginBottom: 6, fontSize: 6 }] }, who),
        h(Text, { style: [s.h1, { fontSize: 30, color: C.gold }] }, big),
        h(Text, { style: [s.body, { color: '#C9D2E0', fontSize: 8, marginTop: 4 }] }, text)))),
    h(Text, { style: [s.body, { color: C.white, fontStyle: 'italic', marginTop: 20, fontSize: 10.5 }] }, '"Our website traffic grew by over 900% in less than a year. Exchange Four didn\'t just deliver results, they changed how we think about digital."'),
    h(Text, { style: [s.label, { marginTop: 6 }] }, 'ABILITY SCHOOL NJ'),
  ])
}

export function nextPage(r: SeoReportData) {
  const city = (r.city || 'your area').split(',')[0].toUpperCase()
  const name = (r.businessName || 'your name').toUpperCase()
  const cta = (t: string, d: string) => h(View, { key: t, style: { flex: 1, borderWidth: 0.6, borderColor: '#2D4263', padding: 12 } },
    h(Text, { style: [s.label, { marginBottom: 4 }] }, t), h(Text, { style: [s.body, { color: '#C9D2E0', fontSize: 8.5 }] }, d))
  return pageOf(PALE_SHELL, `Prepared ${stamp(r.generatedAt)} for ${r.businessName || r.domain}. All data collected with OpenSEO. Rankings change daily; nothing here guarantees a future position.`, [
    heading(PALE_SHELL, 'Next step', [`LET'S MAKE ${city}`, `KNOW ${name}.`]),
    h(Text, { style: [s.body, { color: C.mutedOnPale, width: 420, marginBottom: 20, fontSize: 10 }] }, "We'll walk you through the rankings and the fixes, show you exactly where customers are choosing someone else, and answer anything. If it makes sense, we start the same week."),
    h(View, { style: { flexDirection: 'row', gap: 10, backgroundColor: C.navy, padding: 14 } },
      cta('REPLY', 'Just hit reply. A real person reads it.'), cta('BOOK', 'Ask for a call time and we will send it over.'), cta('VISIT', 'exchangefour.com')),
  ])
}
