/**
 * Coordinates dashboard loading so only the latest active request can update the page.
 * Starting a new load, or calling cancel() (effect cleanup), invalidates everything still pending.
 */

export interface DashboardLoaderDeps<P> {
  /** Signed-in user id, or null when signed out. */
  getUserId(): Promise<string | null>
  /** Student display name, or null when unavailable. */
  fetchName(userId: string): Promise<string | null>
  fetchProgress(): Promise<{ ok: boolean; json(): Promise<P> }>
}

export interface DashboardLoaderHandlers<P> {
  onUnauthenticated(): void
  onLoaded(result: { name: string | null; progress: P }): void
  /** The progress request completed with a non-OK status. */
  onFailed(result: { name: string | null }): void
  /** A request or parse threw. May rethrow; the rejection is returned from load(). */
  onThrown(error: unknown): void
}

export function createDashboardLoader<P>(deps: DashboardLoaderDeps<P>, handlers: DashboardLoaderHandlers<P>) {
  let latest = 0

  return {
    async load(): Promise<void> {
      const id = ++latest
      const isCurrent = () => id === latest

      let outcome:
        | { kind: 'unauthenticated' }
        | { kind: 'loaded'; name: string | null; progress: P }
        | { kind: 'failed'; name: string | null }

      try {
        const userId = await deps.getUserId()
        if (!userId) {
          outcome = { kind: 'unauthenticated' }
        } else {
          const [name, res] = await Promise.all([deps.fetchName(userId), deps.fetchProgress()])
          outcome = res.ok
            ? { kind: 'loaded', name, progress: await res.json() }
            : { kind: 'failed', name }
        }
      } catch (error) {
        if (isCurrent()) handlers.onThrown(error)
        return
      }

      // Anything that settled after a newer load started, or after cancel(), is dropped.
      if (!isCurrent()) return
      if (outcome.kind === 'unauthenticated') handlers.onUnauthenticated()
      else if (outcome.kind === 'loaded') handlers.onLoaded({ name: outcome.name, progress: outcome.progress })
      else handlers.onFailed({ name: outcome.name })
    },

    /** Invalidate all pending loads. Call from effect cleanup. */
    cancel(): void {
      latest++
    },
  }
}

export type DashboardLoader<P> = ReturnType<typeof createDashboardLoader<P>>
