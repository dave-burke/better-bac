import { defineStore } from 'pinia'
import type { Pinia } from 'pinia'
import { ref } from 'vue'

import { systemClock, type Clock } from '../domain/clock'
import { createLocalStorageAdapter } from '../persistence/adapter'
import { createDefaultDomainData } from '../persistence/defaults'
import { load, requestPersistentStorage, save, type LoadResult } from '../persistence/storage'
import {
  CURRENT_SCHEMA_VERSION,
  type MigrationRegistry,
  type StorageAdapter,
  type StorageFailureReason,
} from '../persistence/types'
import { useDomainStore } from './domain'

export type StartupState = 'ready' | 'corrupt' | 'halted' | 'newer-version'

export type PersistenceWarningKind = 'unavailable' | 'quota' | 'save-failed' | 'newer-version'

export interface PersistenceWarning {
  kind: PersistenceWarningKind
  message: string
}

export interface PersistenceOptions {
  adapter?: StorageAdapter
  clock?: Clock
  targetVersion?: number
  migrations?: MigrationRegistry
  requestPersistentStorage?: () => Promise<boolean>
}

const UNAVAILABLE_MESSAGE =
  'Local storage is unavailable. The app will keep working, but changes may not survive a reload.'

function warningFor(reason: StorageFailureReason): PersistenceWarning {
  if (reason === 'quota') {
    return {
      kind: 'quota',
      message: 'Local storage is full. Changes could not be saved and may not survive a reload.',
    }
  }
  if (reason === 'unavailable') {
    return { kind: 'unavailable', message: UNAVAILABLE_MESSAGE }
  }
  return {
    kind: 'save-failed',
    message: 'Changes could not be saved. The app will keep working and retry on the next change.',
  }
}

/**
 * Owns startup hydration and ongoing persistence. Once hydrated, the
 * in-memory domain store is authoritative and storage failures are non-fatal.
 */
