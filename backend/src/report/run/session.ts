import { OpenSeoError } from '../../services/openseo'
import type { OpenSeoResult } from '../../services/openseo'
import type { ToolSession } from '../collect/context'
import { CACHEABLE_TOOLS, CACHE_WAIT_MS, guarded, usable, worthKeeping } from './callCache'
import type { CallCache } from './callCache'
import { FailureLedger, emptyRequiredArg } from './limits'
import { callKey, rawName, writeCalls, writeRaw } from './runStore'
import type { CallRecord, StoredCall } from './runStore'

// ToolSession adapter for a report run (card R3.2). It sits between the collectors and
// the OpenSEO transport and (a) adds projectId to the calls that need it, (b) counts
// calls and refuses the one past `maxCalls` with CapExceeded, (c) answers an identical
// repeat of a successful call from memory (no second charge, not counted), (d) keeps
// at most `maxConcurrent` calls in flight, (e) saves every call to calls.json and
// raw/NNN-<tool>.json, and (f) replays saved responses on a resumed run. It never
// sees or logs the OpenSEO token: the transport holds it.

export class CapExceeded extends Error {
  constructor(public readonly cap: number, public readonly tool: string) {
    super(`call cap of ${cap} reached before ${tool} could run`)
    this.name = 'CapExceeded'
  }
}

export class ReplayMiss extends Error {
  constructor(public readonly tool: string) {
    super(`no saved response for this ${tool} call and live calls are off`)
    this.name = 'ReplayMiss'
  }
}

// Tools a report run must never call: the ones that change the user's OpenSEO project (delete and
// create tools), and run_site_audit, which is paid. run_site_audit is refused unless the audit stage
// opens the paid-audit window (withPaidAudit), which the orchestrator does only when the config
// allows a new audit; every other stage stays refused, and the delete/create tools always are.
export const PAID_AUDIT_TOOL = 'run_site_audit'
export const FORBIDDEN_TOOLS = new Set([PAID_AUDIT_TOOL, 'delete_site_audit', 'create_project', 'save_project_website_setup', 'update_project_context'])

export class ForbiddenTool extends Error {
  constructor(public readonly tool: string) {
    super(`${tool} is not allowed in a report run`)
    this.name = 'ForbiddenTool'
  }
}

// The run's time limit passed (services/seoRunGuard.ts): nothing new may be bought, answers already held are still served.
export class RunStopped extends Error {
  constructor(public readonly tool: string) {
    super(`the run was stopped at its time limit before ${tool} could run`)
    this.name = 'RunStopped'
  }
}

// Once this run has started a paid audit, the free reads that follow it (status polls, pages, issues; report/run/estimate.ts FREE_TOOLS)
// are still counted but the cap does not refuse them: an audit that was paid for must be read, even when the paid calls have used the
// cap up. Their own ceiling stops a loop. Before an audit was started the cap is hard for every call.
const AUDIT_READS = new Set(['list_site_audits', 'get_audit_status', 'get_audit_pages', 'get_audit_issues'])
const FREE_PAST_CAP = 60

export type Transport = (tool: string, args: Record<string, unknown>) => Promise<OpenSeoResult>

// Tools whose input schema has no projectId (raw/_tools.json; checked by checkRun.ts).
export const NO_PROJECT = new Set(['whoami', 'list_projects', 'create_project', 'search_serp_locations'])

export interface SessionOptions {
  runDir: string
  // null = replay only: a call with no saved response is a ReplayMiss.
  transport: Transport | null
  projectId: string | null
  maxCalls: number
  maxConcurrent?: number
  stored?: StoredCall[]
  // Answers kept from earlier runs. Asked before a live call; a hit is not bought and not counted.
  cache?: CallCache
  clock?: () => string
  // Set at the run's time limit: from then on no live call is sent.
  signal?: AbortSignal
}

// A fixed number of slots; a finishing call hands its slot straight to the next waiter.
class Gate {
  private active = 0
  private waiting: Array<() => void> = []
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active < this.max) this.active++
    else await new Promise<void>(resolve => this.waiting.push(resolve))
    try { return await fn() } finally {
      const next = this.waiting.shift()
      if (next) next()
      else this.active--
    }
  }
}

const sizeOf = (r: OpenSeoResult): number => r.text.length + (r.structured === undefined ? 0 : JSON.stringify(r.structured).length)

export class RunSession implements ToolSession {
  private readonly records: CallRecord[] = []
  private readonly saved = new Map<string, StoredCall[]>()
  private readonly memo = new Map<string, { tool: string; args: Record<string, unknown>; result: OpenSeoResult }>()
  private readonly gate: Gate
  private readonly cache: CallCache | undefined
  private readonly pending = new Set<Promise<void>>()
  private readonly inflight = new Map<string, Promise<OpenSeoResult>>()
  private readonly failures = new FailureLedger()
  private freePastCap = 0
  private failedCacheWrites = 0
  private auditStarted = false
  private seq = 0
  private used = 0
  private last: string | null = null
  private capReached = false
  private paidAuditOpen = false
  private projectId: string | null
  readonly maxCalls: number

