import { Page, Svg, Rect, Circle, Defs, LinearGradient, Stop, Text, View } from '@react-pdf/renderer'
import type { SeoReportData } from '../../lib/seoReport'
import { C, h, s, heading, pageOf, pill, NAVY_SHELL, PALE_SHELL } from './theme'

const fmt = (n: number) => n.toLocaleString('en-US')
const dateOf = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()

function logo() {
  return h(View, { style: { flexDirection: 'row', alignItems: 'center', marginBottom: 70 } },
    h(Svg, { width: 26, height: 22, viewBox: '0 0 26 22' },
      h(Rect, { x: 0, y: 12, width: 5, height: 10, fill: '#3E6FB5' }), h(Rect, { x: 7, y: 6, width: 5, height: 16, fill: '#3E6FB5' }),
      h(Rect, { x: 14, y: 0, width: 5, height: 22, fill: C.gold })),
    h(View, { style: { marginLeft: 8 } },
      h(Text, { style: { color: C.white, fontFamily: 'Lato', fontWeight: 700, fontSize: 9, letterSpacing: 1.2 } }, 'EXCHANGE'),
      h(Text, { style: { color: C.gold, fontFamily: 'Lato', fontWeight: 700, fontSize: 9, letterSpacing: 1.2 } }, 'FOUR')))
}

function rings() {
  return h(Svg, { fixed: true, style: { position: 'absolute', top: 0, left: 0 }, width: 612, height: 792, viewBox: '0 0 612 792' },
    h(Defs, null, h(LinearGradient, { id: 'glow', x1: 1, y1: 0.2, x2: 0.2, y2: 0.8 },
      h(Stop, { offset: '0%', stopColor: '#15335C' }), h(Stop, { offset: '100%', stopColor: C.navy }))),
    h(Rect, { x: 0, y: 0, width: 612, height: 792, fill: 'url(#glow)' }),
    ...[165, 118, 70].map(r => h(Circle, { key: r, cx: 520, cy: 330, r, fill: 'none', stroke: '#8B7440', strokeWidth: 0.7 })),
    h(Circle, { cx: 520, cy: 330, r: 9, fill: '#EFE6D2' }))
}

export function coverPage(r: SeoReportData) {
  const n = r.narrative
  const who = (r.businessName || r.domain).toUpperCase()
  return h(Page, { size: 'LETTER', style: [s.page, { backgroundColor: C.navy, color: C.white }] },
    rings(), logo(),
    h(Text, { style: [s.kicker, { fontSize: 7.5 }] }, `PREPARED FOR ${who}  ·  ${dateOf(r.generatedAt)}`),
    ...n.coverLines.map((l, i) => h(Text, { key: i, style: [s.h1, { fontSize: 44, color: C.white }] }, l)),
    h(Text, { style: [s.h1, { fontSize: 44, color: C.gold, marginBottom: 20, width: 340 }] }, n.coverGold),
    h(Text, { style: [s.body, { color: '#C9D2E0', width: 320, fontSize: 10.5, lineHeight: 1.5, marginBottom: 20 }] }, n.intro),
    h(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } },
      ...n.chips.map(c => h(View, { key: c, style: { borderWidth: 0.7, borderColor: '#4A6389', borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 } },
        h(Text, { style: { fontFamily: 'Lato', fontWeight: 700, fontSize: 6.5, letterSpacing: 1.1, color: '#C9D2E0' } }, c)))),
    h(View, { style: [s.footer, { borderTopColor: '#2D4263' }] },
      h(Text, { style: [s.footerText, { color: C.mutedOnNavy }] }, `Your SEO search plan · Prepared by Exchange Four · exchangefour.com`),
      h(Text, { style: [s.footerText, { color: C.mutedOnNavy }] }, 'Exchange Four · 1')))
}

function statBlock(st: SeoReportData['narrative']['stats'][number], i: number) {
  return h(View, { key: i, style: { flex: 1, padding: 12, borderLeftWidth: i ? 0.6 : 0, borderLeftColor: C.border } },
    h(Text, { style: [s.h1, { fontSize: 34, color: st.tone === 'bad' ? C.red : C.navy }] }, st.value),
    h(Text, { style: [s.h3, { fontSize: 11, marginVertical: 4 }] }, st.label),
    h(Text, { style: [s.body, { color: C.mutedOnPale, fontSize: 8 }] }, st.text))
}

