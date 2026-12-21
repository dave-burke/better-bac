import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import type { RegisterSWOptions } from 'virtual:pwa-register'

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
const TEST_UPDATE_CHECK_INTERVAL_MS = 0

type Register = (options?: RegisterSWOptions) => (reloadPage?: boolean) => Promise<void>

export interface PwaUpdateOptions {
  register?: Register
  document?: Document
  updateIntervalMs?: number
}

/**
 * Register the production service worker and expose a user-controlled update
 * flow. Update checks run when the app becomes visible and once an hour while
 * it remains open.
 */
export function usePwaUpdate(options: PwaUpdateOptions = {}) {
  const needRefresh = ref(false)
  const offlineReady = ref(false)
  const register = options.register ?? registerSW
  const documentRef = options.document ?? document
  const updateIntervalMs =
    options.updateIntervalMs ??
    (import.meta.env.MODE === 'test' ? TEST_UPDATE_CHECK_INTERVAL_MS : UPDATE_CHECK_INTERVAL_MS)

  let registration: ServiceWorkerRegistration | undefined
  let intervalId: number | undefined

  const updateServiceWorker = register({
    immediate: true,
    onNeedRefresh() {
      needRefresh.value = true
    },
    onOfflineReady() {
      offlineReady.value = true
    },
    onRegisteredSW(_swScriptUrl, swRegistration) {
      registration = swRegistration
    },
    onRegisterError(error) {
      console.error('Service worker registration failed', error)
    },
  })

  function checkForUpdates() {
    if (!registration) {
      return
    }
    void registration.update().catch(() => {
      // A later visibility change or interval will retry the update check.
    })
  }

  function handleVisibilityChange() {
    if (documentRef.visibilityState === 'visible') {
      checkForUpdates()
    }
  }

  async function applyUpdate() {
    needRefresh.value = false
    await updateServiceWorker(true)
  }

  function dismissUpdate() {
    needRefresh.value = false
  }

  documentRef.addEventListener('visibilitychange', handleVisibilityChange)
  if (updateIntervalMs > 0) {
    intervalId = window.setInterval(checkForUpdates, updateIntervalMs)
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      documentRef.removeEventListener('visibilitychange', handleVisibilityChange)
      if (intervalId !== undefined) {
        window.clearInterval(intervalId)
      }
    })
  }

  return {
    needRefresh,
    offlineReady,
    applyUpdate,
    dismissUpdate,
    checkForUpdates,
  }
}
