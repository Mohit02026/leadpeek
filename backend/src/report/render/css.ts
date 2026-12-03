import { fontCss } from './fonts'
import { AUDIT_PAGE_CSS } from './pages/pAudit'

// Theme tokens copied from services/pdf/theme.ts (v0) so the new renderer does not
// import react-pdf. The values equal v0's C object; the rest are read from the Spec.
const TOKENS = `
:root{
  --navy:#0B1F3A;--navy2:#12294A;--navy3:#1A2F52;--pale:#F1E8E8;--white:#FFFFFF;
  --gold:#BC8F3D;--gold-on-pale:#A67C2A;--gold-bright:#DDB863;
  --red:#B3281F;--coral:#FF7B7B;--green:#1E7A5C;--blue:#1D4E8F;
  --muted-navy:#9AA8BD;--muted-pale:#5B6677;--border:#D8CDCD;--rule-navy:#2D4263;
  --mint:#7FE0B8;--pink:#F2A3A3;--sand:#E8C16A;
}`

const BASE = `
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff}
body{font-family:'Lato',Arial,sans-serif;font-size:9pt;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:612pt 792pt;margin:0}
.page{position:relative;width:612pt;height:792pt;overflow:hidden;break-after:page;page-break-after:always}
.page:last-child{break-after:auto;page-break-after:auto}
.navy{background:var(--navy);color:#fff}
.pale{background:var(--pale);color:var(--navy)}
.content{position:absolute;left:50pt;right:50pt;top:44pt;bottom:70pt}
p{margin:0}
.wrap{overflow-wrap:anywhere;hyphens:none}
.foot{position:absolute;left:50pt;right:50pt;bottom:24pt;display:flex;justify-content:space-between;gap:24pt;border-top:.75pt solid;padding-top:7pt;font-size:6.9pt;line-height:1.5}
.foot .src{max-width:388pt;overflow-wrap:anywhere}
.foot .pn{white-space:nowrap}
.navy .foot{border-color:var(--rule-navy);color:#7E8CA3}
.pale .foot{border-color:var(--border);color:#6B7280}
.eyebrow{font-weight:700;font-size:7.3pt;letter-spacing:2.9pt;text-transform:uppercase;color:var(--gold-on-pale);margin:2pt 0 15pt}
.navy .eyebrow{color:var(--gold)}
.h1{font-family:'Barlow Condensed',sans-serif;font-weight:800;font-size:37.5pt;line-height:.92;text-transform:uppercase;margin:0 0 15pt;text-wrap:balance;overflow-wrap:anywhere}
.h1-long{font-size:31pt}
.cover-body .h1 span{display:block}
.h1 .gold{color:var(--gold)}
.navy .h1{color:var(--pale)}
.lead{font-size:11.7pt;line-height:1.45;color:var(--muted-pale);margin:0 0 17pt;max-width:424pt}
.navy .lead{color:var(--muted-navy)}
.label{font-weight:700;font-size:6.5pt;letter-spacing:2.4pt;text-transform:uppercase;color:var(--gold-on-pale)}
.navy .label{color:var(--gold)}
.t3{font-family:'Barlow Condensed',sans-serif;font-weight:700;text-transform:uppercase;line-height:1.05;overflow-wrap:anywhere}
.body{font-size:9.2pt;line-height:1.5;color:var(--muted-pale);overflow-wrap:anywhere}
.navy .body{color:var(--muted-navy)}
.box{background:#fff;border:.75pt solid var(--border);padding:16pt 17pt 17pt}
.box .t3{font-size:16pt;color:var(--navy);margin-bottom:7pt}
.box .body{font-size:8.9pt}
.box.big .body{font-size:9.9pt}
.panel{background:var(--navy);color:#fff;padding:18pt 20pt 19pt}
.navy .panel,.navy .card{background:var(--navy2)}
.cols2{display:grid;grid-template-columns:1fr 1fr;gap:12pt}
.pill{display:inline-block;font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:8.6pt;line-height:1.05;text-transform:uppercase;text-align:center;border-radius:9pt;padding:3.5pt 8pt;min-width:25pt;white-space:nowrap}
.pill.long{white-space:normal;width:44pt;border-radius:12pt;padding:4pt 4pt;font-size:8.4pt}
.pill.good{background:#14523F;color:var(--mint)}
.pill.mid{background:#5E4A1E;color:var(--sand)}
.pill.bad{background:#4A2331;color:var(--pink)}
.notice{padding:14pt 16pt;border-left:3pt solid var(--gold);margin:6pt 0 14pt}
.notice .label{display:block;margin-bottom:5pt}
.notice p{font-size:9pt;line-height:1.5}
.pale .notice{background:#fff;border-top:.75pt solid var(--border);border-right:.75pt solid var(--border);border-bottom:.75pt solid var(--border);color:var(--navy)}
.navy .notice{background:var(--navy2);color:#C9D2E0}
.hide-empty:empty{display:none}
`

