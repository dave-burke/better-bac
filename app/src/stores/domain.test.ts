import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'

import { calcBacIncrease } from '../domain/bac'
import type { Clock } from '../domain/clock'
import { createDefaultPrefs } from '../domain/defaults'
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

describe('domain store preferences', () => {
  test('recalculates existing drinks when a calculation field changes', () => {
    // given
    const domain = useDomainStore()
    const prefs = createDefaultPrefs()
    const older = makeDrink({
      name: 'Older',
      abv: 5,
      vol: 16,
      units: 'oz',
      bac: 0.01,
      origBac: 0.01,
      time: TEST_NOW - 3_600_000,
    })
    const newer = makeDrink({
      name: 'Newer',
      abv: 12,
      vol: 5,
      units: 'oz',
      bac: 0.02,
      origBac: 0.02,
      time: TEST_NOW - 600_000,
    })
    domain.hydrate(makeDomainData({ drinks: [newer, older], bac: 0.03 }))

    // when
    const issues = domain.setPrefs({ weight: 220 }, clock)

    // then
    expect(issues).toEqual([])
    expect(domain.prefs.weight).toBe(220)
    const expected = { ...prefs, weight: 220 }
    expect(domain.state.drinks.map((drink) => drink.origBac)).toEqual([
      calcBacIncrease(expected, newer),
      calcBacIncrease(expected, older),
    ])
    expect(domain.state.bac).toBeGreaterThan(0)
  })

  test('ignores invalid numeric updates without touching the last valid value', () => {
    // given
    const domain = useDomainStore()
    domain.hydrate(makeDomainData({ prefs: { height: 70 } }))

    // when
    const issues = domain.setPrefs({ height: '' }, clock)

    // then
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ field: 'height', code: 'not-a-number' })
    expect(domain.prefs.height).toBe(70)
  })

  test('does not recalculate when an update repeats the stored value', () => {
    // given
    const domain = useDomainStore()
    const drink = makeDrink({
      name: 'Beer',
      bac: 0.01,
      origBac: 0.01,
      time: TEST_NOW - 600_000,
    })
    domain.hydrate(makeDomainData({ drinks: [drink], bac: 0.01 }))
    const before = domain.snapshot()

    // when
    domain.setPrefs({ gender: 'm' }, clock)

    // then
    expect(domain.snapshot()).toEqual(before)
  })
})
