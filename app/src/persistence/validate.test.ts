import { describe, expect, test } from 'vitest'

import type { Clock } from '../domain/clock'
import { validateEnvelope } from './validate'

const clock: Clock = () => Temporal.Instant.fromEpochMilliseconds(1_700_000_000_000)

describe('validate', () => {
  describe('prefs', () => {
    test('normalizes profile bounds and numeric strings through domain rules', () => {
      // given
      const clamped = { schemaVersion: 1, prefs: { height: 999, weight: 0, age: 3.9, limit: -1 } }
      const numericStrings = {
        schemaVersion: 1,
        prefs: { height: '70', weight: '180', age: '40', limit: '0.05' },
      }

      // when
      const clampedResult = validateEnvelope(clamped, clock)
      const numericResult = validateEnvelope(numericStrings, clock)

      // then
      expect(clampedResult).toMatchObject({
        valid: true,
        data: { prefs: { height: 300, weight: 1, age: 3, limit: 0 } },
      })
      expect(numericResult).toMatchObject({
        valid: true,
        data: { prefs: { height: 70, weight: 180, age: 40, limit: 0.05 } },
      })
    })

    test('rejects invalid enum values', () => {
      // given
      const invalidPrefs = [
        { gender: 'x' },
        { units: 'stones' },
        { calc: 'other' },
        { theme: 'blue' },
      ]

      // when
      const results = invalidPrefs.map((prefs) =>
        validateEnvelope({ schemaVersion: 1, prefs }, clock),
      )

      // then
      for (const result of results) {
        expect(result.valid).toBe(false)
      }
    })

    test('rejects invalid numeric and history values', () => {
      // given
      const invalidPrefs = [
        { height: null },
        { weight: 'not-a-number' },
        { historyMaxDays: '7' },
        { historyMaxLength: Number.POSITIVE_INFINITY },
      ]

      // when
      const results = invalidPrefs.map((prefs) =>
        validateEnvelope({ schemaVersion: 1, prefs }, clock),
      )

      // then
      for (const result of results) {
        expect(result.valid).toBe(false)
      }
    })
  })

  test('rejects malformed drink and favorite items', () => {
    // given
    const invalidDrink = {
      schemaVersion: 1,
      state: {
        drinks: [
          {
            name: 'Missing time',
            abv: 5,
            vol: 12,
            units: 'oz',
            bac: 0,
            origBac: 0,
            bacWhenAdded: 0,
          },
        ],
      },
    }
    const invalidFavorite = {
      schemaVersion: 1,
      favDrinks: [{ name: 'Missing lastTime', abv: 5, vol: 12, units: 'oz', count: 0 }],
    }

    // when
    const drinkResult = validateEnvelope(invalidDrink, clock)
    const favoriteResult = validateEnvelope(invalidFavorite, clock)

    // then
    expect(drinkResult.valid).toBe(false)
    expect(favoriteResult.valid).toBe(false)
  })

  test('rejects non-boolean flags', () => {
    // given
    const input = { schemaVersion: 1, flags: { welcome: 'yes' } }

    // when
    const result = validateEnvelope(input, clock)

    // then
    expect(result.valid).toBe(false)
  })

  test('ignores unsafe flag keys without polluting objects', () => {
    // given
    const flags = JSON.parse('{"__proto__":{"polluted":true},"constructor":true,"safe":true}')

    // when
    const result = validateEnvelope({ schemaVersion: 1, flags }, clock)

    // then
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.data.flags).toEqual({ safe: true })
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})
