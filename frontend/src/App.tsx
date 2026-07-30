import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom'
import { Agentation } from 'agentation'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import LeadDetail from './pages/LeadDetail'
import Campaigns from './pages/Campaigns'
import GeneratedPage from './pages/GeneratedPage'
import TemplateEditor from './pages/TemplateEditor'
import TemplateFrame from './pages/TemplateFrame'
import Layout from './components/Layout'
import { getUser } from './lib/auth'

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
          <Route path="/leads/:id/template" element={<TemplateEditorRoute />} />

          {/* Sidebar layout routes */}
          <Route element={<AuthLayout />}>
            <Route path="/leads/:id" element={<LeadDetail />} />
            <Route path="/campaigns" element={<Campaigns />} />
            <Route path="/*" element={<Dashboard />} />
          </Route>
        </Routes>
      </BrowserRouter>
      {import.meta.env.DEV && <Agentation />}
    </>
  )
}
