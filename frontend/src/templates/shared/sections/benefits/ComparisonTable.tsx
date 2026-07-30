import { Check, X } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  businessName: string
  title?: string
  id?: string
}

// B3 — "Us" vs "Typical Provider" comparison table built from real benefit copy.
export default function ComparisonTable({ items, palette: p, businessName, title, id }: Props) {
  if (items.length === 0) return null
  return (
    <section id={id} className="py-20 px-6" style={{ background: `${p.accent}0d`, borderTop: `${p.surfaceBorder} 1px solid`, borderBottom: `${p.surfaceBorder} 1px solid` }}>
      <div className="max-w-3xl mx-auto">
        {title && <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold text-center mb-10">{title}</h2>}
        <div className="rounded-2xl border overflow-hidden" style={{ borderColor: p.surfaceBorder }}>
          <div className="grid grid-cols-[1fr,auto,auto]" style={{ background: p.surface }}>
            <div className="p-4" />
            <div className="p-4 text-center min-w-[110px]">
              <p style={{ fontFamily: p.displayFont, color: p.accent }} className="text-sm font-bold truncate max-w-[110px]">{businessName}</p>
            </div>
            <div className="p-4 text-center min-w-[110px]">
              <p style={{ color: p.textMuted, fontFamily: p.bodyFont }} className="text-sm font-medium">Typical Provider</p>
            </div>
          </div>
          {items.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr,auto,auto] items-center" style={{ borderTop: `1px solid ${p.surfaceBorder}` }}>
              <p style={{ color: p.text, fontFamily: p.bodyFont }} className="p-4 text-sm leading-snug">{b}</p>
              <div className="p-4 flex justify-center min-w-[110px]">
                <Check size={18} color={p.accent} />
              </div>
              <div className="p-4 flex justify-center min-w-[110px]">
                <X size={18} color={p.textMuted} opacity={0.4} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
