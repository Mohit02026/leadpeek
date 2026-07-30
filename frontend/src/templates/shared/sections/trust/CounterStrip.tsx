import { useEffect, useRef, useState } from 'react'
import type { SectionPalette } from '../types'

export interface TrustStatDef {
  label: string
  target: number
  suffix?: string
}

interface Props {
  stats: TrustStatDef[]
  palette: SectionPalette
  id?: string
}

function useCountUp(target: number, active: boolean, duration = 1.6) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf: number
    const start = performance.now()
    const tick = (now: number) => {
      const prog = Math.min((now - start) / (duration * 1000), 1)
      const eased = 1 - Math.pow(1 - prog, 3)
      setValue(Math.round(eased * target))
      if (prog < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, target, duration])
  return value
}

function Stat({ label, target, suffix = '', palette: p }: TrustStatDef & { palette: SectionPalette }) {
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) setActive(true) }, { threshold: 0.4 })
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [])
  const value = useCountUp(target, active)
  return (
    <div ref={ref} className="flex-shrink-0 text-center px-8 py-6 border-r last:border-r-0" style={{ borderColor: p.surfaceBorder }}>
      <div style={{ fontFamily: p.displayFont, color: p.accent }} className="text-3xl md:text-4xl font-semibold mb-1">{value}{suffix}</div>
      <div style={{ fontFamily: p.bodyFont, color: p.textMuted }} className="text-xs uppercase tracking-wider">{label}</div>
    </div>
  )
}

// TR1 — animated number counters in a row.
export default function CounterStrip({ stats, palette: p, id }: Props) {
  if (stats.length === 0) return null
  return (
    <section id={id} className="py-10 px-6 border-y overflow-x-auto" style={{ borderColor: p.surfaceBorder }}>
      <div className="max-w-4xl mx-auto flex flex-nowrap justify-center">
        {stats.map((s, i) => <Stat key={i} {...s} palette={p} />)}
      </div>
    </section>
  )
}