const COVER = `
.rings{position:absolute;left:0;top:0;width:612pt;height:792pt}
.logo{display:flex;align-items:center;gap:8pt;height:32pt}
.logo svg{display:block}
.logo .wm{font-weight:700;font-size:10.5pt;letter-spacing:.9pt;line-height:1.12;color:#fff;border-left:.75pt solid #3C5276;padding-left:8pt}
.logo .wm b{display:block;color:var(--gold);font-weight:700}
.cover-top{position:absolute;left:50pt;top:44pt}
.cover-body{position:absolute;left:50pt;width:490pt}
.cover-body .eyebrow{margin:0 0 16pt;font-size:7.5pt;letter-spacing:2.9pt}
.cover-body .h1{font-size:62pt;line-height:.98;margin:0 0 20pt;letter-spacing:.2pt;max-width:440pt}
.cover-intro{font-size:11.9pt;line-height:1.53;color:#C9D2E0;max-width:374pt;margin:0 0 22pt}
.chips{display:flex;flex-wrap:wrap;gap:6pt}
.chip{border:.75pt solid #4A6389;border-radius:12pt;padding:4.6pt 9pt;font-weight:700;font-size:6.3pt;letter-spacing:1.15pt;text-transform:uppercase;color:#C9D2E0;white-space:nowrap}
.next-body .h1{font-size:56pt;line-height:.98;margin:0 0 18pt;max-width:none}
.next-body .cover-intro{max-width:374pt;margin-bottom:22pt}
.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:12pt;margin-top:4pt}
.cover .foot{border-color:#8794A9;color:#4D5E7C}
.cover.last .foot{border-top-width:1.6pt}
.trio .it{border-top:1.5pt solid var(--gold);padding-top:8pt}
.trio .t3{font-size:13.5pt;color:#fff;margin-bottom:3pt}
.trio .body{font-size:8.5pt}
`

const SHORT = `
.stats{display:grid;grid-template-columns:repeat(3,1fr);border:.75pt solid var(--border);margin-bottom:18pt}
.stat{padding:15pt 22pt 17pt 15pt}
.stat+.stat{border-left:.75pt solid var(--border)}
.stat .num{font-family:'Barlow Condensed',sans-serif;font-weight:800;font-size:49pt;line-height:1;color:var(--navy);margin-bottom:5pt;white-space:nowrap}
.stat .num.bad{color:var(--red)}
.stat .num.mute{color:#9A9AA6}
.stat .t3{font-size:13.6pt;letter-spacing:.35pt;color:var(--navy);margin-bottom:6pt}
.stat .body{font-size:8.2pt}
.stats-note{margin:-8pt 0 14pt;font-size:8pt}
.fix{margin-bottom:20pt;min-height:136pt;padding:20pt 21pt}
.fix .label{color:#B9C4D6;font-size:7.5pt;letter-spacing:3.2pt;display:block;margin-bottom:9pt}
.fix .ft{font-weight:700;font-size:14pt;line-height:1.25;color:#fff;margin-bottom:9pt}
.fix .body{color:var(--muted-navy);font-size:10pt}
`

