import { describe, expect, test } from 'vitest'

import { conversions } from './conversions'
import legacy from './fixtures/legacy-parity.json'

type ConversionCase = {
  fn: keyof typeof conversions
  input: number
  expected: number
}

describe('conversions', () => {
  test('matches the legacy conversion helpers', () => {
    // given
    const cases = legacy.conversions as ConversionCase[]

    // when / then
    for (const { fn, input, expected } of cases) {
      expect(conversions[fn](input), `${fn}(${input})`).toBe(expected)
    }
  })

  test('rounds to one decimal place', () => {
    // given
    const value = 12.34

    // when
    const result = conversions.round(value)

    // then
    expect(result).toBe(12.3)
  })
})
