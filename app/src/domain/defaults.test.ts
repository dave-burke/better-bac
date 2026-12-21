import { describe, expect, test } from 'vitest'

import type { Clock } from './clock'
import {
  createDefaultFavorites,
  createDefaultPrefs,
  createDefaultState,
  createDefaults,
} from './defaults'

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

describe('defaults', () => {
  test('creates an empty initial state at the injected clock time', () => {
    // given
    const now = 1705320000000
    const clock = fixedClock(now)

    // when
    const state = createDefaultState(clock)

    // then
    expect(state).toEqual({
      bac: 0,
      lastUpdate: now,
      drinks: [],
    })
  })

  test('creates default profile, display, and history preferences', () => {
    // when
    const prefs = createDefaultPrefs()

    // then
    expect(prefs).toEqual({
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
    })
  })

  test('creates five generic favorite drinks', () => {
    // when
    const favorites = createDefaultFavorites()

    // then
    expect(favorites).toEqual([
      {
        name: 'Beer (generic)',
        abv: 5,
        vol: 16,
        units: 'oz',
        count: 0,
        lastTime: 0,
      },
      {
        name: 'Wine (generic)',
        abv: 12,
        vol: 4,
        units: 'oz',
        count: 0,
        updated: 0,
        lastTime: 0,
      },
      {
        name: 'Shot (generic)',
        abv: 40,
        vol: 1.5,
        units: 'oz',
        count: 0,
        updated: 0,
        lastTime: 0,
      },
      {
        name: 'Rum & Cola',
        abv: 16,
        vol: 5,
        units: 'oz',
        count: 0,
        updated: 0,
        lastTime: 0,
      },
      {
        name: 'Cocktail (generic)',
        abv: 28,
        vol: 3,
        units: 'oz',
        count: 0,
        updated: 0,
        lastTime: 0,
      },
    ])
  })

  test('returns fresh objects so mutations do not leak between callers', () => {
    // given
    const clock = fixedClock(0)
    const first = createDefaults(clock)
    const second = createDefaults(clock)

    // when
    first.state.drinks.push({
      name: 'Test',
      abv: 5,
      vol: 12,
      units: 'oz',
      bac: 0.01,
      origBac: 0.01,
      bacWhenAdded: 0,
      time: 0,
    })
    first.prefs.height = 70
    first.favDrinks[0]!.name = 'Changed'

    // then
    expect(second.state.drinks).toEqual([])
    expect(second.prefs.height).toBe(68)
    expect(second.favDrinks[0]!.name).toBe('Beer (generic)')
  })
})
