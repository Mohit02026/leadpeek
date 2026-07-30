import type { ReactNode } from 'react'

interface Props {
  visual: ReactNode
  copy: ReactNode
  minHeight?: string
}

// H1 — visual fills the whole frame as a background layer, copy centered on
// top. The prior universal default — kept only for types whose hero concept
// genuinely needs the full canvas (documented per-type in build-plan.md).
export default function FullBleedCentered({ visual, copy, minHeight = '100vh' }: Props) {
  return (
    <div className="relative w-full" style={{ minHeight }}>
      <div className="absolute inset-0">{visual}</div>
      <div className="relative z-10 flex items-center justify-center pointer-events-none" style={{ minHeight }}>
        <div className="pointer-events-auto">{copy}</div>
      </div>
    </div>
  )
}