const STAND = `
.two{display:flex;gap:14pt;align-items:flex-start}
.two .l{width:150pt;flex:none}
.two .r{flex:1;min-width:0}
.tl-label{height:27pt;margin-bottom:2pt;display:flex;align-items:flex-start;line-height:1.55;font-size:7.3pt;letter-spacing:3.1pt}
.th{display:flex;align-items:flex-end;padding:0 0 5pt;border-bottom:1.1pt solid var(--rule-navy);font-weight:700;font-size:6.9pt;letter-spacing:1.9pt;text-transform:uppercase;color:var(--gold)}
.tr{display:flex;align-items:center;border-bottom:.6pt solid var(--rule-navy)}
.l.d1 .tr{min-height:33.5pt}.l.d2 .tr{min-height:26pt}.l.d3 .tr{min-height:14pt}
.tr .nm{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:10pt;line-height:1.1;text-transform:uppercase;color:#fff;overflow-wrap:anywhere}
.cc1 .nm{font-size:10.8pt}
.tr .sub{font-size:7.3pt;color:var(--muted-navy);overflow-wrap:anywhere}
.tr .wins{font-size:7.9pt;line-height:1.4;color:#C9D2E0;overflow-wrap:anywhere}
.d3 .tr .nm,.d3 .tr .sub,.d3 .tr .wins{font-size:6.6pt}
.d3 .sub{display:inline;margin-left:4pt}
.cc1{width:112pt;flex:none;padding-right:6pt}.cc2{width:52pt;flex:none;text-align:center}.cc3{width:52pt;flex:none;text-align:center}.cc4{flex:1;min-width:0;padding-left:10pt}
.lc1{flex:1;min-width:0;padding-right:4pt}.lc2{width:40pt;flex:none;text-align:center}
.tr.pad{padding:5.5pt 0}
.tr.none{padding:9pt 0}
.callout{background:var(--blue);padding:17pt 20pt 18pt;margin-top:18pt;font-family:'Barlow Condensed',sans-serif;font-weight:600;font-size:13.2pt;line-height:1.3;color:#fff;overflow-wrap:anywhere}
`

const GRIDS = `
.grids{display:grid;gap:16pt 14pt;margin-bottom:12pt}
.gcol .gt{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:12.5pt;text-transform:uppercase;color:#fff;margin-bottom:6pt;overflow-wrap:anywhere}
.g5{display:grid;grid-template-columns:repeat(5,1fr);gap:3pt}
.gc{aspect-ratio:1/1;border-radius:3pt;display:flex;align-items:center;justify-content:center;font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:11pt;color:#1B2A41}
.gc.r1{background:#2E8B66;color:#fff}.gc.r3{background:#7DDDB8}.gc.r4{background:#DDB863}
.gc.off{background:#1A2E4F;color:#566887;font-family:'Lato',sans-serif;font-weight:700;font-size:5.3pt;letter-spacing:.2pt}
.gc.nil{background:#22385C;color:#566887}
.gc.ctr{box-shadow:0 0 0 1.4pt #0B1F3A,0 0 0 2.6pt var(--gold-bright)}
.gcap{font-size:7.8pt;line-height:1.45;color:#C9D2E0;margin-top:7pt;overflow-wrap:anywhere}
.gcap b{color:var(--gold-bright);font-weight:700}
.legend{display:flex;flex-wrap:wrap;gap:16pt;align-items:center;margin:10pt 0 16pt;font-size:8pt;color:#C9D2E0}
.legend i{display:inline-block;width:11pt;height:11pt;border-radius:2.5pt;vertical-align:-2.5pt;margin-right:5pt}
.closing{font-size:9.4pt;line-height:1.55;color:#C9D2E0}
`

const NAMES = `
.cards3{display:grid;grid-template-columns:repeat(3,1fr);gap:14pt;margin-bottom:16pt}
.card2{background:#fff;border:.75pt solid var(--border);padding:16pt 17pt 17pt;min-height:150pt}
.card2 .label{display:block;font-size:6.1pt;letter-spacing:1.9pt;margin-bottom:8pt}
.card2 .t3{font-size:15.5pt;color:var(--navy);margin-bottom:8pt}
.card2 .t3.card-name-long{font-size:12.5pt}
.why{padding:18pt 20pt 20pt}
.why .label{display:block;color:#B9C4D6;font-size:7.3pt;letter-spacing:3pt;margin-bottom:8pt}
.why .t3{font-size:15.2pt;color:#fff;margin-bottom:7pt}
.why .body{color:#B6C1D3;font-size:9.2pt}
`

