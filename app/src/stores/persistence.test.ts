import { createPinia, disposePinia } from 'pinia'
import { describe, expect, test, vi } from 'vitest'

import type { Clock } from '../domain/clock'
import { createMemoryStorageAdapter } from '../persistence/adapter'
import { createDefaultDomainData } from '../persistence/defaults'
import { createEnvelope } from '../persistence/snapshot'
import { STORAGE_KEY, type MigrationRegistry, type StorageAdapter } from '../persistence/types'
import { useDomainStore } from './domain'
import { initializePersistence, usePersistenceStore, type PersistenceOptions } from './persistence'

const NOW = 1_700_000_000_000

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

function seed(data: ReturnType<typeof createDefaultDomainData>, version = 1) {
  return createMemoryStorageAdapter({
    [STORAGE_KEY]: JSON.stringify(createEnvelope(data, version)),
  })
}

function setup(adapter: StorageAdapter, options: Omit<PersistenceOptions, 'adapter'> = {}) {
  const pinia = createPinia()
  initializePersistence(pinia, { clock: fixedClock(NOW), ...options, adapter })
  return {
    adapter,
    pinia,
    domain: useDomainStore(pinia),
    persistence: usePersistenceStore(pinia),
  }
}

function storedEnvelope(adapter: StorageAdapter): Record<string, unknown> {
  const read = adapter.read(STORAGE_KEY)
  if (!read.ok || read.value === null) {
    throw new Error('Expected a stored envelope')
  }
  return JSON.parse(read.value)
}

