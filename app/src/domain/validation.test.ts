import { describe, expect, test } from 'vitest'

import { createDefaultPrefs } from './defaults'
import type { RawPrefs } from './types'
import {
  convertPrefsUnits,
  normalizePrefs,
  validateDrink,
  validatePrefsField,
  type PrefsNumericField,
} from './validation'

describe('validation', () => {
  describe('normalizePrefs', () => {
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
      expect(result.issues).toEqual([])
    })

    test('defaults invalid values and reports not-a-number issues', () => {
      // given
      const defaults = createDefaultPrefs()
      const cases: Array<{
        raw: RawPrefs
        field: 'height' | 'weight' | 'age' | 'limit'
        expected: number
        message: string
      }> = [
        {
          raw: { height: 'abc' },
          field: 'height',
          expected: 68,
          message: 'Height must be a number',
        },
        {
          raw: { height: Number.NaN },
          field: 'height',
          expected: 68,
          message: 'Height must be a number',
        },
        {
          raw: { weight: 'abc' },
          field: 'weight',
          expected: 180,
          message: 'Weight must be a number',
        },
        {
          raw: { weight: Number.NaN },
          field: 'weight',
          expected: 180,
          message: 'Weight must be a number',
        },
        {
          raw: { age: 'abc' },
          field: 'age',
          expected: 25,
          message: 'Age must be a number',
        },
        {
          raw: { age: Number.NaN },
          field: 'age',
          expected: 25,
          message: 'Age must be a number',
        },
        {
          raw: { limit: 'abc' },
          field: 'limit',
          expected: 0.08,
          message: 'Limit must be a number',
        },
        {
          raw: { limit: Number.NaN },
          field: 'limit',
          expected: 0.08,
          message: 'Limit must be a number',
        },
      ]

      // when / then
      for (const { raw, field, expected, message } of cases) {
        const result = normalizePrefs({ ...defaults, ...raw }, defaults)
        expect(result.values[field]).toBe(expected)
        expect(result.issues).toEqual([{ field, code: 'not-a-number', message }])
      }
    })

    test('clamps height and weight to their bounds', () => {
      // given
      const defaults = createDefaultPrefs()
      const cases: Array<{
        raw: RawPrefs
        field: 'height' | 'weight'
        expected: number
        issue?: 'below-minimum' | 'above-maximum'
      }> = [
        { raw: { height: 0 }, field: 'height', expected: 1, issue: 'below-minimum' },
        { raw: { height: -5 }, field: 'height', expected: 1, issue: 'below-minimum' },
        { raw: { height: 301 }, field: 'height', expected: 300, issue: 'above-maximum' },
        { raw: { height: 1 }, field: 'height', expected: 1 },
        { raw: { height: 300 }, field: 'height', expected: 300 },
        { raw: { weight: 0 }, field: 'weight', expected: 1, issue: 'below-minimum' },
        {
          raw: { weight: 1001 },
          field: 'weight',
          expected: 1000,
          issue: 'above-maximum',
        },
        { raw: { weight: 1 }, field: 'weight', expected: 1 },
        { raw: { weight: 1000 }, field: 'weight', expected: 1000 },
      ]

      // when / then
      for (const { raw, field, expected, issue } of cases) {
        const result = normalizePrefs({ ...defaults, ...raw }, defaults)
        expect(result.values[field]).toBe(expected)
        expect(
          result.issues.map(({ field: issueField, code }) => ({ field: issueField, code })),
        ).toEqual(issue ? [{ field, code: issue }] : [])
      }
    })

    test('defaults, floors, and clamps age values', () => {
      // given
      const defaults = createDefaultPrefs()
      const cases: Array<{
        raw: RawPrefs
        expected: number
        issue?: 'not-a-number' | 'below-minimum' | 'above-maximum'
      }> = [
        { raw: { age: '' }, expected: 25, issue: 'not-a-number' },
        { raw: { age: undefined }, expected: 25, issue: 'not-a-number' },
        { raw: { age: null }, expected: 1, issue: 'below-minimum' },
        { raw: { age: 0 }, expected: 1, issue: 'below-minimum' },
        { raw: { age: 121 }, expected: 120, issue: 'above-maximum' },
        { raw: { age: 25.9 }, expected: 25 },
        { raw: { age: '25.9' }, expected: 25 },
        { raw: { age: ' 25 ' }, expected: 25 },
        { raw: { age: 1 }, expected: 1 },
        { raw: { age: 120 }, expected: 120 },
      ]

      // when / then
      for (const { raw, expected, issue } of cases) {
        const result = normalizePrefs({ ...defaults, ...raw }, defaults)
        expect(result.values.age).toBe(expected)
        expect(result.issues.map(({ code }) => code)).toEqual(issue ? [issue] : [])
      }
    })

    test('clamps limit values and accepts its zero boundary', () => {
      // given
      const defaults = createDefaultPrefs()
      const cases: Array<{
        raw: RawPrefs
        expected: number
        issue?: 'below-minimum' | 'above-maximum'
      }> = [
        { raw: { limit: '' }, expected: 0 },
        { raw: { limit: null }, expected: 0 },
        { raw: { limit: -0.1 }, expected: 0, issue: 'below-minimum' },
        { raw: { limit: 1.1 }, expected: 1, issue: 'above-maximum' },
        { raw: { limit: 0 }, expected: 0 },
        { raw: { limit: 1 }, expected: 1 },
      ]

      // when / then
      for (const { raw, expected, issue } of cases) {
        const result = normalizePrefs({ ...defaults, ...raw }, defaults)
        expect(result.values.limit).toBe(expected)
        expect(result.issues.map(({ code }) => code)).toEqual(issue ? [issue] : [])
      }
    })

    test('defaults missing history limits without issues', () => {
      // given
      const defaults = createDefaultPrefs()
      const raw: RawPrefs = {
        ...defaults,
        historyMaxDays: undefined,
        historyMaxLength: undefined,
      }

      // when
      const result = normalizePrefs(raw, defaults)

      // then
      expect(result.values.historyMaxDays).toBe(7)
      expect(result.values.historyMaxLength).toBe(30)
      expect(result.issues).toEqual([])
    })

    test('defaults non-finite history limits and reports issues', () => {
      // given
      const defaults = createDefaultPrefs()
      const cases: Array<{
        raw: RawPrefs
        field: 'historyMaxDays' | 'historyMaxLength'
        expected: number
      }> = [
        { raw: { historyMaxDays: Number.NaN }, field: 'historyMaxDays', expected: 7 },
        {
          raw: { historyMaxDays: Number.POSITIVE_INFINITY },
          field: 'historyMaxDays',
          expected: 7,
        },
        { raw: { historyMaxLength: Number.NaN }, field: 'historyMaxLength', expected: 30 },
        {
          raw: { historyMaxLength: Number.POSITIVE_INFINITY },
          field: 'historyMaxLength',
          expected: 30,
        },
      ]

      // when / then
      for (const { raw, field, expected } of cases) {
        const result = normalizePrefs({ ...defaults, ...raw }, defaults)
        expect(result.values[field]).toBe(expected)
        expect(result.issues).toEqual([expect.objectContaining({ field, code: 'not-a-number' })])
      }
    })

    test('clamps and floors history limits', () => {
      // given
      const defaults = createDefaultPrefs()
      const cases: Array<{
        raw: RawPrefs
        field: 'historyMaxDays' | 'historyMaxLength'
        expected: number
        issue?: 'below-minimum' | 'above-maximum'
      }> = [
        {
          raw: { historyMaxDays: 0 },
          field: 'historyMaxDays',
          expected: 1,
          issue: 'below-minimum',
        },
        {
          raw: { historyMaxDays: 32 },
          field: 'historyMaxDays',
          expected: 31,
          issue: 'above-maximum',
        },
        {
          raw: { historyMaxLength: -1 },
          field: 'historyMaxLength',
          expected: 0,
          issue: 'below-minimum',
        },
        {
          raw: { historyMaxLength: 101 },
          field: 'historyMaxLength',
          expected: 100,
          issue: 'above-maximum',
        },
        { raw: { historyMaxDays: 7.9 }, field: 'historyMaxDays', expected: 7 },
        { raw: { historyMaxLength: 30.9 }, field: 'historyMaxLength', expected: 30 },
      ]

      // when / then
      for (const { raw, field, expected, issue } of cases) {
        const result = normalizePrefs({ ...defaults, ...raw }, defaults)
        expect(result.values[field]).toBe(expected)
        expect(
          result.issues.map(({ field: issueField, code }) => ({ field: issueField, code })),
        ).toEqual(issue ? [{ field, code: issue }] : [])
      }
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

    test('rejects null, undefined, and non-object input as required', () => {
      // given
      const inputs: unknown[] = [null, undefined, 'beer', 42, true]

      // when / then
      for (const input of inputs) {
        const result = validateDrink(input)
        expect(result.valid).toBe(false)
        expect(result.issues).toEqual([
          { field: 'drink', code: 'required', message: 'Drink is required' },
        ])
      }
    })

    test('rejects missing and blank names', () => {
      // given
      const inputs: unknown[] = [{}, { ...validDrink, name: '' }, { ...validDrink, name: '   ' }]

      // when / then
      for (const input of inputs) {
        const result = validateDrink(input)
        expect(result.valid).toBe(false)
        expect(result.issues).toContainEqual({
          field: 'name',
          code: 'required',
          message: 'Drink name was invalid',
        })
      }
    })

    test('rejects invalid volume values', () => {
      // given
      const volumes: unknown[] = [
        0,
        -1,
        'abc',
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        'Infinity',
        true,
      ]

      // when / then
      for (const vol of volumes) {
        const result = validateDrink({ ...validDrink, vol })
        expect(result.valid).toBe(false)
        expect(result.issues).toContainEqual({
          field: 'vol',
          code: 'invalid',
          message: 'Drink volume was invalid',
        })
      }
    })

    test('rejects invalid ABV values', () => {
      // given
      const abvValues: unknown[] = [
        0,
        100.1,
        -5,
        'abc',
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        'Infinity',
        true,
      ]

      // when / then
      for (const abv of abvValues) {
        const result = validateDrink({ ...validDrink, abv })
        expect(result.valid).toBe(false)
        expect(result.issues).toContainEqual({
          field: 'abv',
          code: 'invalid',
          message: 'Drink abv was invalid',
        })
      }
    })

    test('rejects unsupported units', () => {
      // given
      const unitsValues: unknown[] = ['cups', '', undefined, null, 'OZ']

      // when / then
      for (const units of unitsValues) {
        const result = validateDrink({ ...validDrink, units })
        expect(result.valid).toBe(false)
        expect(result.issues).toContainEqual({
          field: 'units',
          code: 'invalid',
          message: 'Drink units were invalid',
        })
      }
    })

    test('rejects non-finite and non-numeric times', () => {
      // given
      const times: unknown[] = [
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        '1234',
        null,
      ]

      // when / then
      for (const time of times) {
        const result = validateDrink({ ...validDrink, time })
        expect(result.valid).toBe(false)
        expect(result.issues).toContainEqual({
          field: 'time',
          code: 'invalid',
          message: 'Drink time was invalid',
        })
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
      const values: unknown[] = [
        '',
        '   ',
        undefined,
        null,
        true,
        {},
        'abc',
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ]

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

    test('rejects values outside each field range instead of clamping them', () => {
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
        height: 172.7,
        weight: 81.6,
      })
    })

    test('converts metric height and weight to imperial with whole-pound rounding', () => {
      // given
      const prefs = { units: 'metric' as const, height: 172.7, weight: 81.6 }

      // when
      const result = convertPrefsUnits(prefs, 'imperial')

      // then
      expect(result).toEqual({
        units: 'imperial',
        height: 68,
        weight: 180,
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
      expect(metric).toEqual({ units: 'metric', height: 172.7, weight: 81.6 })
      expect(roundTripped).toEqual({ units: 'imperial', height: 68, weight: 180 })
    })

    test('clamps converted values to the upper profile bounds', () => {
      // given
      const imperial = { units: 'imperial' as const, height: 300, weight: 5000 }
      const metric = { units: 'metric' as const, height: 1000, weight: 1000 }

      // when
      const toMetric = convertPrefsUnits(imperial, 'metric')
      const toImperial = convertPrefsUnits(metric, 'imperial')

      // then
      expect(toMetric).toEqual({ units: 'metric', height: 300, weight: 1000 })
      expect(toImperial).toEqual({ units: 'imperial', height: 300, weight: 1000 })
    })

    test('clamps converted values to the lower profile bounds', () => {
      // given
      const imperial = { units: 'imperial' as const, height: 0, weight: 0 }
      const metric = { units: 'metric' as const, height: 0, weight: 0 }

      // when
      const toMetric = convertPrefsUnits(imperial, 'metric')
      const toImperial = convertPrefsUnits(metric, 'imperial')

      // then
      expect(toMetric).toEqual({ units: 'metric', height: 1, weight: 1 })
      expect(toImperial).toEqual({ units: 'imperial', height: 1, weight: 1 })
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
})