  constructor(private readonly o: SessionOptions) {
    this.maxCalls = o.maxCalls
    this.projectId = o.projectId
    this.gate = new Gate(o.maxConcurrent ?? 3)
    this.cache = o.cache ? this.guard(o.cache) : undefined
    for (const s of o.stored ?? []) this.load(s)
  }

  private load(s: StoredCall): void {
    this.records.push(s.record)
    this.seq = Math.max(this.seq, s.record.n)
    if (s.record.local) return
    this.used++
    const key = callKey(s.record.tool, s.record.args)
    this.saved.set(key, [...(this.saved.get(key) ?? []), s])
  }

  setProject(id: string): void { this.projectId = id }
  calls(): CallRecord[] { return [...this.records].sort((a, b) => a.n - b.n) }
  spent(): number { return this.used }
  capHit(): boolean { return this.capReached }
  // Live: the real clock, so a stamp is never earlier than the call it describes. Replay only: the time of the
  // last saved call, so a resumed run keeps the original times.
  now(): string {
    const clock = this.o.clock ?? ((): string => new Date().toISOString())
    return this.o.transport ? clock() : (this.last ?? clock())
  }

  countsByTool(): Record<string, number> {
    const out: Record<string, number> = {}
    for (const r of this.records) if (!r.local) out[r.tool] = (out[r.tool] ?? 0) + 1
    return out
  }

  // Successful responses of one tool, first occurrence of each distinct call, in call order.
  responses(tool: string): Array<{ args: Record<string, unknown>; result: OpenSeoResult }> {
    return [...this.memo.values()].filter(m => m.tool === tool).map(m => ({ args: m.args, result: m.result }))
  }

  private touch(at: string): void { if (!this.last || at > this.last) this.last = at }

  private replay(key: string): OpenSeoResult | undefined {
    const next = this.saved.get(key)?.shift()
    if (!next) return undefined
    this.touch(next.record.endedAt)
    if (!next.result) throw new Error(next.record.error ?? 'the saved call had failed')
    return next.result
  }

  // True when the run has a transport (a live run); a replay-only session cannot start anything.
  isLive(): boolean { return this.o.transport !== null }

  // Opens the guard for run_site_audit while `fn` runs, only when `allowed`. Closed again afterwards, even on a throw.
  async withPaidAudit<T>(allowed: boolean, fn: () => Promise<T>): Promise<T> {
    this.paidAuditOpen = allowed
    try { return await fn() } finally { this.paidAuditOpen = false }
  }

  private refused(tool: string): boolean { return FORBIDDEN_TOOLS.has(tool) && !(tool === PAID_AUDIT_TOOL && this.paidAuditOpen) }

  callStructured(tool: string, args: Record<string, unknown>): Promise<OpenSeoResult> { return this.invoke(tool, args, true) }

  // For polling a free status tool: the same call must go out again and see the new state, so the
  // answer-from-memory rule is skipped. Replay still serves saved responses in their original order.
  callFresh(tool: string, args: Record<string, unknown>): Promise<OpenSeoResult> { return this.invoke(tool, args, false) }

  private async invoke(tool: string, args: Record<string, unknown>, useMemo: boolean): Promise<OpenSeoResult> {
    const key = callKey(tool, args)
    const hit = useMemo ? this.memo.get(key) : undefined
    if (hit) return hit.result
    const replayed = this.replay(key)
    if (replayed) { this.memo.set(key, { tool, args, result: replayed }); return replayed }
    if (this.refused(tool)) throw new ForbiddenTool(tool)
    if (!this.o.transport) throw new ReplayMiss(tool)
    const empty = emptyRequiredArg(args)
    if (empty) throw new OpenSeoError(`Input validation error (not sent): ${empty} is empty`)
    if (!useMemo) return this.buy(key, tool, args, false)
    // An identical call already on its way is shared, not sent a second time. Once it ends the entry is gone,
    // so a caller that retries after a failure goes out again.
    const flying = this.inflight.get(key)
    if (flying) return flying
    const started = this.buy(key, tool, args, true).finally(() => this.inflight.delete(key))
    this.inflight.set(key, started)
    return started
  }

  private async buy(key: string, tool: string, args: Record<string, unknown>, useMemo: boolean): Promise<OpenSeoResult> {
    const kept = useMemo ? await this.fromCache(key, tool, args) : null
    if (kept) { this.memo.set(key, { tool, args, result: kept }); return kept }
    // Counted when the call takes its slot, so a call that waited for a slot and then meets the stop signal costs nothing.
    const result = await this.gate.run(() => { if (this.o.signal?.aborted) throw new RunStopped(tool); this.failures.check(key); return this.live(this.charge(tool), tool, args) })
    this.memo.set(key, { tool, args, result })
    if (tool === PAID_AUDIT_TOOL) this.auditStarted = true
    if (this.cache && CACHEABLE_TOOLS.has(tool) && worthKeeping(tool, result)) this.keep(key, tool, result)
    return result
  }

