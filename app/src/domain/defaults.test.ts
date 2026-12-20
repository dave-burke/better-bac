import { describe, expect, test } from 'vitest'

import type { Clock } from './clock'
import {
  createDefaultFavorites,
  createDefaultPrefs,
  createDefaultState,
  createDefaults,
} from './defaults'
import legacy from './fixtures/legacy-parity.json'

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

describe('defaults', () => {
  test('creates the legacy initial state with a fresh timestamp', () => {
    // given
    const now = legacy.defaults.now
    const clock = fixedClock(now)

    // when
    const state = createDefaultState(clock)

    // then
    expect(state).toEqual(legacy.defaults.state)
  })

  test('creates legacy prefs plus the system theme and opt-in alarms', () => {
    // given
    const legacyPrefs = legacy.defaults.prefs

    // when
    const prefs = createDefaultPrefs()

    // then
    expect(prefs).toEqual({ ...legacyPrefs, theme: 'system', alarms: false })
  })

  test('creates the five generic favorite drinks', () => {
    // given
    const legacyFavorites = legacy.defaults.favDrinks

    // when
    const favorites = createDefaultFavorites()

    // then
    expect(favorites).toEqual(legacyFavorites)
    expect(favorites).toHaveLength(5)
    expect(favorites[0]).not.toHaveProperty('updated')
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
