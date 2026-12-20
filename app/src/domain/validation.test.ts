import { describe, expect, test } from 'vitest'

import { createDefaultPrefs } from './defaults'
import legacy from './fixtures/legacy-parity.json'
import type { RawPrefs } from './types'
import { normalizePrefs, validateDrink } from './validation'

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
})
