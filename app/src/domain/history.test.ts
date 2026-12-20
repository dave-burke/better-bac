import { describe, expect, test } from 'vitest'

import {
  divideHistory,
  formatBacDelta,
  formatTimeToProcess,
  statusTimes,
  timeToLimit,
  timeToZero,
} from './history'
import type { BacState, Drink, Prefs } from './types'

function makeDrink(overrides: Partial<Drink> = {}): Drink {
  return {
    name: 'Beer',
    abv: 5,
    vol: 16,
    units: 'oz',
    bac: 0,
    origBac: 0,
    bacWhenAdded: 0,
    time: 0,
    ...overrides,
  }
}

function makeState(overrides: Partial<BacState> = {}): BacState {
  return {
    bac: 0,
    lastUpdate: 0,
    drinks: [],
    ...overrides,
  }
}

function makePrefs(overrides: Partial<Prefs> = {}): Prefs {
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
    ...overrides,
  }
}

describe('history', () => {
  describe('divideHistory', () => {
    test('returns undefined for a missing item', () => {
      // given
      const item = undefined

      // when
      const result = divideHistory(item)

      // then
      expect(result).toBeUndefined()
    })

    test('classifies out-of-system, being-processed, and in-system drinks', () => {
      // given
      const drinks = [
        makeDrink({ bac: 0, origBac: 0.02 }),
        makeDrink({ bac: 0.01, origBac: 0.02 }),
        makeDrink({ bac: 0.02, origBac: 0.02 }),
      ]

      // when
      const statuses = drinks.map((drink) => divideHistory(drink))

      // then
      expect(statuses).toEqual(['Out of your system', 'Being processed', 'In your system'])
    })
  })

  describe('formatBacDelta', () => {
    test('rounds the BAC before and after adding the drink to four decimals', () => {
      // given
      const drink = makeDrink({
        bacWhenAdded: 0.020442483660130725,
        origBac: 0.026581862745098037,
      })

      // when
      const result = formatBacDelta(drink)

      // then
      expect(result).toBe('0.0204->0.047')
    })

    test('formats a zero starting BAC and rounds the resulting BAC', () => {
      // given
      const drink = makeDrink({ bacWhenAdded: 0, origBac: 0.026581862745098037 })

      // when
      const result = formatBacDelta(drink)

      // then
      expect(result).toBe('0->0.0266')
    })

    test('rounds both values independently', () => {
      // given
      const drink = makeDrink({ bacWhenAdded: 0.01234, origBac: 0.05678 })

      // when
      const result = formatBacDelta(drink)

      // then
      expect(result).toBe('0.0123->0.0691')
    })
  })

  describe('formatTimeToProcess', () => {
    test('reports the cumulative time for a drink still being processed', () => {
      // given
      const older = makeDrink({ bac: 0.01, time: 1000 })
      const newer = makeDrink({ bac: 0.02, time: 2000 })
      const drinks = [newer, older]

      // when
      const newerResult = formatTimeToProcess(drinks, newer)
      const olderResult = formatTimeToProcess(drinks, older)

      // then
      expect(newerResult).toBe('Time left in your system: 2h0m')
      expect(olderResult).toBe('Time left in your system: 0h40m')
    })

    test('returns an empty string when the drink and all older drinks are cleared', () => {
      // given
      const cleared = makeDrink({ bac: 0, origBac: 0.02, time: 1000 })
      const drinks = [cleared]

      // when
      const result = formatTimeToProcess(drinks, cleared)

      // then
      expect(result).toBe('')
    })

    test('returns N/A when the drink is not in the list', () => {
      // given
      const drink = makeDrink({ bac: 0.01, time: 1000 })
      const drinks = [drink]

      // when
      const result = formatTimeToProcess(drinks, makeDrink({ bac: 0.01, time: 2000 }))

      // then
      expect(result).toBe('N/A')
    })

    test('matches drinks by object identity rather than timestamp', () => {
      // given
      const drink = makeDrink({ bac: 0.01, time: 1000 })
      const drinks = [drink]
      const differentDrinkWithSameTime = makeDrink({ bac: 0.01, time: 1000 })

      // when
      const result = formatTimeToProcess(drinks, differentDrinkWithSameTime)

      // then
      expect(result).toBe('N/A')
    })

    test('reports each equal-timestamp drink its own cumulative time', () => {
      // given
      const older = makeDrink({ name: 'Beer', bac: 0.01, time: 1000 })
      const newer = makeDrink({ name: 'Wine', bac: 0.02, time: 1000 })
      const drinks = [newer, older]

      // when
      const newerResult = formatTimeToProcess(drinks, newer)
      const olderResult = formatTimeToProcess(drinks, older)

      // then
      expect(newerResult).toBe('Time left in your system: 2h0m')
      expect(olderResult).toBe('Time left in your system: 0h40m')
    })
  })

  describe('time-to values', () => {
    test('timeToLimit returns display text and minutes above the limit', () => {
      // given
      const state = makeState({ bac: 0.1 })
      const prefs = makePrefs({ limit: 0.08 })

      // when
      const display = timeToLimit(state, prefs)
      const minutes = timeToLimit(state, prefs, true)

      // then
      expect(display).toBe('1h20m')
      expect(minutes).toBe(80)
    })

    test('timeToLimit returns zero at or below the limit', () => {
      // given
      const prefs = makePrefs({ limit: 0.08 })
      const atLimit = makeState({ bac: 0.08 })
      const belowLimit = makeState({ bac: 0.05 })

      // when / then
      expect(timeToLimit(atLimit, prefs)).toBe('0h0m')
      expect(timeToLimit(atLimit, prefs, true)).toBe(0)
      expect(timeToLimit(belowLimit, prefs)).toBe('0h0m')
      expect(timeToLimit(belowLimit, prefs, true)).toBe(0)
    })

    test('timeToZero returns display text and minutes until sober', () => {
      // given
      const state = makeState({ bac: 0.1 })

      // when
      const display = timeToZero(state)
      const minutes = timeToZero(state, true)

      // then
      expect(display).toBe('6h40m')
      expect(minutes).toBe(400)
    })

    test('timeToZero returns zero when already sober', () => {
      // given
      const state = makeState({ bac: 0 })

      // when / then
      expect(timeToZero(state)).toBe('0h0m')
      expect(timeToZero(state, true)).toBe(0)
    })

    test('statusTimes returns both display strings and minute values', () => {
      // given
      const state = makeState({ bac: 0.1 })
      const prefs = makePrefs({ limit: 0.08 })

      // when
      const times = statusTimes(state, prefs)

      // then
      expect(times).toEqual({
        timeToLimit: '1h20m',
        timeToZero: '6h40m',
        minutesToLimit: 80,
        minutesToZero: 400,
      })
    })
  })
})