const BARS = `
.blabel{font-weight:700;font-size:7.3pt;letter-spacing:2.9pt;text-transform:uppercase;color:var(--gold-on-pale);margin:6pt 0 7pt;line-height:1.5}
.navy .blabel{color:var(--gold)}
.brow{display:flex;align-items:center;min-height:15pt;margin-bottom:2.6pt}
.brow .bl{width:132pt;flex:none;font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:9.6pt;line-height:1.05;text-transform:uppercase;color:var(--navy);padding-right:6pt;overflow-wrap:anywhere}
.brow .bl.you{color:var(--red)}
.navy .brow .bl{color:#fff}
.brow .bt{flex:1;position:relative;height:11pt}
.brow .bar{position:absolute;left:0;top:0;height:11pt;background:#B39B9E}
.brow .bar.you{background:var(--red)}
.brow .bar.hou{background:#E0524F}.brow .bar.oth{background:#5B7DB8}
.brow .bv{position:absolute;top:50%;transform:translateY(-50%);font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:12.4pt;line-height:1;white-space:nowrap;color:var(--navy)}
.navy .brow .bv{color:#fff}
.chart{margin-bottom:12pt}
.chart.lg .brow{min-height:18pt;margin-bottom:2.6pt}
.chart.lg .bl{width:167pt;font-size:10.9pt}
.chart.lg .bt,.chart.lg .bar{height:13pt}
.chart.lg .bv{font-size:13.5pt}
.sp{height:6pt}
.bigcards{display:grid;grid-template-columns:1fr 1fr;gap:12pt;margin-bottom:18pt}
.card{background:var(--navy2);padding:14pt 21pt 16pt}
.card .big{font-family:'Barlow Condensed',sans-serif;font-weight:800;font-size:50pt;line-height:.9;margin-bottom:6pt;white-space:nowrap}
.big.gold{color:var(--gold-bright)}.big.coral{color:var(--coral)}.big.mute{color:#8B97AB}.big.mint{color:var(--mint)}
.card .body{color:#B6C1D3;font-size:9.3pt}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16pt;margin-top:28pt}
.pair .t3{font-size:18pt;color:#fff;margin-bottom:8pt}
.pair .body{font-size:10pt}
.bigcards .card{min-height:150pt}
.bigcards .card .big{font-size:64pt}
`

const AI = `
.aig{display:grid;gap:6pt;margin-bottom:18pt;align-items:stretch}
.aih{font-weight:700;font-size:6.9pt;letter-spacing:2.2pt;text-transform:uppercase;color:#9AA8BD;text-align:center;padding-bottom:1pt;overflow-wrap:anywhere}
.aiq{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:10.8pt;line-height:1.12;text-transform:uppercase;color:#fff;align-self:center;padding-right:10pt;overflow-wrap:anywhere}
.aic{border:.75pt solid;border-radius:3pt;padding:9pt 5pt;text-align:center;min-height:54pt;display:flex;flex-direction:column;justify-content:center;gap:4pt;min-width:0}
.aic .v{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:11.5pt;line-height:1;text-transform:uppercase}
.aic .s{font-size:7pt;line-height:1.35;color:#9AA8BD;overflow-wrap:anywhere}
.aic.yes{background:#10353A;border-color:#1E6B57}.aic.yes .v{color:var(--mint)}
.aic.no{background:#2A1C34;border-color:#5A2A45}.aic.no .v{color:var(--pink)}
.aic.na{background:#15294A;border-color:#2D4263}.aic.na .v{color:#9AA8BD}
.aipair{display:grid;grid-template-columns:1fr 1fr;gap:14pt}
.aipair .card{min-height:120pt}
.aipair .gt{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:16pt;text-transform:uppercase;color:var(--gold-bright);margin-bottom:8pt}
.note{font-size:7.2pt;color:#9AA8BD;margin:-10pt 0 14pt}
`

