import { z } from 'zod'
import { Count } from '../../types/common'
import { SiteAudit } from '../../types/website'

// What the audit stage hands to the orchestrator. `ok` carries the contract's
// website.sitemap.audit object; every other state is reported as a page 9 caveat
// and never as a clean result. Saved as audit.json in the run folder so a resumed
// run does not touch the network (or OpenSEO) again.

const Why = z.object({ reason: z.string().min(1), auditId: z.string().min(1).optional(), reused: z.boolean() })

export const AuditResult = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('ok'),
    evidence: SiteAudit,
    // Page rows get_audit_pages returned (it is capped), so a count of flagged pages can be a floor.
    rowsRead: Count,
  }).strict(),
  // 'failed': an audit ran or was read but it did not read the site (1 page, fetch errors, ended failed).
  // 'unavailable': a call failed or a response could not be read. 'not-run': no usable audit and no new one was started (not allowed for this run, or it could not pay off: see skip.ts).
  Why.extend({ state: z.enum(['failed', 'unavailable', 'not-run']) }).strict(),
])
export type AuditResult = z.infer<typeof AuditResult>
export type AuditFailure = Exclude<AuditResult, { state: 'ok' }>

export const failure = (state: AuditFailure['state'], reason: string, reused: boolean, auditId?: string): AuditFailure =>
  ({ state, reason, reused, ...(auditId ? { auditId } : {}) })
