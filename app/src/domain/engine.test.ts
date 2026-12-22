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
  updateDrink,
  updateStatus,
} from './engine'
import type { BacState, Drink, DrinkDraft, Prefs } from './types'

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

const NOW = 1_705_320_000_000
const MINUTE = 60_000
const HOUR = 60 * MINUTE

function testPrefs(): Prefs {
  return {
    gender: 'm',
    height: 68,
    weight: 180,
    age: 25,
    limit: 0.08,
    units: 'imperial',
    calc: 'widmark',
    theme: 'system',
    historyMaxDays: 7,
    historyMaxLength: 30,
    alarms: false,
    customDrinkUrl: '',
    importNew: true,
    importUpdated: true,
  }
}

describe('engine', () => {
  describe('drink creation and insertion', () => {
    test('recalculates a multi-drink timeline through adds, refresh, and deletes', () => {
      // given
      const prefs = testPrefs()
      let now = NOW
      const clock = () => Temporal.Instant.fromEpochMilliseconds(now)
      const state = createDefaultState(clock)
      expect(state).toEqual({ bac: 0, lastUpdate: NOW, drinks: [] })

      // when - add drinks out of chronological order
      createAndAddDrink(
        state,
        prefs,
        { name: 'Wine', abv: 12, vol: 5, units: 'oz', time: NOW - HOUR },
        clock,
      )
      createAndAddDrink(
        state,
        prefs,
        { name: 'Beer', abv: 5, vol: 16, units: 'oz', time: NOW - 2 * HOUR },
        clock,
      )
      createAndAddDrink(
        state,
        prefs,
        { name: 'Shot', abv: 40, vol: 1.5, units: 'oz', time: NOW - 30 * MINUTE },
        clock,
      )

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Shot', 'Wine', 'Beer'])
      expect(state.bac).toBeCloseTo(0.058606209150326806, 14)
      expect(state.drinks[0]).toMatchObject({
        origBac: 0.02658186274509804,
        bac: 0.02658186274509804,
        bacWhenAdded: 0.03952434640522876,
      })
      expect(state.drinks[1]).toMatchObject({
        origBac: 0.026581862745098037,
        bac: 0.026581862745098037,
        bacWhenAdded: 0.020442483660130725,
      })
      expect(state.drinks[2]).toMatchObject({
        origBac: 0.035442483660130725,
        bac: 0.005442483660130726,
        bacWhenAdded: 0,
      })

      // when - refresh after 15 minutes
      now += 15 * MINUTE
      refresh(state, clock)

      // then
      expect(state.bac).toBeCloseTo(0.05485620915032681, 14)
      expect(state.lastUpdate).toBe(now)
      expect(state.drinks.map((drink) => drink.bac)).toEqual([
        0.02658186274509804, 0.026581862745098037, 0.001692483660130726,
      ])

      // when - delete the middle drink
      removeDrink(state, 1, clock)

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Shot', 'Beer'])
      expect(state.bac).toBeCloseTo(0.02827434640522877, 14)
      expect(state.drinks[0]!.bacWhenAdded).toBeCloseTo(0.012942483660130726, 14)
      expect(state.drinks[1]!.bac).toBeCloseTo(0.001692483660130726, 14)

      // when - refresh after another hour
      now += HOUR
      refresh(state, clock)

      // then
      expect(state.bac).toBeCloseTo(0.01327434640522877, 14)
      expect(state.drinks.map((drink) => drink.bac)).toEqual([0.013274346405228767, 0])

      // when - delete the oldest, then the last remaining drink
      removeDrink(state, 1, clock)
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Shot'])
      removeDrink(state, 0, clock)

      // then
      expect(state).toEqual({ bac: 0, lastUpdate: now, drinks: [] })
    })

    test('adds drinks newest-first regardless of insertion order', () => {
      // given
      const prefs = testPrefs()
      const now = NOW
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
      const prefs = testPrefs()
      const now = NOW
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
      const prefs = testPrefs()
      const now = NOW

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
      const prefs = testPrefs()
      const now = NOW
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
    test('replays the full timeline and applies direct decay', () => {
      // given
      const state: BacState = {
        bac: 0.5,
        lastUpdate: NOW - 5 * MINUTE,
        drinks: [
          {
            name: 'Newest',
            abv: 40,
            vol: 1.5,
            units: 'oz',
            bac: 0.02658186274509804,
            origBac: 0.02658186274509804,
            bacWhenAdded: 0,
            time: NOW - 10 * MINUTE,
          },
          {
            name: 'Middle',
            abv: 12,
            vol: 5,
            units: 'oz',
            bac: 0.026581862745098037,
            origBac: 0.026581862745098037,
            bacWhenAdded: 0,
            time: NOW - 90 * MINUTE,
          },
          {
            name: 'Old',
            abv: 5,
            vol: 16,
            units: 'oz',
            bac: 0.035442483660130725,
            origBac: 0.035442483660130725,
            bacWhenAdded: 0,
            time: NOW - 3 * HOUR,
          },
        ],
      }

      // when
      recalculate(state, fixedClock(NOW))

      // then
      expect(state.bac).toBeCloseTo(0.0436062091503268, 14)
      expect(state.lastUpdate).toBe(NOW)
      expect(state.drinks).toMatchObject([
        {
          bac: 0.02658186274509804,
          origBac: 0.02658186274509804,
          bacWhenAdded: 0.019524346405228765,
        },
        {
          bac: 0.017024346405228766,
          origBac: 0.026581862745098037,
          bacWhenAdded: 0.012942483660130726,
        },
        {
          bac: 0,
          origBac: 0.035442483660130725,
          bacWhenAdded: 0,
        },
      ])

      // when
      soberUp(state, 20 * MINUTE)

      // then
      expect(state.bac).toBeCloseTo(0.0386062091503268, 14)
      expect(state.drinks.map((drink) => drink.bac)).toEqual([
        0.02658186274509804, 0.012024346405228767, 0,
      ])
      expect(state.lastUpdate).toBe(NOW)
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
    test('removes the newest drink and recalculates the remaining timeline', () => {
      // given
      const now = NOW
      const state = createDefaultState(fixedClock(now))
      createAndAddDrink(
        state,
        testPrefs(),
        { name: 'Older', abv: 5, vol: 16, units: 'oz', time: now - 2 * HOUR },
        fixedClock(now),
      )
      createAndAddDrink(
        state,
        testPrefs(),
        { name: 'Newest', abv: 40, vol: 1.5, units: 'oz', time: now - HOUR },
        fixedClock(now),
      )

      // when
      removeDrink(state, 0, fixedClock(now))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Older'])
      expect(state.drinks[0]!.origBac).toBeCloseTo(0.035442483660130725, 14)
      expect(state.drinks[0]!.bacWhenAdded).toBe(0)
      expect(state.bac).toBeCloseTo(state.drinks[0]!.bac, 14)
    })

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
    test('keeps history exactly at the age cutoff and prunes everything after older history', () => {
      // given
      const cutoff = NOW - 7 * 24 * HOUR
      const state: BacState = {
        bac: 0,
        lastUpdate: NOW,
        drinks: [
          historyDrink('At cutoff', cutoff),
          historyDrink('One millisecond too old', cutoff - 1),
          historyDrink('Also removed', cutoff - 1000),
        ],
      }

      // when
      cleanHistory(state, testPrefs(), fixedClock(NOW))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['At cutoff'])
    })

    test('keeps active drinks even when they are older than the age limit', () => {
      // given
      const state: BacState = {
        bac: 0.02,
        lastUpdate: NOW,
        drinks: [
          historyDrink('Recent history', NOW - HOUR),
          historyDrink('Still active', NOW - 30 * 24 * HOUR, 0.02),
        ],
      }

      // when
      cleanHistory(state, testPrefs(), fixedClock(NOW))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Recent history', 'Still active'])
    })

    test('keeps only the configured number of history entries', () => {
      // given
      const state: BacState = {
        bac: 0.02,
        lastUpdate: NOW,
        drinks: [
          historyDrink('Active', NOW - HOUR, 0.02),
          historyDrink('History 1', NOW - 2 * HOUR),
          historyDrink('History 2', NOW - 3 * HOUR),
          historyDrink('History 3', NOW - 4 * HOUR),
          historyDrink('History 4', NOW - 5 * HOUR),
        ],
      }
      const prefs = { ...testPrefs(), historyMaxLength: 2 }

      // when
      cleanHistory(state, prefs, fixedClock(NOW))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Active', 'History 1', 'History 2'])
    })

    test('removes all history when historyMaxLength is zero but retains active drinks', () => {
      // given
      const state: BacState = {
        bac: 0.02,
        lastUpdate: NOW,
        drinks: [
          historyDrink('Active', NOW - HOUR, 0.02),
          historyDrink('History 1', NOW - 2 * HOUR),
          historyDrink('History 2', NOW - 3 * HOUR),
        ],
      }
      const prefs = { ...testPrefs(), historyMaxLength: 0 }

      // when
      cleanHistory(state, prefs, fixedClock(NOW))

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Active'])
    })

    test('treats historyMaxDays zero as an immediate age cutoff', () => {
      // given
      const state: BacState = {
        bac: 0,
        lastUpdate: NOW,
        drinks: [historyDrink('Earlier today', NOW - 1)],
      }
      const prefs = { ...testPrefs(), historyMaxDays: 0 }

      // when
      cleanHistory(state, prefs, fixedClock(NOW))

      // then
      expect(state.drinks).toEqual([])
    })

    test('leaves state untouched when no history qualifies for cleanup', () => {
      // given
      const state: BacState = {
        bac: 0,
        lastUpdate: NOW,
        drinks: [historyDrink('Recent', NOW - HOUR)],
      }
      const before = clone(state)

      // when
      cleanHistory(state, testPrefs(), fixedClock(NOW))

      // then
      expect(state).toEqual(before)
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

  describe('updateDrink', () => {
    const beer = { name: 'Beer', abv: 5, vol: 16, units: 'oz' as const }
    const clock = fixedClock(NOW)

    function logged(drafts: DrinkDraft[]): BacState {
      const state = createDefaultState(clock)
      for (const draft of drafts) {
        createAndAddDrink(state, testPrefs(), draft, clock)
      }
      return state
    }

    test('matches a history originally logged with the corrected serving', () => {
      // given
      const older = { ...beer, name: 'Older', time: NOW - 2 * HOUR }
      const newer = { ...beer, name: 'Newer', time: NOW - HOUR }
      const state = logged([older, newer])
      const corrected = { ...older, abv: 8, vol: 20 }

      // when
      updateDrink(state, testPrefs(), 1, corrected, clock)

      // then
      expect(state).toEqual(logged([corrected, newer]))
    })

    test('re-sorts the list when the time changes', () => {
      // given
      const first = { ...beer, name: 'First', time: NOW - 2 * HOUR }
      const second = { ...beer, name: 'Second', time: NOW - HOUR }
      const state = logged([first, second])
      const moved = { ...first, time: NOW - 30 * MINUTE }

      // when
      updateDrink(state, testPrefs(), 1, moved, clock)

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['First', 'Second'])
      expect(state).toEqual(logged([second, moved]))
    })

    test('keeps the position among equal timestamps when the time is unchanged', () => {
      // given
      const time = NOW - HOUR
      const state = logged(['A', 'B', 'C'].map((name) => ({ ...beer, name, time })))

      // when
      updateDrink(state, testPrefs(), 0, { ...beer, name: 'Edited', time }, clock)

      // then
      expect(state.drinks.map((drink) => drink.name)).toEqual(['Edited', 'B', 'C'])
    })

    test.each([-1, 1, 0.5, Number.NaN])('ignores invalid index %s', (index) => {
      // given
      const state = logged([{ ...beer, time: NOW - HOUR }])
      const before = clone(state)

      // when
      updateDrink(state, testPrefs(), index, { ...beer, name: 'Edited' }, clock)

      // then
      expect(state).toEqual(before)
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

function historyDrink(name: string, time: number, bac = 0): Drink {
  return {
    name,
    abv: 5,
    vol: 16,
    units: 'oz',
    bac,
    origBac: 0.01,
    bacWhenAdded: 0,
    time,
  }
}
