import pool from '../db/client'
import { getProvider } from '../ai/provider'
import { SYSTEM_PROMPT, buildBrief } from '../ai/pitchPrompt'
import { buildFacts } from '../lib/seoFacts'
import { extractHtml, failures, parseMeta, runQa } from '../lib/pitchQa'
import type { Check } from '../lib/pitchQa'
import type { SeoReportData } from '../lib/seoReport'

// Writes the page with the configured AI engine, checks it, and on a pass saves
// it as a reusable template. A failed check is fed back once so the engine can
// repair it; after that the attempt is marked failed with the checks attached.

const MAX_ATTEMPTS = 2
const MAX_TOKENS = 12_000

async function fail(id: string, error: string, checks?: Check[]): Promise<void> {
  await pool.query(
    `UPDATE pitch_pages SET status='failed', error=$2, checks=COALESCE($3::jsonb, checks), completed_at=now() WHERE id=$1`,
    [id, error, checks ? JSON.stringify(checks) : null])
}

async function saveTemplate(id: string, reportId: string, businessType: string, html: string, checks: Check[]): Promise<void> {
  const meta = parseMeta(html)
  const { rows } = await pool.query(
    `INSERT INTO html_templates (name, description, swatches, tags, html, source_report_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [meta.name, meta.description, meta.swatches, [businessType], html, reportId])
  await pool.query(
    `UPDATE pitch_pages SET status='done', checks=$2, html_template_id=$3, completed_at=now() WHERE id=$1`,
    [id, JSON.stringify(checks), rows[0].id])
}

export async function runPitch(id: string, reportId: string, report: SeoReportData): Promise<void> {
  const provider = getProvider()
  if (!provider) { await fail(id, 'No AI engine is configured'); return }
  const facts = buildFacts(report)
  let repair: string[] = []
  let checks: Check[] = []
  try {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      await pool.query('UPDATE pitch_pages SET attempts=$2 WHERE id=$1', [id, attempt])
      const raw = await provider.generate({ jobId: attempt === 1 ? id : `${id}-r${attempt}`, system: SYSTEM_PROMPT, prompt: buildBrief(facts, repair), maxTokens: MAX_TOKENS })
      const html = extractHtml(raw)
      checks = html ? runQa(html, facts) : [{ rule: 'Returned one HTML document', ok: false, detail: 'No complete <!doctype html> ... </html> found' }]
      repair = failures(checks)
      if (html && !repair.length) { await saveTemplate(id, reportId, report.businessType, html, checks); return }
      await pool.query('UPDATE pitch_pages SET checks=$2 WHERE id=$1', [id, JSON.stringify(checks)])
    }
    await fail(id, `Did not pass the checks after ${MAX_ATTEMPTS} attempts`, checks)
  } catch (err) {
    await fail(id, err instanceof Error ? err.message : 'Generation failed')
  }
}
