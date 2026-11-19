import express from 'express'
import cors from 'cors'
import path from 'path'
import dotenv from 'dotenv'
import authRoutes from './routes/auth'
import leadsRoutes from './routes/leads'
import campaignsRoutes from './routes/campaigns'
import searchRoutes from './routes/search'
import deployRoutes from './routes/deploy'
import pagesRoutes from './routes/pages'
import enrichRoutes from './routes/enrich'
import { seoRouter, publicSeoRouter } from './routes/seo'
import { pitchRouter } from './routes/pitch'
import { pitchOneShotRouter, pitchPreviewRouter } from './routes/pitchOneShot'
import { startSweeper } from './services/pitchOneShot'
import { htmlTemplatesRouter, htmlTemplateFilesRouter } from './routes/htmlTemplates'

dotenv.config({ path: path.resolve(__dirname, '../.env') })

const app = express()
const PORT = process.env.PORT || 3000

app.use(cors({
  origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  credentials: true,
}))
app.use(express.json())

app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api/auth', authRoutes)
app.use('/api/leads', leadsRoutes)
app.use('/api/campaigns', campaignsRoutes)
app.use('/api/search', searchRoutes)
app.use('/api/deploy', deployRoutes)
app.use('/api/pages', pagesRoutes)
app.use('/api/enrich', enrichRoutes)
app.use('/api/seo', seoRouter)
app.use('/api/seo-reports', publicSeoRouter)
app.use('/api/pitch', pitchRouter)
app.use('/api/pitch-one-shot', pitchOneShotRouter)
app.use('/api/pitch-preview', pitchPreviewRouter)
app.use('/api/html-templates', htmlTemplatesRouter)
app.use('/api/html-template-files', htmlTemplateFilesRouter)

// Only serves the built frontend when it's actually bundled alongside the
// backend (single combined-service deploy). With frontend running as its own
// separate Railway service, frontend/dist won't exist here — leave this off
// so the backend doesn't 500 on a missing index.html for non-API requests.
if (process.env.SERVE_FRONTEND === 'true') {
  const distPath = path.join(__dirname, '../../frontend/dist')
  app.use(express.static(distPath))
  app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')))
}

app.listen(PORT)
startSweeper()
