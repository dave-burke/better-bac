import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'

import type { Clock } from '../domain/clock'
import { createMemoryStorageAdapter } from '../persistence/adapter'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'
import { useDomainStore } from './domain'
import { initializePersistence } from './persistence'

const clock: Clock = () => Temporal.Instant.fromEpochMilliseconds(TEST_NOW)

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('domain store drink restoration', () => {
  test('re-inserts a removed drink with its original BAC contribution and recalculates', () => {
    // given
    const domain = useDomainStore()
    const newest = makeDrink({
      name: 'Newest',
      bac: 0.02,
      origBac: 0.02,
      time: TEST_NOW - 600_000,
    })
    const oldest = makeDrink({
      name: 'Oldest',
      bac: 0.01,
      origBac: 0.03,
      time: TEST_NOW - 3_600_000,
    })
    domain.hydrate(makeDomainData({ drinks: [newest, oldest], bac: 0.03 }))
    domain.recalculateBac(clock)
    const before = domain.snapshot().state

    // when
    domain.removeDrinkAt(0, clock)
    expect(domain.state.drinks.map((drink) => drink.name)).toEqual(['Oldest'])
    domain.restoreDrink({ ...newest, bac: 0, origBac: newest.origBac }, clock)

    // then
    expect(domain.state).toEqual(before)
    expect(domain.state.drinks[0]?.origBac).toBe(0.02)
  })
})

describe('domain store logDrink', () => {
  test('adds the drink and upserts its favorite in one persisted write', () => {
    // given
    const pinia = createPinia()
    setActivePinia(pinia)
    const adapter = createMemoryStorageAdapter()
    initializePersistence(pinia, {
      adapter,
      clock,
      requestPersistentStorage: async () => false,
    })
    const domain = useDomainStore()
    const writesBefore = adapter.writeCount

    // when
    domain.logDrink(
      { name: 'Test Beer', abv: 5, vol: 16, units: 'oz', time: TEST_NOW - 60_000 },
      clock,
    )

    // then
    expect(domain.state.drinks[0]).toMatchObject({ name: 'Test Beer', time: TEST_NOW - 60_000 })
    expect(domain.favDrinks.find((favorite) => favorite.name === 'Test Beer')).toMatchObject({
      count: 1,
      lastTime: TEST_NOW,
      updated: TEST_NOW,
    })
    expect(adapter.writeCount).toBe(writesBefore + 1)
  })
})
