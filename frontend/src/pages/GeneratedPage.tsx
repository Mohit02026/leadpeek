import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import LandingPage, { PageData } from '../components/LandingPage'

export default function GeneratedPage() {
  const { slug } = useParams<{ slug: string }>()
  const [data, setData] = useState<PageData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!slug) return
    fetch(`/api/pages/${slug}`)
      .then(r => {
        if (!r.ok) throw new Error('Page not found')
        return r.json() as Promise<PageData>
      })
      .then(setData)
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load'))
  }, [slug])

  if (error) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center">
        <p className="text-6xl mb-4">404</p>
        <p className="text-slate-500 text-sm">This page doesn't exist or hasn't been published yet.</p>
      </div>
    </div>
  )

  if (!data) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="w-5 h-5 border-2 border-slate-300 border-t-[#0369a1] rounded-full animate-spin" />
    </div>
  )

  return <LandingPage data={data} />
}