function box(title: string, text: string) {
  return h(View, { style: { flex: 1, backgroundColor: C.white, borderWidth: 0.6, borderColor: C.border, padding: 12 } },
    h(Text, { style: [s.h3, { fontSize: 13, marginBottom: 5, color: C.navy }] }, title),
    h(Text, { style: [s.body, { color: C.mutedOnPale, fontSize: 8.5 }] }, text))
}

export function shortPage(r: SeoReportData) {
  const n = r.narrative
  const src = `Source: Google search results, backlinks, Google Business Profile and a crawl of ${r.domain} via OpenSEO, ${new Date(r.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.`
  return pageOf(PALE_SHELL, src, [
    heading(PALE_SHELL, 'The short version', n.shortHeadline),
    h(View, { style: { flexDirection: 'row', backgroundColor: C.pale, borderWidth: 0.6, borderColor: C.border, marginBottom: 14 } }, ...n.stats.map(statBlock)),
    h(View, { style: { backgroundColor: C.navy, padding: 16, marginBottom: 14 } },
      h(Text, { style: [s.label, { color: '#B9C4D6', marginBottom: 6 }] }, 'FIX THIS TODAY'),
      h(Text, { style: [s.h3, { color: C.white, fontSize: 14, marginBottom: 6 }] }, n.fixToday.title),
      h(Text, { style: [s.body, { color: C.mutedOnNavy }] }, n.fixToday.text)),
    h(View, { style: { flexDirection: 'row', gap: 12 } }, box("WHAT'S WORKING", n.working), box("WHAT'S NOT", n.notWorking)),
  ])
}

function keywordRow(k: SeoReportData['keywords'][number], hasName: boolean, i: number) {
  const mapPill = !hasName ? h(Text, { style: { color: C.mutedOnNavy, fontSize: 8 } }, '—')
    : k.mapPosition !== null && k.mapPosition <= 3 ? pill(`#${k.mapPosition}`, 'good') : pill('NOT IN TOP 3', 'bad')
  const site = k.organicRank === null ? pill('NOT RANKED', 'bad') : pill(`#${k.organicRank}`, k.organicRank <= 3 ? 'good' : 'mid')
  const cell = (w: number, ...kids: unknown[]) => h(View, { style: { width: w, paddingRight: 6 } }, ...(kids as never[]))
  return h(View, { key: i, style: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: '#2D4263' }, wrap: false },
    cell(125, h(Text, { style: [s.h3, { fontSize: 10, color: C.white }] }, k.keyword)),
    cell(50, h(Text, { style: { color: C.white, fontSize: 9, fontFamily: 'Lato', fontWeight: 700 } }, k.volume !== null ? fmt(k.volume) : '—')),
    cell(72, mapPill), cell(84, site),
    cell(160, h(Text, { style: [s.body, { color: '#C9D2E0', fontSize: 8 }] }, k.winners.length ? k.winners.join(', ') : '—')))
}

function rankedBlock(r: SeoReportData) {
  return h(View, { style: { marginTop: 22 } },
    h(Text, { style: [s.label, { marginBottom: 8 }] }, 'WHAT YOU ALREADY RANK FOR'),
    ...r.ranked.map((k, i) => h(View, { key: i, style: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: '#2D4263' }, wrap: false },
      h(Text, { style: [s.h3, { fontSize: 10, color: C.white, width: 250 }] }, k.keyword),
      h(Text, { style: { color: C.mutedOnNavy, fontSize: 8.5, width: 90 } }, `${fmt(k.volume)} / month`),
      pill(`#${k.rank}`, k.rank <= 3 ? 'good' : k.rank <= 10 ? 'mid' : 'bad'))))
}

