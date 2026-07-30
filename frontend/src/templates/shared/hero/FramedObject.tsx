import type { ReactNode } from 'react'
import type { SectionPalette } from '../sections/types'

interface Props {
  visual: ReactNode
  copy: ReactNode
  palette: SectionPalette
  minHeight?: string
  frameSide?: 'left' | 'right'
}

// H4 — visual contained in a bounded, bordered window rather than full-bleed;
// copy takes the majority of the width beside it. NOTE for retrofit: the
// template's own HeroCopy must be left/center-neutral (not hardcoded
// `text-center`) — check and adjust its alignment classes when wiring this in.
export default function FramedObject({ visual, copy, palette: p, minHeight = '100vh', frameSide = 'right' }: Props) {
  return (
    <div className="relative w-full flex items-center py-16 px-6 md:px-16" style={{ minHeight, background: p.pageBg }}>
      <div className="max-w-6xl w-full mx-auto flex flex-col md:flex-row items-center gap-12">
        <div className={`flex-1 ${frameSide === 'right' ? 'md:order-1' : 'md:order-2'}`}>{copy}</div>
        <div
          className={`w-full md:w-[380px] flex-shrink-0 rounded-3xl overflow-hidden border-2 relative ${frameSide === 'right' ? 'md:order-2' : 'md:order-1'}`}
          style={{ borderColor: p.accent, aspectRatio: '1 / 1' }}
        >
          {visual}
        </div>
      </div>
    </div>
  )
}
