import type { FaqItem, SectionPalette } from '../types'

interface Props {
  items: FaqItem[]
  palette: SectionPalette
  title?: string
  id?: string
}

// F3 — questions split across 2 columns side by side.
export default function TwoColumnSplit({ items, palette: p, title = 'Common Questions', id }: Props) {
  if (items.length === 0) return null
  const mid = Math.ceil(items.length / 2)
  const left = items.slice(0, mid)
  const right = items.slice(mid)
  const Column = ({ list }: { list: FaqItem[] }) => (
    <div className="space-y-6">
      {list.map((f, i) => (
        <div key={i}>
          <p style={{ color: p.accent, fontFamily: p.bodyFont }} className="font-semibold text-sm mb-1.5">{f.q}</p>
          <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed">{f.a}</p>
        </div>
      ))}
    </div>
  )
  return (
    <section id={id} className="py-24 px-6">
      <div className="max-w-4xl mx-auto">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-14">{title}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
          <Column list={left} />
          <Column list={right} />
        </div>
      </div>
    </section>
  )
}
