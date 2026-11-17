import pool from '../db/client'
import { getProvider } from '../ai/provider'
import { SYSTEM_PROMPT, buildBrief } from '../ai/pitchPrompt'
import type { SeoFacts } from '../lib/seoFacts'
import { RUBRIC } from '../ai/pitchRubric'
import { evalStatic } from '../lib/pitchEval'
import { extractHtml, failures, parseMeta, runQa } from '../lib/pitchQa'
import type { Check } from '../lib/pitchQa'

// Writes the page with the configured AI engine, checks it, and on a pass saves
// it as a reusable template. A failed check is fed back once so the engine can
// repair it; after that the attempt is marked failed with the checks attached.

// Design-rubric score. Advisory: a low score flags the template for review but
// never stops it being saved. Rendered checks (contrast, tap size) need a browser
// and run through scripts/evalPitch.ts instead.
function qualityChecks(html: string): Check[] {
  return evalStatic(html).map(r => {
    const c = RUBRIC.find(x => x.id === r.id)
    return { rule: c?.title ?? r.id, ok: r.ok, detail: r.detail, kind: 'quality' as const, must: c?.must ?? false }
  })
}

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

// Facts come from the caller: buildFacts for a v0 report, buildFactsFromRun for a 13-page one.
export async function runPitch(id: string, reportId: string, facts: SeoFacts, businessType: string): Promise<void> {
  const provider = getProvider()
  if (!provider) { await fail(id, 'No AI engine is configured'); return }
  let repair: string[] = []
  let checks: Check[] = []
  try {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      await pool.query('UPDATE pitch_pages SET attempts=$2 WHERE id=$1', [id, attempt])
      const raw = await provider.generate({ jobId: attempt === 1 ? id : `${id}-r${attempt}`, system: SYSTEM_PROMPT, prompt: buildBrief(facts, repair), maxTokens: MAX_TOKENS })
      const html = extractHtml(raw)
      checks = html ? runQa(html, facts) : [{ rule: 'Returned one HTML document', ok: false, detail: 'No complete <!doctype html> ... </html> found' }]
      repair = failures(checks)
      if (html && !repair.length) { await saveTemplate(id, reportId, businessType, html, [...checks, ...qualityChecks(html)]); return }
      await pool.query('UPDATE pitch_pages SET checks=$2 WHERE id=$1', [id, JSON.stringify(checks)])
    }
    await fail(id, `Did not pass the checks after ${MAX_ATTEMPTS} attempts`, checks)
  } catch (err) {
    await fail(id, err instanceof Error ? err.message : 'Generation failed')
  }
}