export function standPage(r: SeoReportData) {
  const n = r.narrative
  const head = (w: number, t: string) => h(Text, { key: t, style: [s.label, { width: w, fontSize: 6.5 }] }, t)
  return pageOf(NAVY_SHELL, `Source: Google search results via OpenSEO, ${new Date(r.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Google desktop, ${r.city || 'US'} location, top 20. "Not ranked" means not in the results returned. A snapshot; positions move daily.`, [
    heading(NAVY_SHELL, 'Where you stand today', n.standHeadline),
    h(View, { style: { flexDirection: 'row', paddingBottom: 6, borderBottomWidth: 0.8, borderBottomColor: '#2D4263' } },
      head(125, 'SEARCH'), head(50, 'MONTHLY'), head(72, 'MAP PACK'), head(84, 'YOUR WEBSITE'), head(160, 'WHO WINS INSTEAD')),
    ...r.keywords.map((k, i) => keywordRow(k, !!r.businessName, i)),
    h(View, { style: { backgroundColor: C.blue, padding: 14, marginTop: 18 } },
      h(Text, { style: { color: C.white, fontFamily: 'Barlow', fontWeight: 600, fontSize: 13, lineHeight: 1.3 } }, n.standCallout)),
    r.ranked.length ? rankedBlock(r) : null,
  ].filter(Boolean) as never[])
}

function bar(label: string, count: number, max: number) {
  return h(View, { key: label, style: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 } },
    h(Text, { style: [s.body, { width: 28, fontWeight: 700, color: C.navy }] }, label),
    h(View, { style: { flex: 1, height: 9, backgroundColor: '#E4DADA', marginRight: 8 } },
      h(View, { style: { width: `${max ? Math.max(2, (count / max) * 100) : 0}%`, height: 9, backgroundColor: label === '1★' ? C.red : C.gold } })),
    h(Text, { style: [s.body, { width: 30, textAlign: 'right', color: C.mutedOnPale }] }, String(count)))
}

function fact(label: string, value: string) {
  return h(View, { key: label, style: { marginBottom: 7 } },
    h(Text, { style: s.label }, label), h(Text, { style: [s.body, { color: C.navy }] }, value || '—'))
}

export function profilePage(r: SeoReportData) {
  const p = r.profile
  if (!p) return null
  const max = Math.max(1, ...Object.values(p.breakdown))
  return pageOf(PALE_SHELL, `Source: Google Business Profile via OpenSEO, ${new Date(r.generatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.`, [
    heading(PALE_SHELL, 'Your Google profile', [`${fmt(p.reviews ?? 0)} REVIEWS.`, 'MAKE EACH ONE COUNT.']),
    h(Text, { style: [s.body, { color: C.mutedOnPale, width: 400, marginBottom: 16 }] }, `${p.title} is ${p.claimed ? 'claimed' : 'not claimed'} on Google, rated ${p.rating?.toFixed(1) ?? '—'} stars. The map runs on proximity, categories and reviews.`),
    h(View, { style: { flexDirection: 'row', gap: 14 } },
      h(View, { style: { flex: 1, backgroundColor: C.white, borderWidth: 0.6, borderColor: C.border, padding: 14 } },
        h(Text, { style: [s.label, { marginBottom: 10 }] }, 'REVIEWS BY RATING'),
        ...[5, 4, 3, 2, 1].map(star => bar(`${star}★`, p.breakdown[star] ?? 0, max))),
      h(View, { style: { flex: 1, backgroundColor: C.white, borderWidth: 0.6, borderColor: C.border, padding: 14 } },
        fact('CATEGORIES', p.categories.join(', ')), fact('ADDRESS', p.address), fact('PHONE ON GOOGLE', p.phone), fact('WEBSITE ON GOOGLE', p.website.length > 44 ? `${p.website.slice(0, 43)}…` : p.website))),
    h(View, { style: { backgroundColor: C.navy, padding: 14, marginTop: 14 } },
      h(Text, { style: [s.label, { color: '#B9C4D6', marginBottom: 5 }] }, "WHAT WE'D DO"),
      h(Text, { style: [s.body, { color: C.mutedOnNavy }] }, r.narrative.profileAdvice || 'Give the profile the full category set for what you offer. Match the phone and address to your website exactly. Add photos and posts weekly. Ask for a review after every job and reply to every one-star.')),
  ])
}
