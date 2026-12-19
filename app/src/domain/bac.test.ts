import { describe, expect, test } from 'vitest'

import { calcBacDecrease, calcBacIncrease, calcTbw, calcTimeTo, roundBac } from './bac'
import legacy from './fixtures/legacy-parity.json'
import type { Prefs } from './types'

type BacIncreaseCase = {
  prefs: Prefs
  drink: { abv: number; vol: number; units: 'oz' | 'ml' }
  expected: number
}

type TimeToCase = {
  currentBac: number
  targetBac: number
  asInt: boolean
  expected: number | string
}

describe('bac', () => {
  describe('calcBacIncrease', () => {
    test('matches legacy Widmark and Watson results for both unit systems and genders', () => {
      // given
      const cases = legacy.bacIncrease as BacIncreaseCase[]

      // when / then
      for (const { prefs, drink, expected } of cases) {
        expect(calcBacIncrease(prefs, drink)).toBe(expected)
      }
    })
  })

  describe('calcTbw', () => {
    test('matches legacy total body water results', () => {
      // given
      const cases = legacy.tbw

      // when / then
      for (const { heightCm, weightKg, gender, age, expected } of cases) {
        expect(calcTbw(heightCm, weightKg, gender as 'm' | 'f', age)).toBe(expected)
      }
    })
  })

  describe('calcBacDecrease', () => {
    test('matches legacy decay at 0.015 BAC per hour', () => {
      // given
      const cases = legacy.bacDecrease

      // when / then
      for (const { milliseconds, expected } of cases) {
        expect(calcBacDecrease(milliseconds)).toBe(expected)
      }
    })
  })

  describe('calcTimeTo', () => {
    test('matches legacy time-to-target values', () => {
      // given
      const cases = legacy.timeTo as TimeToCase[]

      // when / then
      for (const { currentBac, targetBac, asInt, expected } of cases) {
        const result = asInt
          ? calcTimeTo(currentBac, targetBac, true)
          : calcTimeTo(currentBac, targetBac)
        expect(result).toBe(expected)
      }
    })

    test('returns zero minutes when already below the target', () => {
      // given
      const currentBac = 0.05
      const targetBac = 0.08

      // when
      const result = calcTimeTo(currentBac, targetBac, true)

      // then
      expect(result).toBe(0)
    })
  })

  describe('roundBac', () => {
    test('matches legacy four-decimal rounding', () => {
      // given
      const cases = legacy.roundBac

      // when / then
      for (const { value, expected } of cases) {
        expect(roundBac(value)).toBe(expected)
      }
    })
  })
})