describe('persistence store', () => {
  test('hydrates fresh defaults without writing when storage is empty', () => {
    // given
    const adapter = createMemoryStorageAdapter()

    // when
    const { domain, persistence } = setup(adapter)

    // then
    expect(persistence.startupState).toBe('ready')
    expect(persistence.warning).toBeNull()
    expect(domain.snapshot()).toEqual(createDefaultDomainData(fixedClock(NOW)))
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: null })
    expect(adapter.writeCount).toBe(0)
  })

  test('hydrates a saved envelope without writing it back', () => {
    // given
    const data = createDefaultDomainData(fixedClock(NOW))
    data.prefs.theme = 'dark'
    data.flags = { welcome: true }
    const adapter = seed(data)

    // when
    const { domain, persistence } = setup(adapter)

    // then
    expect(persistence.startupState).toBe('ready')
    expect(domain.snapshot()).toEqual(data)
    expect(adapter.writeCount).toBe(0)
  })

  test('writes synchronously after domain mutations and omits transient state', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain } = setup(adapter)

    // when
    domain.setFlag('welcome')
    domain.updatePrefs({ height: 70 })
    domain.addDrink({ name: 'Beer', abv: 5, vol: 12, units: 'oz' }, fixedClock(NOW + 1_000))

    // then
    expect(adapter.writeCount).toBe(3)
    const envelope = storedEnvelope(adapter)
    expect(Object.keys(envelope).sort()).toEqual([
      'favDrinks',
      'flags',
      'prefs',
      'schemaVersion',
      'state',
    ])
    expect(envelope.flags).toEqual({ welcome: true })
    expect((envelope.prefs as { height: number }).height).toBe(70)
    expect((envelope.state as { drinks: unknown[] }).drinks).toHaveLength(1)
  })

  test('retries a transient write failure from memory without warning', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, persistence } = setup(adapter)
    adapter.failWrites('error', 1)

    // when
    domain.setFlag('welcome')

    // then
    expect(adapter.writeCount).toBe(1)
    expect(persistence.warning).toBeNull()
    expect(storedEnvelope(adapter).flags).toEqual({ welcome: true })
  })

  test('warns after a persistent write failure while keeping memory authoritative', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, persistence } = setup(adapter)
    adapter.failWrites('quota')

    // when
    domain.setFlag('welcome')

    // then
    expect(adapter.writeCount).toBe(0)
    expect(persistence.warning?.kind).toBe('quota')
    expect(domain.hasFlag('welcome')).toBe(true)

    // when storage recovers
    adapter.clearFailures()
    domain.setFlag('tour')

    // then
    expect(adapter.writeCount).toBe(1)
    expect(persistence.warning).toBeNull()
    expect(storedEnvelope(adapter).flags).toEqual({ welcome: true, tour: true })
  })

  test('runs from defaults in memory when storage is unavailable', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    adapter.failReads('unavailable')
    adapter.failWrites('unavailable')

    // when
    const { domain, persistence } = setup(adapter)

    // then
    expect(persistence.startupState).toBe('ready')
    expect(persistence.warning?.kind).toBe('unavailable')
    expect(domain.snapshot()).toEqual(createDefaultDomainData(fixedClock(NOW)))
    expect(adapter.writeCount).toBe(0)
  })

  test('blocks hydration on corrupt data and writes nothing before confirmation', () => {
    // given
    const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: '{bad json' })

    // when
    const { persistence } = setup(adapter)

    // then
    expect(persistence.startupState).toBe('corrupt')
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: '{bad json' })
  })

  test('stopping after corrupt data leaves the stored value untouched', () => {
    // given
    const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: '{bad json' })
    const { persistence } = setup(adapter)

    // when
    persistence.haltStartup()

    // then
    expect(persistence.startupState).toBe('halted')
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: '{bad json' })
  })

  test('confirmed overwrite replaces corrupt data with defaults', () => {
    // given
    const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: '{bad json' })
    const { domain, persistence } = setup(adapter)

    // when
    persistence.confirmOverwriteWithDefaults()

    // then
    expect(persistence.startupState).toBe('ready')
    expect(adapter.writeCount).toBe(1)
    expect(domain.snapshot()).toEqual(createDefaultDomainData(fixedClock(NOW)))
    const envelope = storedEnvelope(adapter)
    expect(envelope.schemaVersion).toBe(1)
    expect(envelope.state).toEqual(createDefaultDomainData(fixedClock(NOW)).state)
  })

  test('refuses to overwrite or hydrate data from a newer schema version', () => {
    // given
    const newer = JSON.stringify({
      ...createEnvelope(createDefaultDomainData(fixedClock(NOW))),
      schemaVersion: 2,
    })
    const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: newer })

    // when
    const { domain, persistence } = setup(adapter)
    domain.setFlag('welcome')

    // then
    expect(persistence.startupState).toBe('newer-version')
    expect(persistence.storedVersion).toBe(2)
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: newer })
  })

  test('persists a migrated envelope after hydration', () => {
    // given
    const data = createDefaultDomainData(fixedClock(NOW))
    data.flags = { welcome: true }
    const adapter = seed(data, 1)
    const migrations: MigrationRegistry = {
      2: (envelope) => ({
        ...envelope,
        flags: { ...(envelope.flags as Record<string, boolean>), migrated: true },
      }),
    }

    // when
    const { domain } = setup(adapter, { targetVersion: 2, migrations })

    // then
    expect(adapter.writeCount).toBe(1)
    expect(storedEnvelope(adapter).schemaVersion).toBe(2)
    expect(domain.hasFlag('migrated')).toBe(true)
  })

  test('re-saves the in-memory state when storage becomes corrupt after hydration', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, persistence } = setup(adapter)
    domain.setFlag('welcome')
    adapter.values.set(STORAGE_KEY, '{corrupt later')

    // when
    persistence.reconcileStorage()

    // then
    expect(adapter.writeCount).toBe(2)
    expect(storedEnvelope(adapter).flags).toEqual({ welcome: true })
  })

  test('does not overwrite a newer envelope discovered after hydration', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, persistence } = setup(adapter)
    domain.setFlag('welcome')
    const newer = JSON.stringify({
      ...createEnvelope(createDefaultDomainData(fixedClock(NOW))),
      schemaVersion: 2,
    })
    adapter.values.set(STORAGE_KEY, newer)

    // when
    persistence.reconcileStorage()
    domain.setFlag('tour')

    // then
    expect(persistence.warning?.kind).toBe('newer-version')
    expect(adapter.writeCount).toBe(1)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: newer })
  })

  test('consumes a first-launch flag only once', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain } = setup(adapter)

    // when
    const first = domain.consumeFirstLaunchFlag('welcome-message')
    const second = domain.consumeFirstLaunchFlag('welcome-message')

    // then
    expect(first).toBe(true)
    expect(second).toBe(false)
    expect(domain.hasFlag('welcome-message')).toBe(true)
    expect(adapter.writeCount).toBe(1)
    expect(storedEnvelope(adapter).flags).toEqual({ 'welcome-message': true })
  })

  test('treats an unexpected read failure as corrupt and stops before hydration', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    adapter.failReads('error')

    // when
    const { persistence } = setup(adapter)

    // then
    expect(persistence.startupState).toBe('corrupt')
    expect(persistence.warning).toBeNull()
    expect(adapter.writeCount).toBe(0)
  })

  test('cleans up subscriptions and listeners when the Pinia instance is disposed', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, pinia } = setup(adapter)
    domain.setFlag('welcome')
    const removeListener = vi.spyOn(document, 'removeEventListener')

    // when
    disposePinia(pinia)
    adapter.values.set(STORAGE_KEY, '{bad json')
    document.dispatchEvent(new Event('visibilitychange'))

    // then
    expect(removeListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
    expect(adapter.writeCount).toBe(1)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: '{bad json' })
    removeListener.mockRestore()
  })

  test('does not persist untouched defaults when storage is still empty on reconcile', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { persistence } = setup(adapter)

    // when
    persistence.reconcileStorage()

    // then
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: null })
  })

  test('does not restore a dismissed warning when unavailable storage is unchanged', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    adapter.failReads('unavailable')
    adapter.failWrites('unavailable')
    const { persistence } = setup(adapter)
    persistence.dismissWarning()

    // when
    persistence.reconcileStorage()

    // then
    expect(persistence.warning).toBeNull()
    expect(adapter.writeCount).toBe(0)
  })

  test('restores a previously saved envelope that disappears from storage', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, persistence } = setup(adapter)
    domain.setFlag('welcome')
    adapter.values.delete(STORAGE_KEY)

    // when
    persistence.reconcileStorage()

    // then
    expect(adapter.writeCount).toBe(2)
    expect(storedEnvelope(adapter).flags).toEqual({ welcome: true })
  })

  test('retries unsaved changes on reconcile after storage recovers', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { domain, persistence } = setup(adapter)
    adapter.failWrites('error')
    domain.setFlag('welcome')
    adapter.clearFailures()

    // when
    persistence.reconcileStorage()

    // then
    expect(persistence.warning).toBeNull()
    expect(storedEnvelope(adapter).flags).toEqual({ welcome: true })
  })

  test('marks fresh defaults for profile setup and persists when setup completes', () => {
    // given
    const adapter = createMemoryStorageAdapter()
    const { persistence } = setup(adapter)
    expect(persistence.needsProfileSetup).toBe(true)
    expect(adapter.writeCount).toBe(0)

    // when
    persistence.completeProfileSetup()

    // then
    expect(persistence.needsProfileSetup).toBe(false)
    expect(adapter.writeCount).toBe(1)

    // when the next launch loads the stored envelope
    const next = setup(adapter)

    // then
    expect(next.persistence.startupState).toBe('ready')
    expect(next.persistence.needsProfileSetup).toBe(false)
  })

  test('does not require profile setup when stored data loads', () => {
    // given
    const adapter = seed(createDefaultDomainData(fixedClock(NOW)))

    // when
    const { persistence } = setup(adapter)

    // then
    expect(persistence.needsProfileSetup).toBe(false)
  })

  test('requires profile setup after a confirmed corrupt-data reset', () => {
    // given
    const adapter = createMemoryStorageAdapter({ [STORAGE_KEY]: '{bad json' })
    const { persistence } = setup(adapter)
    expect(persistence.needsProfileSetup).toBe(false)

    // when
    persistence.confirmOverwriteWithDefaults()

    // then
    expect(persistence.needsProfileSetup).toBe(true)
    expect(adapter.writeCount).toBe(1)

    // when
    persistence.completeProfileSetup()

    // then
    expect(persistence.needsProfileSetup).toBe(false)
    expect(adapter.writeCount).toBe(1)
  })

  test('persists a prefs change and drink recalculation with one write', () => {
    // given
    const data = createDefaultDomainData(fixedClock(NOW))
    data.state.drinks = [
      {
        name: 'Beer',
        abv: 5,
        vol: 16,
        units: 'oz',
        bac: 0.02,
        origBac: 0.02,
        bacWhenAdded: 0,
        time: NOW - 600_000,
      },
    ]
    data.state.bac = 0.02
    const adapter = seed(data)
    const { domain } = setup(adapter)

    // when
    domain.setPrefs({ weight: 220 }, fixedClock(NOW))

    // then
    expect(adapter.writeCount).toBe(1)
    const envelope = storedEnvelope(adapter)
    expect((envelope.prefs as { weight: number }).weight).toBe(220)
    const drinks = (envelope.state as { drinks: Array<{ origBac: number }> }).drinks
    expect(drinks[0]?.origBac).not.toBe(0.02)
  })
})
