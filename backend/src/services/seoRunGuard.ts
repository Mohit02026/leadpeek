// Time limit and heartbeat of one report run (services/seoReportRun.ts).

export interface GuardLimits { limitMs: number; graceMs: number }

const never = (ms: number): { wait: Promise<'late'>; cancel: () => void } => {
  let timer: NodeJS.Timeout | undefined
  const wait = new Promise<'late'>(resolve => { timer = setTimeout(() => resolve('late'), ms) })
  return { wait, cancel: () => clearTimeout(timer) }
}

// At the limit the run is told to stop (the session then refuses every new call) and given `graceMs` to
// write its own ending, with the calls it made. Only a run that ignores the signal is written off by
// `gaveUp`; it keeps running in the background, so the caller must keep the business locked until `work` settles.
// `work` must not reject; a rejection is treated as the run having ended.
export async function guardRun(work: Promise<void>, abort: AbortController, gaveUp: () => Promise<void>, o: GuardLimits): Promise<void> {
  const ended = work.then(() => 'done' as const, () => 'done' as const)
  const limit = never(o.limitMs)
  const first = await Promise.race([ended, limit.wait])
  limit.cancel()
  if (first === 'done') return
  abort.abort()
  const grace = never(o.graceMs)
  const second = await Promise.race([ended, grace.wait])
  grace.cancel()
  if (second === 'late') await gaveUp()
}

// Calls `beat` every `everyMs` until the returned stop function is called. The timer never keeps the process alive.
export function startHeartbeat(beat: () => void, everyMs: number): () => void {
  const timer = setInterval(beat, everyMs)
  timer.unref()
  return () => clearInterval(timer)
}
