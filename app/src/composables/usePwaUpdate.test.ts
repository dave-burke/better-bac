import { effectScope, type EffectScope } from 'vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { RegisterSWOptions } from 'virtual:pwa-register'

import { usePwaUpdate } from './usePwaUpdate'

type Listener = () => void

function createDocument(initialVisibility: DocumentVisibilityState = 'visible') {
  const listeners = new Map<string, Listener>()
  const documentRef = {
    visibilityState: initialVisibility,
    addEventListener: vi.fn<(type: string, listener: Listener) => void>((type, listener) => {
      listeners.set(type, listener)
    }),
    removeEventListener: vi.fn<(type: string, listener: Listener) => void>((type) => {
      listeners.delete(type)
    }),
  } as unknown as Document

  return {
    documentRef,
    setVisibility(value: DocumentVisibilityState) {
      Object.defineProperty(documentRef, 'visibilityState', { value, configurable: true })
      listeners.get('visibilitychange')?.()
    },
  }
}

describe('usePwaUpdate', () => {
  let scope: EffectScope | undefined

  afterEach(() => {
    scope?.stop()
    scope = undefined
    vi.useRealTimers()
  })

  function setup({
    visibility = 'visible' as DocumentVisibilityState,
    updateIntervalMs = 1000,
  } = {}) {
    const { documentRef, setVisibility } = createDocument(visibility)
    let registerOptions: RegisterSWOptions | undefined
    const updateServiceWorker = vi.fn<() => Promise<void>>(async () => {})
    const register = vi.fn<
      (options?: RegisterSWOptions) => (reloadPage?: boolean) => Promise<void>
    >((options) => {
      registerOptions = options
      return updateServiceWorker
    })
    const registration = {
      update: vi.fn<() => Promise<void>>(async () => {}),
    } as unknown as ServiceWorkerRegistration

    scope = effectScope()
    const result = scope.run(() =>
      usePwaUpdate({ register, document: documentRef, updateIntervalMs }),
    )!

    return {
      ...result,
      register,
      registration,
      updateServiceWorker,
      setVisibility,
      getRegisterOptions: () => registerOptions,
    }
  }

  test('surfaces an available update and applies it on request', async () => {
    // given
    const update = setup()
    update.getRegisterOptions()?.onNeedRefresh?.()

    // then
    expect(update.needRefresh.value).toBe(true)

    // when
    await update.applyUpdate()

    // then
    expect(update.updateServiceWorker).toHaveBeenCalledWith(true)
    expect(update.needRefresh.value).toBe(false)
  })

  test('dismisses the update prompt without activating the waiting worker', () => {
    // given
    const update = setup()
    update.getRegisterOptions()?.onNeedRefresh?.()

    // when
    update.dismissUpdate()

    // then
    expect(update.needRefresh.value).toBe(false)
    expect(update.updateServiceWorker).not.toHaveBeenCalled()
  })

  test('checks for updates when the app becomes visible and on the interval', () => {
    // given
    vi.useFakeTimers()
    const update = setup({ visibility: 'hidden', updateIntervalMs: 1000 })
    update.getRegisterOptions()?.onRegisteredSW?.('sw.js', update.registration)

    // when
    update.setVisibility('hidden')
    vi.advanceTimersByTime(1000)

    // then
    expect(update.registration.update).toHaveBeenCalledTimes(1)

    // when
    update.setVisibility('visible')

    // then
    expect(update.registration.update).toHaveBeenCalledTimes(2)
  })

  test('removes listeners and clears the interval when its scope is disposed', () => {
    // given
    vi.useFakeTimers()
    const update = setup({ updateIntervalMs: 1000 })
    update.getRegisterOptions()?.onRegisteredSW?.('sw.js', update.registration)

    // when
    scope?.stop()
    scope = undefined
    update.setVisibility('visible')
    vi.advanceTimersByTime(5000)

    // then
    expect(update.registration.update).not.toHaveBeenCalled()
  })
})
