/** The videos being encoded or uploaded. They live outside the field, so closing it does not stop them. */

export interface Job {
  key: string
  name: string
  /** From 0 to 1, or null while it waits for the one before. */
  progress: number | null
  cancel: () => void
}

let jobs: readonly Job[] = []
const listeners = new Set<() => void>()

function publish(next: Job[]) {
  jobs = next
  for (const listener of listeners) listener()
}

/** For `useSyncExternalStore`. */
export const jobStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  get: () => jobs,
}

// Closing the tab loses the work: the browser asks first.
const holdTab = (event: BeforeUnloadEvent) => event.preventDefault()

// One at a time: the hardware encoder is shared, and each result stays in memory until it is uploaded.
let queue: Promise<unknown> = Promise.resolve()

/** Runs `task` after the jobs before it. Resolves to false when it is cancelled. */
export async function runJob(
  {key, name}: {key: string; name: string},
  task: (onProgress: (progress: number) => void, signal: AbortSignal) => Promise<void>,
): Promise<boolean> {
  const controller = new AbortController()
  const {signal} = controller
  if (!jobs.length) globalThis.addEventListener?.('beforeunload', holdTab)
  publish([...jobs, {key, name, progress: null, cancel: () => controller.abort()}])

  const onProgress = (progress: number) => {
    const rounded = Math.round(progress * 100) / 100
    // A cancelled job has left the list: its key can be the one of the next import of the same field.
    if (!signal.aborted && jobs.some((job) => job.key === key && job.progress !== rounded))
      publish(jobs.map((job) => (job.key === key ? {...job, progress: rounded} : job)))
  }
  const run = queue.then(async () => {
    signal.throwIfAborted()
    onProgress(0)
    await task(onProgress, signal)
  })
  queue = run.catch(() => {})
  // A cancelled job leaves at once, even while it waits for its turn. The queue still waits for its task to end.
  const cancelled = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  try {
    await Promise.race([run, cancelled])
    return true
  } catch (error) {
    if (signal.aborted) return false
    throw error
  } finally {
    publish(jobs.filter((job) => job.key !== key))
    if (!jobs.length) globalThis.removeEventListener?.('beforeunload', holdTab)
  }
}
