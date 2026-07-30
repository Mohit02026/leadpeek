import type { ReactNode } from 'react'
import type { SectionPalette } from '../sections/types'

interface Props {
  visual: ReactNode
  copy: ReactNode
  palette: SectionPalette
  minHeight?: string
  /** Corner the copy anchors to. */
  anchor?: 'bottom-left' | 'bottom-right'
}

// H3 — text anchored to one corner, visual fills the rest of the frame
// asymmetrically (a scrim gradient behind the anchored corner keeps the copy
// readable over the visual). NOTE for retrofit: the template's own HeroCopy
// must be left-aligned (not hardcoded `text-center`) for this composition —
// check and adjust its alignment classes when wiring this in.
export default function AsymmetricAnchored({ visual, copy, palette: p, minHeight = '100vh', anchor = 'bottom-left' }: Props) {
  const isLeft = anchor === 'bottom-left'
  return (
    <div className="relative w-full overflow-hidden" style={{ minHeight }}>
      <div className="absolute inset-0">{visual}</div>
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLeft
            ? `linear-gradient(115deg, ${p.pageBg}f2 0%, ${p.pageBg}b0 30%, transparent 62%)`
            : `linear-gradient(245deg, ${p.pageBg}f2 0%, ${p.pageBg}b0 30%, transparent 62%)`,
        }}
      />
      <div
        className={`relative z-10 flex items-end ${isLeft ? 'justify-start' : 'justify-end'} p-8 md:p-16`}
        style={{ minHeight }}
      >
        <div className={`max-w-lg ${isLeft ? 'text-left' : 'text-right'}`}>{copy}</div>
      </div>
    </div>
  )
}
