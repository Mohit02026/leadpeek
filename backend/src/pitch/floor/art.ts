// Drawn hero art, made only of path, rect and circle. Neutral shapes that say
// nothing about the trade, so they cannot misstate what the business does.

const r1 = (n: number): number => Math.round(n * 10) / 10

// Short radial ticks on a circle, deterministic.
function ticks(cx: number, cy: number, from: number, to: number, count: number): string {
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count - Math.PI / 2
    out.push(`M${r1(cx + from * Math.cos(a))} ${r1(cy + from * Math.sin(a))}L${r1(cx + to * Math.cos(a))} ${r1(cy + to * Math.sin(a))}`)
  }
  return out.join('')
}

const d = (i: number): string => `class="d" pathLength="1" style="--i:${i}"`
const df = (i: number): string => `class="d fine" pathLength="1" style="--i:${i}"`

// Type-led pages: a framed dial with a rule block under it.
export function dialArt(): string {
  return `<svg viewBox="0 0 360 440" role="img" aria-label="Line drawing of a framed dial with tick marks">
<rect ${d(0)} x="20" y="20" width="320" height="400" rx="10"/>
<rect ${df(1)} x="40" y="40" width="280" height="360" rx="4"/>
<circle ${d(2)} cx="180" cy="190" r="112"/>
<circle ${df(3)} cx="180" cy="190" r="84"/>
<path ${df(4)} d="${ticks(180, 190, 112, 128, 36)}"/>
<path ${d(5)} d="M180 190L248 128"/>
<circle class="on" cx="180" cy="190" r="10"/>
<path ${df(6)} d="M72 350h216M72 372h136"/>
<rect ${d(7)} x="72" y="326" width="44" height="12" rx="2"/>
</svg>`
}

// Minimal pages: a small ring with a rule under it.
export function markArt(): string {
  return `<svg viewBox="0 0 200 200" role="img" aria-label="Line drawing of a ring above a rule">
<circle ${d(0)} cx="100" cy="86" r="62"/>
<circle ${df(1)} cx="100" cy="86" r="42"/>
<circle class="on" cx="100" cy="86" r="8"/>
<path ${d(2)} d="M28 170h144"/>
<rect ${df(3)} x="28" y="182" width="64" height="6" rx="2"/>
</svg>`
}
