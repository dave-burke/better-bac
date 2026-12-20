import { describe, expect, test } from 'vitest'

import { cmToIn, inToCm, kgToLbsWhole, lbsToKg } from './conversions'
import { createDefaultPrefs } from './defaults'
import legacy from './fixtures/legacy-parity.json'
import type { RawPrefs } from './types'
import {
  convertPrefsUnits,
  normalizePrefs,
  validateDrink,
  validatePrefsField,
  type PrefsNumericField,
} from './validation'

type ValidationCase = {
  input: Record<string, unknown>
  expected: {
    height: unknown
    weight: unknown
    age: unknown
    limit: unknown
  }
  dialogs: string[]
}

function expectedNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value)
}

describe('validation', () => {
  describe('normalizePrefs', () => {
    test('matches legacy normalization for raw profile values', () => {
      // given
      const cases = legacy.validation as ValidationCase[]
      const defaults = createDefaultPrefs()

      // when / then
      for (const { input, expected, dialogs } of cases) {
        const result = normalizePrefs({ ...defaults, ...input } as RawPrefs, defaults)
        expect(result.values.height).toBe(expectedNumber(expected.height))
        expect(result.values.weight).toBe(expectedNumber(expected.weight))
        expect(result.values.age).toBe(expectedNumber(expected.age))
        expect(result.values.limit).toBe(expectedNumber(expected.limit))

        const numberIssues = result.issues
          .filter((issue) => issue.code === 'not-a-number')
          .map((issue) => issue.message)
        expect(numberIssues).toEqual(dialogs)
      }
    })

    test('defaults an empty or missing age', () => {
      // given
      const defaults = createDefaultPrefs()
      const inputs: RawPrefs[] = [
        { ...defaults, age: '' },
        { ...defaults, age: undefined },
      ]

      // when / then
      for (const raw of inputs) {
        const result = normalizePrefs(raw, defaults)
        expect(result.values.age).toBe(defaults.age)
        expect(result.issues.some((issue) => issue.field === 'age')).toBe(true)
      }
    })

    test('normalizes numeric form strings to numbers', () => {
      // given
      const defaults = createDefaultPrefs()
      const raw: RawPrefs = {
        ...defaults,
        height: '170',
        weight: '70',
        age: '30',
        limit: '0.05',
      }

      // when
      const result = normalizePrefs(raw, defaults)

      // then
      expect(result.values).toMatchObject({
        height: 170,
        weight: 70,
        age: 30,
        limit: 0.05,
      })
    })
  })

  describe('validateDrink', () => {
    const validDrink = {
      name: 'Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
    }

    test('accepts a valid drink and returns its normalized values', () => {
      // given
      const input = { ...validDrink, abv: '5', vol: '16' }

      // when
      const result = validateDrink(input)

      // then
      expect(result.valid).toBe(true)
      expect(result.issues).toEqual([])
      expect(result.drink).toEqual({ name: 'Beer', abv: 5, vol: 16, units: 'oz' })
    })

    test('rejects null and undefined', () => {
      // given
      const inputs = [null, undefined]

      // when / then
      for (const input of inputs) {
        const result = validateDrink(input)
        expect(result.valid).toBe(false)
        expect(result.issues[0]?.code).toBe('required')
      }
    })

    test('rejects malformed drinks', () => {
      // given
      const inputs = [
        {},
        { ...validDrink, name: '' },
        { ...validDrink, name: '   ' },
        { ...validDrink, vol: 0 },
        { ...validDrink, vol: -1 },
        { ...validDrink, vol: 'abc' },
        { ...validDrink, abv: 0 },
        { ...validDrink, abv: 100.1 },
        { ...validDrink, abv: -5 },
        { ...validDrink, abv: 'abc' },
        { ...validDrink, units: 'cups' },
        { ...validDrink, vol: Infinity },
        { ...validDrink, vol: 'Infinity' },
        { ...validDrink, time: Number.NaN },
        { ...validDrink, time: Infinity },
        { ...validDrink, time: -Infinity },
        { ...validDrink, time: '1234' },
        { ...validDrink, vol: true },
        { ...validDrink, abv: true },
      ]

      // when / then
      for (const input of inputs) {
        expect(validateDrink(input).valid).toBe(false)
      }
    })

    test('trims the name and accepts an ABV of 100', () => {
      // given
      const input = { ...validDrink, name: '  Strong Spirits  ', abv: 100 }

      // when
      const result = validateDrink(input)

      // then
      expect(result.valid).toBe(true)
      expect(result.drink).toEqual({ name: 'Strong Spirits', abv: 100, vol: 16, units: 'oz' })
    })

    test('accepts metric drinks and an optional time', () => {
      // given
      const input = { name: 'Wine', abv: 12, vol: 150, units: 'ml', time: 1234 }

      // when
      const result = validateDrink(input)

      // then
      expect(result.valid).toBe(true)
      expect(result.drink).toEqual({
        name: 'Wine',
        abv: 12,
        vol: 150,
        units: 'ml',
        time: 1234,
      })
    })
  })

  describe('validatePrefsField', () => {
    test('accepts valid values at their bounds', () => {
      // given
      const cases: Array<[PrefsNumericField, unknown]> = [
        ['height', '1'],
        ['height', 300],
        ['weight', '1'],
        ['weight', 1000],
        ['age', '1'],
        ['age', 120],
        ['limit', '0'],
        ['limit', 1],
        ['historyMaxDays', 1],
        ['historyMaxDays', 31],
        ['historyMaxLength', 0],
        ['historyMaxLength', 100],
      ]

      // when / then
      for (const [field, value] of cases) {
        const result = validatePrefsField(field, value)
        expect(result).toMatchObject({ valid: true, value: Number(value) })
      }
    })

    test('rejects empty, whitespace, unsupported, and non-numeric values', () => {
      // given
      const values = ['', '   ', undefined, null, true, {}, 'abc', Number.NaN, Infinity]

      // when / then
      for (const field of [
        'height',
        'weight',
        'age',
        'limit',
        'historyMaxDays',
        'historyMaxLength',
      ] as const) {
        for (const value of values) {
          const result = validatePrefsField(field, value)
          expect(result).toMatchObject({ valid: false, issue: { code: 'not-a-number' } })
        }
      }
    })

    test('rejects non-integer values for integer fields only', () => {
      // given
      const integerFields = ['age', 'historyMaxDays', 'historyMaxLength'] as const

      // when / then
      for (const field of integerFields) {
        const result = validatePrefsField(field, '2.5')
        expect(result).toMatchObject({ valid: false, issue: { code: 'invalid' } })
      }

      expect(validatePrefsField('height', '70.5').valid).toBe(true)
      expect(validatePrefsField('weight', '70.5').valid).toBe(true)
      expect(validatePrefsField('limit', '0.05').valid).toBe(true)
    })

    test('rejects values outside each field range', () => {
      // given
      const cases: Array<[PrefsNumericField, unknown, string]> = [
        ['height', 0.9, 'below-minimum'],
        ['height', 300.1, 'above-maximum'],
        ['weight', 0, 'below-minimum'],
        ['weight', 1001, 'above-maximum'],
        ['age', 0, 'below-minimum'],
        ['age', 121, 'above-maximum'],
        ['limit', -0.01, 'below-minimum'],
        ['limit', 1.01, 'above-maximum'],
        ['historyMaxDays', 0, 'below-minimum'],
        ['historyMaxDays', 32, 'above-maximum'],
        ['historyMaxLength', -1, 'below-minimum'],
        ['historyMaxLength', 101, 'above-maximum'],
      ]

      // when / then
      for (const [field, value, code] of cases) {
        const result = validatePrefsField(field, value)
        expect(result).toMatchObject({ valid: false, issue: { code } })
      }
    })
  })

  describe('convertPrefsUnits', () => {
    test('converts imperial height and weight to metric with rounding', () => {
      // given
      const prefs = { units: 'imperial' as const, height: 68, weight: 180 }

      // when
      const result = convertPrefsUnits(prefs, 'metric')

      // then
      expect(result).toEqual({
        units: 'metric',
        height: inToCm(68),
        weight: lbsToKg(180),
      })
    })

    test('converts metric height and weight to imperial with rounding', () => {
      // given
      const prefs = { units: 'metric' as const, height: 172.7, weight: 81.6 }

      // when
      const result = convertPrefsUnits(prefs, 'imperial')

      // then
      expect(result).toEqual({
        units: 'imperial',
        height: cmToIn(172.7),
        weight: kgToLbsWhole(81.6),
      })
    })

    test('round-trips whole pounds through metric without drift', () => {
      // given
      const imperial = { units: 'imperial' as const, height: 68, weight: 180 }

      // when
      const metric = convertPrefsUnits(imperial, 'metric')
      const roundTripped = convertPrefsUnits(
        { units: 'metric', height: metric.height, weight: metric.weight },
        'imperial',
      )

      // then
      expect(metric.weight).toBe(81.6)
      expect(roundTripped.weight).toBe(180)
    })

    test('clamps converted values to the profile bounds', () => {
      // given
      const imperial = { units: 'imperial' as const, height: 300, weight: 1000 }
      const metric = { units: 'metric' as const, height: 300, weight: 1000 }

      // when
      const toMetric = convertPrefsUnits(imperial, 'metric')
      const toImperial = convertPrefsUnits(metric, 'imperial')

      // then
      expect(toMetric.height).toBe(300)
      expect(toImperial.weight).toBe(1000)
    })

    test('keeps values unchanged when the unit system is already selected', () => {
      // given
      const prefs = { units: 'imperial' as const, height: 68, weight: 180 }

      // when
      const result = convertPrefsUnits(prefs, 'imperial')

      // then
      expect(result).toEqual({ units: 'imperial', height: 68, weight: 180 })
    })
  })

  describe('normalizePrefs history bounds', () => {
    test('clamps history limits and defaults invalid values', () => {
      // given
      const defaults = createDefaultPrefs()
      const raw: RawPrefs = {
        ...defaults,
        historyMaxDays: 0,
        historyMaxLength: 101,
      }

      // when
      const result = normalizePrefs(raw, defaults)

      // then
      expect(result.values.historyMaxDays).toBe(1)
      expect(result.values.historyMaxLength).toBe(100)
      expect(result.issues.map((issue) => issue.field)).toEqual(
        expect.arrayContaining(['historyMaxDays', 'historyMaxLength']),
      )
    })

    test('floors fractional history limits', () => {
      // given
      const defaults = createDefaultPrefs()

      // when
      const result = normalizePrefs(
        { ...defaults, historyMaxDays: 7.9, historyMaxLength: 30.9 },
        defaults,
      )

      // then
      expect(result.values.historyMaxDays).toBe(7)
      expect(result.values.historyMaxLength).toBe(30)
    })
  })
})
