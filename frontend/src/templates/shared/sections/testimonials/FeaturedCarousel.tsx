import { useEffect, useState } from 'react'
import { Star, Quote } from 'lucide-react'
import type { SectionPalette } from '../types'

interface Props {
  items: string[]
  palette: SectionPalette
  title?: string
  id?: string
}

// T2 — one large featured quote with small nav dots below, auto-advancing.
export default function FeaturedCarousel({ items, palette: p, title = 'What Customers Say', id }: Props) {
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (items.length <= 1) return
    const t = setInterval(() => setActive(a => (a + 1) % items.length), 5000)
    return () => clearInterval(t)
  }, [items.length])

  if (items.length === 0) return null

  return (
    <section id={id} className="py-20 px-6" style={{ background: `${p.text}05`, borderTop: `1px solid ${p.surfaceBorder}`, borderBottom: `1px solid ${p.surfaceBorder}` }}>
      <div className="max-w-2xl mx-auto text-center">
        <h2 style={{ fontFamily: p.displayFont, color: p.text }} className="text-2xl md:text-3xl font-semibold mb-10">{title}</h2>
        <Quote size={28} color={p.accent} className="mx-auto mb-5" opacity={0.6} />
        <div className="flex gap-0.5 justify-center mb-5">{[...Array(5)].map((_, j) => <Star key={j} size={16} fill={p.accent} color={p.accent} />)}</div>
        <p key={active} style={{ color: p.text, fontFamily: p.bodyFont }} className="text-lg md:text-xl leading-relaxed italic min-h-[80px]">{items[active]}</p>
        {items.length > 1 && (
          <div className="flex gap-2 justify-center mt-8">
            {items.map((_, i) => (
              <button
                key={i}
                onClick={() => setActive(i)}
                aria-label={`Show testimonial ${i + 1}`}
                className="rounded-full transition-all"
                style={{ width: i === active ? 20 : 7, height: 7, background: i === active ? p.accent : p.surfaceBorder }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
