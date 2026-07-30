import { useState, useEffect } from 'react'
import LandingPage from '../components/LandingPage'
import type { PageData } from '../components/LandingPage'

export default function TemplateFrame() {
  const [data, setData] = useState<PageData | null>(null)

  useEffect(() => {
    const raw = sessionStorage.getItem('template_preview')
    if (raw) setData(JSON.parse(raw) as PageData)

    const handler = (e: MessageEvent) => {
      if (e.data?.type === 'PREVIEW_UPDATE') setData(e.data.data as PageData)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  if (!data) return (
    <div className="h-screen flex items-center justify-center bg-slate-50">
      <div className="w-5 h-5 border-2 border-slate-300 border-t-[#0369A1] rounded-full animate-spin" />
    </div>
  )

  return <LandingPage data={data} />
}
