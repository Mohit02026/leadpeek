import { Star } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// T3 — auto-scrolling seamless horizontal ticker (duplicated list, CSS
// keyframe translate loop; frozen under prefers-reduced-motion via the
// motion-safe: Tailwind variant so it degrades to a static row).
export default function MarqueeTicker({ items, palette: p, title = 'What Customers Say', id }: Props) {
  if (items.length === 0) return null
  const doubled = [...items, ...items]
  return (
    <section id={id} className="py-20" style={{ background: `${p.text}05`, borderTop: `1px solid ${p.surfaceBorder}`, borderBottom: `1px solid ${p.surfaceBorder}` }}>
      <div className="max-w-6xl mx-auto px-6 mb-10">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center">{title}</h2>
      </div>
      <div className="overflow-hidden relative" style={{ maskImage: 'linear-gradient(90deg, transparent, black 8%, black 92%, transparent)' }}>
        <div className="flex gap-5 motion-safe:animate-[marquee_32s_linear_infinite] w-max">
          {doubled.map((t, i) => (
            <div key={i} className="rounded-2xl p-5 border flex-shrink-0" style={{ background: p.surface, borderColor: p.surfaceBorder, width: 300 }}>
              <div className="flex gap-0.5 mb-3">{[...Array(5)].map((_, j) => <Star key={j} size={12} fill={p.accent} color={p.accent} />)}</div>
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm leading-relaxed italic">{t}</p>
            </div>
          ))}
        </div>
      </div>
      <style>{`@keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }`}</style>
    </section>
  )
}