export const usePersistenceStore = defineStore('persistence', () => {
  const startupState = ref<StartupState>('ready')
  const warning = ref<PersistenceWarning | null>(null)
  const storedVersion = ref<number | null>(null)
  const supportedVersion = ref(CURRENT_SCHEMA_VERSION)
  const hydrated = ref(false)

  let pinia: Pinia | null = null
  let adapter: StorageAdapter | null = null
  let clock: Clock = systemClock
  let targetVersion = CURRENT_SCHEMA_VERSION
  let migrations: MigrationRegistry = {}
  let requestPersistence: () => Promise<boolean> = requestPersistentStorage
  let unsubscribe: (() => void) | null = null
  let visibilityHandler: (() => void) | null = null
  let domain: ReturnType<typeof useDomainStore> | null = null
  let writeBlocked = false

  function currentDomain(): ReturnType<typeof useDomainStore> | null {
    if (!domain && pinia) {
      domain = useDomainStore(pinia)
    }
    return domain
  }

  function stopSubscription() {
    if (unsubscribe) {
      unsubscribe()
      unsubscribe = null
    }
  }

  function stopVisibilityListener() {
    if (visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibilityHandler)
      visibilityHandler = null
    }
  }

  function startVisibilityListener() {
    if (typeof document === 'undefined') {
      return
    }
    stopVisibilityListener()
    visibilityHandler = () => {
      if (document.visibilityState === 'visible') {
        reconcileStorage()
      }
    }
    document.addEventListener('visibilitychange', visibilityHandler)
  }

  function persistFromMemory(): boolean {
    const current = currentDomain()
    if (!adapter || !current || writeBlocked) {
      return false
    }

    const firstAttempt = save(adapter, current.snapshot(), targetVersion)
    if (firstAttempt.ok) {
      warning.value = null
      return true
    }

    // Retry immediately from the authoritative in-memory snapshot.
    const retry = save(adapter, current.snapshot(), targetVersion)
    if (retry.ok) {
      warning.value = null
      return true
    }

    warning.value = warningFor(retry.reason)
    return false
  }

  function attachSubscription() {
    const current = currentDomain()
    if (!current) {
      return
    }
    stopSubscription()
    hydrated.value = true
    unsubscribe = current.$subscribe(
      () => {
        if (hydrated.value && startupState.value === 'ready') {
          persistFromMemory()
        }
      },
      { flush: 'sync', detached: true },
    )
  }

  function requestPersistentStorageSafely() {
    try {
      void Promise.resolve(requestPersistence()).catch(() => false)
    } catch {
      // Persistent storage is opportunistic only.
    }
  }

  function initialize(piniaInstance: Pinia, options: PersistenceOptions = {}) {
    stopSubscription()
    stopVisibilityListener()
    pinia = piniaInstance
    adapter = options.adapter ?? createLocalStorageAdapter()
    clock = options.clock ?? systemClock
    targetVersion = options.targetVersion ?? CURRENT_SCHEMA_VERSION
    migrations = options.migrations ?? {}
    requestPersistence = options.requestPersistentStorage ?? requestPersistentStorage
    supportedVersion.value = targetVersion

    startupState.value = 'ready'
    warning.value = null
    storedVersion.value = null
    hydrated.value = false
    writeBlocked = false

    let result: LoadResult
    try {
      result = load(adapter, clock, { targetVersion, migrations })
    } catch (error) {
      result = {
        status: 'unavailable',
        data: createDefaultDomainData(clock),
        reason: 'error',
        error,
      }
    }

    switch (result.status) {
      case 'empty': {
        const current = currentDomain()
        current?.hydrate(result.data)
        startupState.value = 'ready'
        attachSubscription()
        requestPersistentStorageSafely()
        break
      }
      case 'ok': {
        const current = currentDomain()
        current?.hydrate(result.data)
        storedVersion.value = result.storedVersion
        startupState.value = 'ready'
        attachSubscription()
        if (result.migrated) {
          persistFromMemory()
        }
        requestPersistentStorageSafely()
        break
      }
      case 'unavailable': {
        const current = currentDomain()
        current?.hydrate(result.data)
        startupState.value = 'ready'
        attachSubscription()
        warning.value = { kind: 'unavailable', message: UNAVAILABLE_MESSAGE }
        break
      }
      case 'corrupt': {
        startupState.value = 'corrupt'
        break
      }
      case 'newer-version': {
        storedVersion.value = result.storedVersion
        startupState.value = 'newer-version'
        writeBlocked = true
        break
      }
    }

    startVisibilityListener()
  }

  /** Confirm the destructive recovery path for unreadable stored data. */
  function confirmOverwriteWithDefaults() {
    if (startupState.value !== 'corrupt') {
      return
    }

    const fresh = createDefaultDomainData(clock)
    const current = currentDomain()
    if (!current) {
      return
    }

    writeBlocked = false
    current.hydrate(fresh)
    startupState.value = 'ready'
    attachSubscription()
    persistFromMemory()
    requestPersistentStorageSafely()
  }

  /** Leave corrupt stored data untouched and stop startup. */
  function haltStartup() {
    if (startupState.value !== 'corrupt') {
      return
    }
    startupState.value = 'halted'
  }

  /**
   * After hydration, storage may be damaged or removed externally. Keep the
   * in-memory state and re-save it rather than replacing it from storage.
   */
  function reconcileStorage() {
    if (!adapter || !hydrated.value || startupState.value !== 'ready') {
      return
    }

    let result: LoadResult
    try {
      result = load(adapter, clock, { targetVersion, migrations })
    } catch {
      persistFromMemory()
      return
    }

    if (result.status === 'newer-version') {
      writeBlocked = true
      storedVersion.value = result.storedVersion
      warning.value = {
        kind: 'newer-version',
        message:
          'Newer saved data was detected. This app will not overwrite it, but new changes cannot be saved here.',
      }
      return
    }

    if (result.status !== 'ok') {
      persistFromMemory()
    }
  }

  function dismissWarning() {
    warning.value = null
  }

  return {
    startupState,
    warning,
    storedVersion,
    supportedVersion,
    hydrated,
    initialize,
    confirmOverwriteWithDefaults,
    haltStartup,
    reconcileStorage,
    dismissWarning,
  }
})

/** Initialize persistence before the app mounts. */
export function initializePersistence(pinia: Pinia, options: PersistenceOptions = {}) {
  usePersistenceStore(pinia).initialize(pinia, options)
}