  private charge(tool: string): number {
    if (this.used < this.o.maxCalls) this.used++
    else if (this.auditStarted && AUDIT_READS.has(tool) && this.freePastCap < FREE_PAST_CAP) { this.freePastCap++; this.used++ }
    else { this.capReached = true; throw new CapExceeded(this.o.maxCalls, tool) }
    return ++this.seq
  }

  private keep(key: string, tool: string, result: OpenSeoResult): void {
    this.track((this.cache as CallCache).put(key, tool, result))
  }

  // A cache write for a paid answer (OpenSEO or Apify) that flushCache waits for. A failed write is counted, never thrown.
  track(write: Promise<void>): void {
    const settled = write.catch(() => { this.failedCacheWrites++ })
    this.pending.add(settled)
    void settled.then(() => this.pending.delete(settled))
  }

  failedWrites(): number { return this.failedCacheWrites }

  // A store guarded for this run (a failure or a stall is a miss, then the store is off) that counts its failed writes here.
  guard(store: CallCache): CallCache {
    return guarded(store, CACHE_WAIT_MS, op => { if (op === 'put') this.failedCacheWrites++ })
  }

  // The run's stop signal, for paid work that does not go through this session's calls (the Apify crawl).
  stopSignal(): AbortSignal | undefined { return this.o.signal }

  // Waits (at most `waitMs`) for the answers still being written to the call cache (OpenSEO and Apify alike), so a run that ends
  // or fails does not lose what it paid for: the re-run reads them from the cache. seoReportRun calls it on the success and the failure path.
  async flushCache(waitMs = 5000): Promise<void> {
    if (!this.pending.size) return
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<void>(resolve => { timer = setTimeout(resolve, waitMs) })
    await Promise.race([Promise.all([...this.pending]).then(() => undefined), late])
    clearTimeout(timer)
  }

  // A kept answer is saved in the run like a local step: shown in the call log with the time it was first fetched, never counted.
  private async fromCache(key: string, tool: string, args: Record<string, unknown>): Promise<OpenSeoResult | null> {
    if (!this.cache || !CACHEABLE_TOOLS.has(tool)) return null
    const hit = await this.cache.get(key)
    if (!hit || !usable(tool, hit)) return null
    const at = new Date().toISOString()
    const n = ++this.seq
    this.save({ n, tool, args, startedAt: at, endedAt: at, ok: true, error: null, bytes: sizeOf(hit.result), file: rawName(n, tool), local: true, cachedAt: hit.cachedAt }, hit.result)
    return hit.result
  }

  private async live(n: number, tool: string, args: Record<string, unknown>): Promise<OpenSeoResult> {
    const transport = this.o.transport as Transport
    const startedAt = new Date().toISOString()
    const sent = NO_PROJECT.has(tool) || !this.projectId ? args : { projectId: this.projectId, ...args }
    try {
      const result = await transport(tool, sent)
      this.save({ n, tool, args, startedAt, endedAt: new Date().toISOString(), ok: true, error: null, bytes: sizeOf(result), file: rawName(n, tool) }, result)
      return result
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      this.save({ n, tool, args, startedAt, endedAt: new Date().toISOString(), ok: false, error, bytes: 0, file: rawName(n, tool) }, null)
      this.failures.note(callKey(tool, args), e)
      throw e
    }
  }

  private save(rec: CallRecord, result: OpenSeoResult | null): void {
    this.records.push(rec)
    this.touch(rec.endedAt)
    writeRaw(this.o.runDir, rec, result)
    writeCalls(this.o.runDir, this.records)
  }

  // An Apify answer taken from the call cache: logged like a local step with the time it was first fetched, never counted.
  recordKept(tool: string, args: Record<string, unknown>, cachedAt: string): void {
    const n = ++this.seq
    const at = new Date().toISOString()
    this.save({ n, tool, args, startedAt: at, endedAt: at, ok: true, error: null, bytes: 0, file: rawName(n, tool), local: true, cachedAt }, { text: '', structured: null })
  }

  // A step on this machine that data is traced to (the sitemap crawl). Saved like a call, never counted.
  recordLocal(tool: string, args: Record<string, unknown>, startedAt: string, ok: boolean, error: string | null, payload: unknown): CallRecord {
    const n = ++this.seq
    const text = JSON.stringify(payload ?? null)
    const rec: CallRecord = { n, tool, args, startedAt, endedAt: new Date().toISOString(), ok, error, bytes: text.length, file: rawName(n, tool), local: true }
    this.save(rec, { text: '', structured: payload })
    return rec
  }
}