const SITE = `
.dg{display:grid;grid-template-columns:1fr 1fr;border:.75pt solid var(--border);margin-bottom:6pt}
.pr{border-top:.75pt solid var(--border);padding:6pt 0;font-size:9pt}
.pr .pt{color:var(--navy);font-size:11pt;margin-right:6pt}
.dc{padding:15pt 15pt 17pt;border-bottom:.75pt solid var(--border);min-width:0}
.dc:nth-child(odd){border-right:.75pt solid var(--border)}
.dc:nth-last-child(-n+2){border-bottom:0}
.dc .label{display:flex;gap:7pt;align-items:center;font-size:6.4pt;letter-spacing:2pt;margin-bottom:8pt;flex-wrap:wrap}
.dc .t3{font-size:16pt;color:var(--navy);margin-bottom:8pt}
.dc .body{font-size:9pt}
.chipst{font-weight:700;font-size:5.8pt;letter-spacing:1.2pt;border-radius:6pt;padding:2pt 6pt}
.chipst.ok{background:#CFE8DD;color:#14523F}.chipst.na{background:#E7DFD0;color:#7A5A12}
.chipst.warn{background:#F4D6D2;color:#8E1F17}.chipst.crit{background:#B3281F;color:#fff}
.audit{border:.75pt solid var(--border);margin-top:8pt;padding:9pt 13pt 8pt;background:#fff}
.audit .label{display:block;margin-bottom:4pt}
.arow{display:flex;gap:9pt;align-items:baseline;padding:3.6pt 0;border-top:.75pt solid var(--border);font-size:9pt;color:var(--navy)}
.arow .chipst{flex:none;width:46pt;text-align:center}
.arow b{font-weight:700}
.arow .n{margin-left:auto;font-weight:700;white-space:nowrap}
.fix.tight{min-height:0;padding:14pt 20pt 15pt;margin-bottom:12pt}
.box.tight{padding:12pt 15pt 13pt}
.box.tight .t3{font-size:15pt;margin-bottom:5pt}
.arow .cat{flex:none;width:120pt}
.arow .it{flex:1;line-height:1.3;color:var(--muted-pale);font-size:8.6pt}
.audit.top{margin:0 0 12pt;padding:11pt 18pt 5pt;border-left:3.5pt solid var(--red)}
.audit.top .t3{font-size:16pt;color:var(--navy);margin-bottom:2pt}
.audit.top .sub{font-weight:700;font-size:7pt;letter-spacing:1.9pt;text-transform:uppercase;color:var(--gold-on-pale);margin:0 0 6pt}
.audit.top .arow{font-size:10pt;padding:3.6pt 0}
.audit.top .arow .chipst{font-size:6.3pt;width:54pt}
.audit .howfix{font-size:8.2pt;margin-top:4pt;padding-top:5pt;border-top:.75pt solid var(--border);line-height:1.35}
`

const PLAN = `
.tl{margin-top:4pt}
.step{position:relative;display:grid;grid-template-columns:74pt 1fr;column-gap:12pt;padding:8pt 0 8pt 24pt;min-height:59pt;border-bottom:.6pt solid var(--rule-navy)}
.step .nd{position:absolute;left:0;top:11pt;width:11pt;height:11pt;border-radius:50%;border:1.8pt solid var(--gold);background:var(--navy)}
.step .nd.f{background:var(--gold);box-shadow:0 0 0 3pt rgba(188,143,61,.32)}
.step:not(:last-child)::before{content:'';position:absolute;left:4pt;top:22pt;bottom:-11pt;width:2.6pt;background:var(--gold)}
.step .when{font-weight:700;font-size:7.2pt;letter-spacing:1.9pt;text-transform:uppercase;color:var(--gold);padding-top:4pt;overflow-wrap:anywhere}
.step .t3{font-size:16pt;color:#DCE4F2;margin-bottom:3pt}
.step .body{font-size:9pt;color:var(--muted-navy)}
`

