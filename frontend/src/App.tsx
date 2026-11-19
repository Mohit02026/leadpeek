import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import LeadDetail from './pages/LeadDetail'
import Campaigns from './pages/Campaigns'
import GeneratedPage from './pages/GeneratedPage'
import TemplateEditor from './pages/TemplateEditor'
import TemplateFrame from './pages/TemplateFrame'
import SeoReports from './pages/SeoReports'
import PitchRuns from './pages/PitchRuns'
import SeoReportPage from './pages/SeoReportPage'
import Layout from './components/Layout'
import { getUser } from './lib/auth'

// Dynamically imported (never a static top-level import) so the dev-only
// feedback toolbar's code is never bundled into the shipped app at all — a
// static `import { Agentation } from 'agentation'` plus a `DEV &&` runtime
// gate still let Rollup pull the whole package into the production bundle,
// since the import itself is unconditional even though the render isn't.
const LazyAgentation = lazy(() => import('agentation').then(m => ({ default: m.Agentation })))

function AuthLayout() {
  return getUser() ? <Layout /> : <Navigate to="/login" replace />
}

// Keyed on :id so switching leads fully remounts the editor instead of
// reusing the instance — otherwise picker selections and deploy/live status
// from the previous lead leak into the next one.
function TemplateEditorRoute() {
  const { id } = useParams<{ id: string }>()
  return getUser() ? <TemplateEditor key={id} /> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <>
      <BrowserRouter>
        <Routes>
          {/* Public / full-screen routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/generated/:slug" element={<GeneratedPage />} />
          <Route path="/template-frame" element={<TemplateFrame />} />
          <Route path="/seo/:slug" element={<SeoReportPage />} />
          <Route path="/leads/:id/template" element={<TemplateEditorRoute />} />

          {/* Sidebar layout routes */}
          <Route element={<AuthLayout />}>
            <Route path="/leads/:id" element={<LeadDetail />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/seo" element={<SeoReports />} />
            <Route path="/page-runs" element={<PitchRuns />} />
            <Route path="/*" element={<Dashboard />} />
          </Route>
        </Routes>
      </BrowserRouter>
      {import.meta.env.DEV && (
        <Suspense fallback={null}>
          <LazyAgentation />
        </Suspense>
      )}
    </>
  )
}
