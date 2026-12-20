import { describe, expect, test } from 'vitest'

import { calcBacIncrease } from './bac'
import type { Clock } from './clock'
import { createDefaultPrefs, createDefaultState } from './defaults'
import {
  addDrink,
  cleanHistory,
  createAndAddDrink,
  createDrink,
  getTimeSinceLastUpdate,
  recalculate,
  recalculateForPrefs,
  refresh,
  removeDrink,
  soberUp,
  updateStatus,
} from './engine'
import legacy from './fixtures/legacy-parity.json'
import type { BacState, Drink, Prefs } from './types'

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

type SequenceStep = {
  action: string
  state: BacState
}

type SequenceFixture = {
  startNow: number
  prefs: Prefs
  steps: SequenceStep[]
}

type RecalculateFixture = {
  startNow: number
  prefs: Prefs
  input: BacState
  afterRecalculate: BacState
  afterSoberUp: { now: number; state: BacState }
}

type CleanHistoryCase = {
  name: string
  now: number
  prefs: Prefs
  before: BacState
  after: BacState
}

const engineFixtures = legacy.engine as unknown as {
  sequence: SequenceFixture
  recalculate: RecalculateFixture
  cleanHistory: CleanHistoryCase[]
}

describe('engine', () => {
  describe('drink creation and insertion', () => {
    test('reproduces the legacy multi-drink sequence, refresh, delete, and clear', () => {
      // given
      const { startNow, prefs, steps } = engineFixtures.sequence
      let now = startNow
      const clock = () => Temporal.Instant.fromEpochMilliseconds(now)
      const state = createDefaultState(clock)
      const initial = steps[0]!

      // when / then - initial state
      expect(state).toEqual(initial.state)

      const addSteps = [
        {
          action: 'add wine (1h ago)',
          draft: {
            name: 'Wine (generic)',
            abv: 12,
            vol: 5,
            units: 'oz' as const,
            time: startNow - 60 * 60 * 1000,
          },
        },
        {
          action: 'add beer (2h ago)',
          draft: {
            name: 'Beer (generic)',
            abv: 5,
            vol: 16,
            units: 'oz' as const,
            time: startNow - 2 * 60 * 60 * 1000,
          },
        },
        {
          action: 'add shot (30m ago)',
          draft: {
            name: 'Shot (generic)',
            abv: 40,
            vol: 1.5,
            units: 'oz' as const,
            time: startNow - 30 * 60 * 1000,
          },
        },
      ]

      for (const { action, draft } of addSteps) {
        // when
        createAndAddDrink(state, prefs, draft, clock)

        // then
        const expected = steps.find((step) => step.action === action)!
        expect(state).toEqual(expected.state)
      }

      // when - refresh
      now += 15 * 60 * 1000
      refresh(state, clock)

      // then
      expect(state).toEqual(steps.find((step) => step.action === 'refresh +15m')!.state)

      // when - delete
      removeDrink(state, 1, clock)

      // then
      expect(state).toEqual(steps.find((step) => step.action === 'delete index 1')!.state)

      // when - refresh again
      now += 60 * 60 * 1000
      refresh(state, clock)

      // then
      expect(state).toEqual(steps.find((step) => step.action === 'refresh +1h')!.state)
    })

    test('adds drinks newest-first regardless of insertion order', () => {
      // given
      const prefs = engineFixtures.sequence.prefs
      const now = engineFixtures.sequence.startNow
      const state = createDefaultState(fixedClock(now))
      const older = createDrinkForTest(prefs, 'Older', now - 3600000)
      const newer = createDrinkForTest(prefs, 'Newer', now - 1800000)
      const newest = createDrinkForTest(prefs, 'Newest', now - 60000)

      // when
      addDrink(state, older, fixedClock(now))
      addDrink(state, newest, fixedClock(now))
      addDrink(state, newer, fixedClock(now))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Newest', 'Newer', 'Older'])
    })

    test('inserts drinks with equal timestamps after the existing entries', () => {
      // given
      const prefs = engineFixtures.sequence.prefs
      const now = engineFixtures.sequence.startNow
      const state = createDefaultState(fixedClock(now))
      const time = now - 1000
      const first = createDrinkForTest(prefs, 'First', time)
      const second = createDrinkForTest(prefs, 'Second', time)
      const third = createDrinkForTest(prefs, 'Third', time)

      // when
      addDrink(state, first, fixedClock(now))
      addDrink(state, second, fixedClock(now))
      addDrink(state, third, fixedClock(now))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['First', 'Second', 'Third'])
    })

    test('uses the injected clock when a new drink has no time', () => {
      // given
      const prefs = engineFixtures.sequence.prefs
      const now = engineFixtures.sequence.startNow

      // when
      const drink = createDrink(
        prefs,
        { name: 'Beer', abv: 5, vol: 16, units: 'oz' },
        fixedClock(now),
      )

      // then
      expect(drink.time).toBe(now)
    })

    test('keeps origBac, bacWhenAdded, bac, and time consistent', () => {
      // given
      const prefs = engineFixtures.sequence.prefs
      const now = engineFixtures.sequence.startNow
      const state = createDefaultState(fixedClock(now))

      // when
      const drink = createAndAddDrink(
        state,
        prefs,
        { name: 'Beer', abv: 5, vol: 16, units: 'oz', time: now - 3600000 },
        fixedClock(now),
      )

      // then
      const stored = state.drinks[0]!
      expect(stored).toBe(drink)
      expect(stored.origBac).toBeGreaterThan(0)
      expect(stored.bac).toBeLessThan(stored.origBac)
      expect(stored.bacWhenAdded).toBe(0)
      expect(stored.time).toBe(now - 3600000)
      expect(state.bac).toBe(stored.bac)
    })
  })

  describe('recalculate and soberUp', () => {
    test('matches the legacy recalculate and direct soberUp results', () => {
      // given
      const fixture = engineFixtures.recalculate
      const state = clone(fixture.input)
      const now = fixture.startNow

      // when
      recalculate(state, fixedClock(now))

      // then
      expect(state).toEqual(fixture.afterRecalculate)

      // when
      soberUp(state, 20 * 60 * 1000)

      // then
      expect(state).toEqual(fixture.afterSoberUp.state)
    })

    test('recomputes stale per-drink BAC fields from origBac', () => {
      // given
      const now = 1705320000000
      const state: BacState = {
        bac: 99,
        lastUpdate: now - 5000,
        drinks: [
          {
            name: 'Newest',
            abv: 40,
            vol: 1.5,
            units: 'oz',
            bac: 0.001,
            origBac: 0.02,
            bacWhenAdded: 5,
            time: now - 1000,
          },
          {
            name: 'Oldest',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0.001,
            origBac: 0.03,
            bacWhenAdded: 7,
            time: now - 2000,
          },
        ],
      }

      // when
      recalculate(state, fixedClock(now))

      // then
      const decay = 0.015 * (1000 / 3600000)
      expect(state.drinks[0]!.bac).toBe(0.02)
      expect(state.drinks[0]!.bacWhenAdded).toBeCloseTo(0.03 - decay, 12)
      expect(state.drinks[1]!.bac).toBeCloseTo(0.03 - 2 * decay, 12)
      expect(state.drinks[1]!.bacWhenAdded).toBe(0)
      expect(state.bac).toBeCloseTo(0.05 - 2 * decay, 12)
      expect(state.lastUpdate).toBe(now)
    })

    test('handles an empty state', () => {
      // given
      const now = 1705320000000
      const state: BacState = { bac: 0.2, lastUpdate: now - 1000, drinks: [] }

      // when
      recalculate(state, fixedClock(now))

      // then
      expect(state).toEqual({ bac: 0, lastUpdate: now, drinks: [] })
    })

    test('never lets BAC drop below zero', () => {
      // given
      const state: BacState = {
        bac: 0.001,
        lastUpdate: 0,
        drinks: [
          {
            name: 'Beer',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0.001,
            origBac: 0.02,
            bacWhenAdded: 0,
            time: 0,
          },
        ],
      }

      // when
      soberUp(state, 24 * 60 * 60 * 1000)

      // then
      expect(state.bac).toBe(0)
      expect(state.drinks[0]!.bac).toBe(0)
    })

    test('advances lastUpdate when measuring elapsed time', () => {
      // given
      const state: BacState = { bac: 0, lastUpdate: 1000, drinks: [] }

      // when
      const elapsed = getTimeSinceLastUpdate(state, fixedClock(5000))

      // then
      expect(elapsed).toBe(4000)
      expect(state.lastUpdate).toBe(5000)
    })
  })

  describe('high-level zero-BAC cleanup', () => {
    test('clears drinks and BAC when rounded BAC is zero', () => {
      // given
      const now = 1705320000000
      const state: BacState = {
        bac: 0.00001,
        lastUpdate: now,
        drinks: [
          {
            name: 'Trace',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0.00001,
            origBac: 0.00001,
            bacWhenAdded: 0,
            time: now,
          },
        ],
      }

      // when
      refresh(state, fixedClock(now))

      // then
      expect(state.bac).toBe(0)
      expect(state.drinks[0]!.bac).toBe(0)
      expect(state.drinks).toHaveLength(1)
    })

    test('updateStatus is a no-op for a positive rounded BAC', () => {
      // given
      const state: BacState = {
        bac: 0.02,
        lastUpdate: 0,
        drinks: [
          {
            name: 'Beer',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0.02,
            origBac: 0.02,
            bacWhenAdded: 0,
            time: 0,
          },
        ],
      }

      // when
      updateStatus(state)

      // then
      expect(state.bac).toBe(0.02)
      expect(state.drinks[0]!.bac).toBe(0.02)
    })
  })

  describe('removeDrink', () => {
    test('ignores invalid indices instead of removing a different drink', () => {
      // given
      const now = 1705320000000
      const state: BacState = {
        bac: 0.03,
        lastUpdate: now,
        drinks: [
          {
            name: 'Newest',
            abv: 40,
            vol: 1.5,
            units: 'oz',
            bac: 0.01,
            origBac: 0.02,
            bacWhenAdded: 0.02,
            time: now - 1000,
          },
          {
            name: 'Oldest',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0.02,
            origBac: 0.03,
            bacWhenAdded: 0,
            time: now - 2000,
          },
        ],
      }
      const before = clone(state)

      // when / then
      for (const index of [-1, state.drinks.length, 1.5]) {
        removeDrink(state, index, fixedClock(now))
        expect(state).toEqual(before)
      }
    })
  })

  describe('cleanHistory', () => {
    test('matches legacy startup history cleanup boundaries', () => {
      // given
      const cases = engineFixtures.cleanHistory

      // when / then
      for (const { now, prefs, before, after } of cases) {
        const state = clone(before)
        cleanHistory(state, prefs, fixedClock(now))
        expect(state).toEqual(after)
      }
    })
  })

  describe('recalculateForPrefs', () => {
    const now = 1_705_320_000_000

    function buildState(prefs: Prefs): BacState {
      const state = createDefaultState(fixedClock(now))
      createAndAddDrink(
        state,
        prefs,
        { name: 'Beer', abv: 5, vol: 16, units: 'oz', time: now - 2 * 3_600_000 },
        fixedClock(now),
      )
      createAndAddDrink(
        state,
        prefs,
        { name: 'Wine', abv: 12, vol: 5, units: 'oz', time: now - 1_800_000 },
        fixedClock(now),
      )
      return state
    }

    test('recomputes origBac, per-drink BAC, and total BAC after profile changes', () => {
      // given
      const basePrefs: Prefs = { ...createDefaultPrefs(), calc: 'watson' }
      const changes: Array<Partial<Prefs>> = [
        { gender: 'f' },
        { weight: 220 },
        { height: 180 },
        { age: 50 },
        { units: 'metric' },
        { calc: 'widmark' },
      ]

      for (const change of changes) {
        const state = buildState(basePrefs)
        const changedPrefs = { ...basePrefs, ...change }

        // when
        recalculateForPrefs(state, changedPrefs, fixedClock(now))

        // then
        const expected = buildState(basePrefs)
        for (const drink of expected.drinks) {
          drink.origBac = calcBacIncrease(changedPrefs, drink)
        }
        recalculate(expected, fixedClock(now))
        updateStatus(expected)
        expect(state).toEqual(expected)
      }
    })

    test('leaves no stale BAC when the drink list is empty', () => {
      // given
      const state: BacState = { bac: 0.2, lastUpdate: now - 1000, drinks: [] }

      // when
      recalculateForPrefs(state, createDefaultPrefs(), fixedClock(now))

      // then
      expect(state).toEqual({ bac: 0, lastUpdate: now, drinks: [] })
    })
  })
})

function createDrinkForTest(prefs: Prefs, name: string, time: number): Drink {
  const bac = prefs.calc === 'watson' ? 0.02 : 0.01
  return {
    name,
    abv: 5,
    vol: 16,
    units: 'oz',
    bac,
    origBac: bac,
    bacWhenAdded: 0,
    time,
  }
}