const MEASURE = `
.mt{margin-bottom:8pt}
.mh,.mr{display:grid;grid-template-columns:200pt 154pt 1fr;column-gap:6pt}
.mh{font-weight:700;font-size:6.3pt;letter-spacing:1.8pt;text-transform:uppercase;color:var(--gold-on-pale);padding:0 6pt 6pt;border-bottom:1.3pt solid var(--navy)}
.mr>div{padding-right:12pt}
.mr{padding:6.6pt 6pt;border-bottom:.6pt solid var(--border);font-size:9.4pt;line-height:1.4;color:var(--navy);overflow-wrap:anywhere}
.fine{font-size:7.3pt;color:var(--muted-pale);margin:6pt 0 16pt}
.hw{display:grid;grid-template-columns:1fr 1fr;border:.75pt solid var(--border);margin-top:8pt}
.hw .c{padding:15pt 17pt 17pt;border-bottom:.75pt solid var(--border);min-width:0}
.hw .c:nth-child(odd){border-right:.75pt solid var(--border)}
.hw .c:nth-last-child(-n+2){border-bottom:0}
.hw .c:last-child:nth-child(odd){grid-column:1/-1;border-right:0}
.hw .t3{font-size:16pt;color:var(--navy);margin-bottom:7pt}
.hw .body{font-size:9.2pt}
`

const PROOF = `
.cs3{display:grid;grid-template-columns:repeat(3,1fr);gap:9pt;margin-bottom:18pt}
.cs{background:#16294A;border:.75pt solid #25406A;padding:11pt 13pt 12pt}
.cs .label{display:block;font-size:6pt;letter-spacing:1.25pt;color:#AEB9CC;margin-bottom:7pt;overflow-wrap:anywhere}
.cs .st{font-family:'Barlow Condensed',sans-serif;font-weight:800;font-size:41pt;line-height:.86;color:var(--gold-bright);margin-bottom:5pt;overflow-wrap:anywhere}
.cs .body{font-size:8.4pt;line-height:1.5;color:#B6C1D3}
.quote{border-left:2.2pt solid var(--gold);padding:1pt 0 1pt 11pt}
.quote .q{font-family:'Barlow Condensed',sans-serif;font-weight:600;font-size:15.2pt;line-height:1.28;color:#fff;margin-bottom:4pt}
.quote .a{font-size:7.6pt;color:#9AA8BD}
`

// Profiles (page 6) and backlinks (page 7) only: their blocks are spread down the page so the
// bottom is not empty. Every rule is scoped to .fill-6 or .fill-7 so other pages keep their layout.
const FILL = `
.fill{height:100%;display:flex;flex-direction:column;padding-bottom:14pt}
.fill>*+*{margin-top:auto}
.fill-6 .blabel{font-size:8.4pt;margin:0 0 9pt}
.fill-6 .chart.lg .brow{min-height:30pt;margin-bottom:6pt}
.fill-6 .chart.lg .bl{font-size:11.5pt}
.fill-6 .chart.lg .bt,.fill-6 .chart.lg .bar{height:17pt}
.fill-6 .chart.lg .bv{font-size:15pt}
.fill-6 .cols2 .box{padding:24pt 24pt 26pt;min-height:230pt}
.fill-6 .cols2 .box .t3{font-size:19pt;margin-bottom:10pt}
.fill-6 .cols2 .box .body{font-size:10.8pt;line-height:1.6}
.fill-7 .bigcards .card{min-height:270pt;padding:24pt 26pt 26pt}
.fill-7 .bigcards .card .big{font-size:80pt}
.fill-7 .bigcards .card .body{font-size:10.5pt}
.fill-7 .blabel{margin:0 0 9pt}
.fill-7 .chart.lg .brow{min-height:40pt;margin-bottom:6pt}
.fill-7 .chart.lg .bt,.fill-7 .chart.lg .bar{height:18pt}
.fill-7 .chart.lg .bv{font-size:15pt}
.fill-7 .pair .t3{font-size:20pt}
.fill-7 .pair .body{font-size:11pt;line-height:1.6}
`

export function stylesheet(): string {
  return [fontCss(), TOKENS, BASE, COVER, SHORT, STAND, GRIDS, NAMES, BARS, AI, SITE, PLAN, MEASURE, PROOF, AUDIT_PAGE_CSS, FILL].join('\n')
}
