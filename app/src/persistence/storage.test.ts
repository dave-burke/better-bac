import { describe, expect, test } from 'vitest'

import type { Clock } from '../domain/clock'
import { createMemoryStorageAdapter } from './adapter'
import { createDefaultDomainData } from './defaults'
import { createEnvelope } from './snapshot'
import { load, save } from './storage'
import { STORAGE_KEY, type MigrationRegistry } from './types'

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

const clock = fixedClock(1_700_000_000_000)

function storedValue(adapter: ReturnType<typeof createMemoryStorageAdapter>): string | null {
  return adapter.values.get(STORAGE_KEY) ?? null
}

describe('storage', () => {
  describe('load', () => {
    test('returns fresh defaults without a warning or write when the key is absent', () => {
      // given
      const adapter = createMemoryStorageAdapter()

      // when
      const result = load(adapter, clock)

      // then
      expect(result).toEqual({
        status: 'empty',
        data: createDefaultDomainData(clock),
      })
      expect(adapter.writeCount).toBe(0)
      expect(storedValue(adapter)).toBeNull()
    })

    test('round-trips state, prefs, favorites, flags, drink order, and timestamps', () => {
      // given
      const data = createDefaultDomainData(clock)
      data.state = {
        bac: 0.04,
        lastUpdate: 1_700_000_123_456,
        drinks: [
          {
            name: 'Newest',
            abv: 12,
            vol: 5,
            units: 'oz',
            bac: 0.02,
            origBac: 0.03,
            bacWhenAdded: 0.01,
            time: 1_700_000_100_000,
          },
          {
            name: 'Oldest',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0,
            origBac: 0.01,
            bacWhenAdded: 0,
            time: 1_700_000_000_000,
          },
        ],
      }
      data.prefs = { ...data.prefs, theme: 'dark', height: 70 }
      data.favDrinks = [
        {
          name: 'Favorite',
          abv: 7,
          vol: 12,
          units: 'oz',
          count: 3,
          lastTime: 1_700_000_050_000,
        },
      ]
      data.flags = { welcome: true, tour: false }
      const adapter = createMemoryStorageAdapter()

      // when
      const saved = save(adapter, data)
      const result = load(adapter, clock)

      // then
      expect(saved).toEqual({ ok: true })
      expect(result).toEqual({
        status: 'ok',
        data,
        storedVersion: 1,
        migrated: false,
      })
      expect(adapter.writeCount).toBe(1)
      expect(adapter.read(STORAGE_KEY)).toEqual({
        ok: true,
        value: JSON.stringify(createEnvelope(data)),
      })
    })

    test('writes only the versioned envelope and no extra top-level fields', () => {
      // given
      const data = {
        ...createDefaultDomainData(clock),
        transientUi: { dialogOpen: true },
      } as ReturnType<typeof createDefaultDomainData>
      const adapter = createMemoryStorageAdapter()

      // when
      save(adapter, data)
      const parsed = JSON.parse(storedValue(adapter)!)

      // then
      expect(Object.keys(parsed).sort()).toEqual([
        'favDrinks',
        'flags',
        'prefs',
        'schemaVersion',
        'state',
      ])
      expect(parsed.schemaVersion).toBe(1)
      expect(parsed.state.drinks).toEqual([])
      expect(parsed.state.lastUpdate).toBe(clock().epochMilliseconds)
      expect(parsed.transientUi).toBeUndefined()
    })

    test('merges missing fields with defaults without writing', () => {
      // given
      const adapter = createMemoryStorageAdapter({
        [STORAGE_KEY]: JSON.stringify({
          schemaVersion: 1,
          prefs: { theme: 'dark' },
          flags: { welcome: true },
        }),
      })

      // when
      const result = load(adapter, clock)

      // then
      expect(result.status).toBe('ok')
      if (result.status !== 'ok') return
      expect(result.data.state).toEqual(createDefaultDomainData(clock).state)
      expect(result.data.prefs).toEqual({ ...createDefaultDomainData(clock).prefs, theme: 'dark' })
      expect(result.data.favDrinks).toEqual(createDefaultDomainData(clock).favDrinks)
      expect(result.data.flags).toEqual({ welcome: true })
      expect(adapter.writeCount).toBe(0)
    })

    test('preserves an explicitly empty favorites list', () => {
      // given
      const adapter = createMemoryStorageAdapter({
        [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, favDrinks: [] }),
      })

      // when
      const result = load(adapter, clock)

      // then
      expect(result.status).toBe('ok')
      if (result.status !== 'ok') return
      expect(result.data.favDrinks).toEqual([])
    })

    test('generates a fresh lastUpdate when a saved state omits it', () => {
      // given
      const adapter = createMemoryStorageAdapter({
        [STORAGE_KEY]: JSON.stringify({
          schemaVersion: 1,
          state: { bac: 0.02, drinks: [] },
        }),
      })

      // when
      const result = load(adapter, clock)

      // then
      expect(result.status).toBe('ok')
      if (result.status !== 'ok') return
      expect(result.data.state.bac).toBe(0.02)
      expect(result.data.state.lastUpdate).toBe(clock().epochMilliseconds)
    })

    test('treats invalid JSON as corrupt and leaves it untouched', () => {
      // given
      const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: '{not json' })

      // when
      const result = load(adapter, clock)

      // then
      expect(result).toMatchObject({ status: 'corrupt' })
      expect(adapter.writeCount).toBe(0)
      expect(storedValue(adapter)).toBe('{not json')
    })

    test('treats an invalid envelope shape as corrupt', () => {
      // given
      const adapter = createMemoryStorageAdapter({
        [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, state: { drinks: {} } }),
      })

      // when
      const result = load(adapter, clock)

      // then
      expect(result).toMatchObject({ status: 'corrupt' })
      expect(adapter.writeCount).toBe(0)
    })

    test('treats unexpected read failures as corrupt without overwriting', () => {
      // given
      const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: 'saved' })
      adapter.failReads('error')

      // when
      const result = load(adapter, clock)

      // then
      expect(result).toMatchObject({ status: 'corrupt' })
      expect(adapter.writeCount).toBe(0)
      expect(storedValue(adapter)).toBe('saved')
    })

    test('refuses to overwrite data from a newer schema version', () => {
      // given
      const stored = JSON.stringify({
        ...createEnvelope(createDefaultDomainData(clock)),
        schemaVersion: 2,
      })
      const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: stored })

      // when
      const result = load(adapter, clock)

      // then
      expect(result).toEqual({ status: 'newer-version', storedVersion: 2 })
      expect(adapter.writeCount).toBe(0)
      expect(storedValue(adapter)).toBe(stored)
    })

    test('runs migrations from a version-1 fixture', () => {
      // given
      const data = createDefaultDomainData(clock)
      data.flags = { welcome: true }
      const adapter = createMemoryStorageAdapter({
        [STORAGE_KEY]: JSON.stringify(createEnvelope(data, 1)),
      })
      const migrations: MigrationRegistry = {
        2: (envelope) => ({
          ...envelope,
          flags: { ...(envelope.flags as Record<string, boolean>), migrated: true },
        }),
      }

      // when
      const result = load(adapter, clock, { targetVersion: 2, migrations })

      // then
      expect(result.status).toBe('ok')
      if (result.status !== 'ok') return
      expect(result.migrated).toBe(true)
      expect(result.storedVersion).toBe(1)
      expect(result.data.flags).toEqual({ welcome: true, migrated: true })
      expect(adapter.writeCount).toBe(0)
    })
  })

  describe('save', () => {
    test('reports write failures without throwing', () => {
      // given
      const adapter = createMemoryStorageAdapter()
      adapter.failWrites('quota')

      // when
      const result = save(adapter, createDefaultDomainData(clock))

      // then
      expect(result).toMatchObject({ ok: false, reason: 'quota' })
    })
  })
})
