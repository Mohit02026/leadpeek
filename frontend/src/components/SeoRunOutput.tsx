import { useState } from 'react'
import type { SeoReportDetail } from '../lib/seoTypes'

// Open and download of a 13-page report. The PDF is the one the server drew when the run
// finished. A server without Chrome stores no PDF: the HTML report (the same pages, with print
// rules) is drawn from the stored data and can be printed to PDF from the browser.

async function fetchBlob(path: string): Promise<string> {
  const res = await fetch(`/api/seo/${path}`, { headers: { Authorization: `Bearer ${localStorage.getItem('lp_token') ?? ''}` } })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Request failed' })) as { error?: string }
    throw new Error(body.error ?? 'Request failed')
  }
  return URL.createObjectURL(await res.blob())
}

const WORDING: Record<string, string> = {
  ai: 'Written by the AI engine from the measured data.',
  handoff: 'Written from a saved AI answer to this report’s request.',
  template: 'Written from fixed templates (no AI answer was available). Every number still comes from the measured data.',
}

export default function SeoRunOutput({ report }: { report: SeoReportDetail }) {
  const [error, setError] = useState('')
  const pdfReady = report.pdf_status === 'ready'

  async function open(path: string) {
    const tab = window.open('', '_blank')
    try {
      const href = await fetchBlob(path)
      if (tab) tab.location.href = href
    } catch (err) {
      tab?.close()
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  async function download() {
    try {
      const a = document.createElement('a')
      a.href = await fetchBlob(`${report.id}/pdf`)
      a.download = `seo-report-${report.domain}-v${report.version}.pdf`
      a.click()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800 mb-2">13-page report</h3>
      <div className="flex flex-wrap gap-2">
        {pdfReady && <button onClick={() => void open(`${report.id}/pdf`)} className="rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#075985]">View PDF</button>}
        {pdfReady && <button onClick={() => void download()} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Download PDF</button>}
      </div>
      {!pdfReady && <p className="mt-2 text-sm text-amber-700">{report.pdf_note ?? 'PDF not available here.'}</p>}
      {pdfReady && report.pdf_note && <p className="mt-2 text-sm text-amber-700">{report.pdf_note}</p>}
      {report.narrative_source && <p className="mt-2 text-xs text-slate-500">{WORDING[report.narrative_source]}</p>}
      {report.run_calls_used !== null && report.run_max_calls !== null && <p className="mt-1 text-xs text-slate-400">{report.run_calls_used} OpenSEO calls used of a cap of {report.run_max_calls}.</p>}
      {report.sectorDiffers && <p className="mt-1 text-xs text-slate-500">Google lists this business as {report.profileCategories.join(', ')}; the report data does not depend on the type you chose.</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
