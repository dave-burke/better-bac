import { describe, expect, test } from 'vitest'

import { createLocalStorageAdapter, createMemoryStorageAdapter } from './adapter'
import { STORAGE_KEY } from './types'

function throwingStorage(error: unknown): Storage {
  return {
    length: 0,
    clear() {},
    getItem() {
      throw error
    },
    key() {
      return null
    },
    removeItem() {},
    setItem() {
      throw error
    },
  }
}

describe('adapter', () => {
  describe('createLocalStorageAdapter', () => {
    test('reads, writes, and removes values', () => {
      // given
      const values = new Map<string, string>()
      const storage: Storage = {
        get length() {
          return values.size
        },
        clear: () => values.clear(),
        getItem: (key) => values.get(key) ?? null,
        key: (index) => [...values.keys()][index] ?? null,
        removeItem: (key) => values.delete(key),
        setItem: (key, value) => values.set(key, value),
      }
      const adapter = createLocalStorageAdapter(storage)

      // when
      const write = adapter.write(STORAGE_KEY, '{"schemaVersion":1}')
      const read = adapter.read(STORAGE_KEY)
      const remove = adapter.remove(STORAGE_KEY)

      // then
      expect(write).toEqual({ ok: true })
      expect(read).toEqual({ ok: true, value: '{"schemaVersion":1}' })
      expect(remove).toEqual({ ok: true })
      expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: null })
    })

    test('reports unavailable storage without throwing', () => {
      // given
      const adapter = createLocalStorageAdapter(null)

      // when
      const read = adapter.read(STORAGE_KEY)
      const write = adapter.write(STORAGE_KEY, 'value')

      // then
      expect(read).toEqual({ ok: false, reason: 'unavailable' })
      expect(write).toEqual({ ok: false, reason: 'unavailable' })
    })

    test('classifies quota and security failures', () => {
      // given
      const quota = new Error('full')
      quota.name = 'QuotaExceededError'
      const security = new Error('blocked')
      security.name = 'SecurityError'

      // when
      const quotaResult = createLocalStorageAdapter(throwingStorage(quota)).write(
        STORAGE_KEY,
        'value',
      )
      const securityResult = createLocalStorageAdapter(throwingStorage(security)).read(STORAGE_KEY)

      // then
      expect(quotaResult).toMatchObject({ ok: false, reason: 'quota' })
      expect(securityResult).toMatchObject({ ok: false, reason: 'unavailable' })
    })
  })

  describe('createMemoryStorageAdapter', () => {
    test('stores values and supports injected failures', () => {
      // given
      const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: 'saved' })

      // when
      const initial = adapter.read(STORAGE_KEY)
      adapter.failWrites('quota', 1)
      const failed = adapter.write(STORAGE_KEY, 'new')
      const retried = adapter.write(STORAGE_KEY, 'new')
      const after = adapter.read(STORAGE_KEY)

      // then
      expect(initial).toEqual({ ok: true, value: 'saved' })
      expect(failed).toMatchObject({ ok: false, reason: 'quota' })
      expect(retried).toEqual({ ok: true })
      expect(after).toEqual({ ok: true, value: 'new' })
    })
  })
})
