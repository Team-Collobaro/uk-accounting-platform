import { describe, it, expect, vi } from 'vitest'
import { createDashboardLoader } from './dashboardLoader'

type P = { completedModules: string[] }
type Res = { ok: boolean; json(): Promise<P> }

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
const flush = () => new Promise(r => setTimeout(r, 0))
const okRes = (modules: string[]): Res => ({ ok: true, json: async () => ({ completedModules: modules }) })
const badRes = (): Res => ({ ok: false, json: async () => { throw new Error('not json') } })

/** Each fetchProgress call hands back its own controllable promise, in call order. */
function setup(userId: string | null = 'u1') {
  const calls: ReturnType<typeof deferred<Res>>[] = []
  const handlers = {
    onUnauthenticated: vi.fn(),
    onLoaded: vi.fn(),
    onFailed: vi.fn(),
    onThrown: vi.fn(),
  }
  const loader = createDashboardLoader<P>(
    {
      getUserId: async () => userId,
      fetchName: async () => 'Alex Morgan',
      fetchProgress: () => { const d = deferred<Res>(); calls.push(d); return d.promise },
    },
    handlers,
  )
  return { loader, calls, handlers }
}

describe('createDashboardLoader coordination', () => {
  it('ignores an older failure that arrives after a newer success', async () => {
    const { loader, calls, handlers } = setup()
    const older = loader.load()
    await flush()
    const newer = loader.load()
    await flush()
    expect(calls).toHaveLength(2)

    calls[1].resolve(okRes(['m01', 'm02']))
    await newer
    calls[0].resolve(badRes())
    await older

    expect(handlers.onLoaded).toHaveBeenCalledTimes(1)
    expect(handlers.onLoaded.mock.calls[0][0].progress.completedModules).toEqual(['m01', 'm02'])
    expect(handlers.onFailed).not.toHaveBeenCalled()
  })

  it('ignores an older thrown error that arrives after a newer success', async () => {
    const { loader, calls, handlers } = setup()
    const older = loader.load()
    await flush()
    const newer = loader.load()
    await flush()

    calls[1].resolve(okRes(['m01']))
    await newer
    calls[0].reject(new Error('network down'))
    await older

    expect(handlers.onLoaded).toHaveBeenCalledTimes(1)
    expect(handlers.onThrown).not.toHaveBeenCalled()
  })

  it('ignores an older success that arrives after a newer failure', async () => {
    const { loader, calls, handlers } = setup()
    const older = loader.load()
    await flush()
    const newer = loader.load()
    await flush()

    calls[1].resolve(badRes())
    await newer
    calls[0].resolve(okRes(['m01', 'm02', 'm03']))
    await older

    expect(handlers.onFailed).toHaveBeenCalledTimes(1)
    expect(handlers.onFailed).toHaveBeenCalledWith({ name: 'Alex Morgan' })
    expect(handlers.onLoaded).not.toHaveBeenCalled()
  })

  it('drops pending results after cancel (effect cleanup)', async () => {
    for (const settle of [
      (d: ReturnType<typeof deferred<Res>>) => d.resolve(okRes(['m01'])),
      (d: ReturnType<typeof deferred<Res>>) => d.resolve(badRes()),
      (d: ReturnType<typeof deferred<Res>>) => d.reject(new Error('late failure')),
    ]) {
      const { loader, calls, handlers } = setup()
      const pending = loader.load()
      await flush()
      loader.cancel()
      settle(calls[0])
      await pending

      expect(handlers.onLoaded).not.toHaveBeenCalled()
      expect(handlers.onFailed).not.toHaveBeenCalled()
      expect(handlers.onThrown).not.toHaveBeenCalled()
      expect(handlers.onUnauthenticated).not.toHaveBeenCalled()
    }
  })

  it('does not redirect when the sign-in check resolves after cancel', async () => {
    const { loader, handlers } = setup(null)
    const pending = loader.load()
    loader.cancel()
    await pending
    expect(handlers.onUnauthenticated).not.toHaveBeenCalled()
  })

  it('still delivers the latest load, and supports retry after a failure', async () => {
    const { loader, calls, handlers } = setup()
    const first = loader.load()
    await flush()
    calls[0].resolve(badRes())
    await first
    expect(handlers.onFailed).toHaveBeenCalledTimes(1)

    const retry = loader.load()
    await flush()
    calls[1].resolve(okRes(['m01']))
    await retry
    expect(handlers.onLoaded).toHaveBeenCalledTimes(1)
  })

  it('reports a thrown error from the latest load', async () => {
    const { loader, calls, handlers } = setup()
    const pending = loader.load()
    await flush()
    calls[0].reject(new Error('boom'))
    await pending
    expect(handlers.onThrown).toHaveBeenCalledTimes(1)
  })
})
