import type {
  StorageAdapter,
  StorageFailureReason,
  StorageReadResult,
  StorageWriteResult,
} from './types'

function failureReason(error: unknown): StorageFailureReason {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    const name = String(error.name)
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      return 'quota'
    }
    if (name === 'SecurityError') {
      return 'unavailable'
    }
  }
  return 'error'
}

function failed(error: unknown): { ok: false; reason: StorageFailureReason; error: unknown } {
  return { ok: false, reason: failureReason(error), error }
}

function defaultStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage
  } catch {
    return null
  }
}

/**
 * localStorage-backed adapter. All browser storage access is wrapped because
 * reading the localStorage object itself can throw in blocked/private contexts.
 */
export function createLocalStorageAdapter(storage?: Storage | null): StorageAdapter {
  const resolve = (): Storage | null => (storage === undefined ? defaultStorage() : storage)

  return {
    read(key: string): StorageReadResult {
      const target = resolve()
      if (!target) {
        return { ok: false, reason: 'unavailable' }
      }
      try {
        return { ok: true, value: target.getItem(key) }
      } catch (error) {
        return failed(error)
      }
    },

    write(key: string, value: string): StorageWriteResult {
      const target = resolve()
      if (!target) {
        return { ok: false, reason: 'unavailable' }
      }
      try {
        target.setItem(key, value)
        return { ok: true }
      } catch (error) {
        return failed(error)
      }
    },

    remove(key: string): StorageWriteResult {
      const target = resolve()
      if (!target) {
        return { ok: false, reason: 'unavailable' }
      }
      try {
        target.removeItem(key)
        return { ok: true }
      } catch (error) {
        return failed(error)
      }
    },
  }
}

export interface MemoryStorageAdapter extends StorageAdapter {
  readonly values: Map<string, string>
  readonly readCount: number
  readonly writeCount: number
  failReads(reason?: StorageFailureReason, times?: number): void
  failWrites(reason?: StorageFailureReason, times?: number): void
  clearFailures(): void
}

/** In-memory adapter used by tests and as a fallback for storage experiments. */
export function createMemoryStorageAdapter(
  initial: Record<string, string> = {},
): MemoryStorageAdapter {
  const values = new Map<string, string>(Object.entries(initial))
  let readCount = 0
  let writeCount = 0
  let readFailureReason: StorageFailureReason = 'error'
  let writeFailureReason: StorageFailureReason = 'error'
  let readFailuresRemaining = 0
  let writeFailuresRemaining = 0

  const shouldFail = (remaining: number): boolean => remaining > 0

  return {
    values,
    get readCount() {
      return readCount
    },
    get writeCount() {
      return writeCount
    },

    failReads(reason: StorageFailureReason = 'error', times = Number.POSITIVE_INFINITY) {
      readFailureReason = reason
      readFailuresRemaining = times
    },

    failWrites(reason: StorageFailureReason = 'error', times = Number.POSITIVE_INFINITY) {
      writeFailureReason = reason
      writeFailuresRemaining = times
    },

    clearFailures() {
      readFailuresRemaining = 0
      writeFailuresRemaining = 0
    },

    read(key: string): StorageReadResult {
      if (shouldFail(readFailuresRemaining)) {
        if (Number.isFinite(readFailuresRemaining)) {
          readFailuresRemaining -= 1
        }
        return { ok: false, reason: readFailureReason }
      }
      readCount += 1
      return { ok: true, value: values.has(key) ? values.get(key)! : null }
    },

    write(key: string, value: string): StorageWriteResult {
      if (shouldFail(writeFailuresRemaining)) {
        if (Number.isFinite(writeFailuresRemaining)) {
          writeFailuresRemaining -= 1
        }
        return { ok: false, reason: writeFailureReason }
      }
      writeCount += 1
      values.set(key, value)
      return { ok: true }
    },

    remove(key: string): StorageWriteResult {
      values.delete(key)
      return { ok: true }
    },
  }
}
