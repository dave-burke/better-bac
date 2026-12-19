import { describe, expect, test } from 'vitest'

import legacy from './fixtures/legacy-parity.json'
import {
  divideHistory,
  formatBacDelta,
  formatTimeToProcess,
  statusTimes,
  timeToLimit,
  timeToZero,
} from './history'
import type { BacState, Prefs } from './types'

type StatusSnapshot = {
  divideHistory: string[]
  bacDelta: string[]
  timeToProcess: string[]
  timeToLimit: string
  timeToZero: string
  minutesToLimit: number
  minutesToZero: number
}

type SequenceStep = {
  action: string
  state: BacState
  status: StatusSnapshot
}

type SequenceFixture = {
  startNow: number
  prefs: Prefs
  steps: SequenceStep[]
}

const sequence = (legacy.engine as unknown as { sequence: SequenceFixture }).sequence

describe('history', () => {
  describe('divideHistory', () => {
    test('classifies drinks at each point in the legacy sequence', () => {
      // given / when / then
      for (const step of sequence.steps) {
        const actual = step.state.drinks.map((drink) => divideHistory(drink))
        expect(actual).toEqual(step.status.divideHistory)
      }
    })

    test('returns undefined for a missing item', () => {
      // given
      const item = undefined

      // when
      const result = divideHistory(item)

      // then
      expect(result).toBeUndefined()
    })

    test('distinguishes out-of-system, being-processed, and in-system drinks', () => {
      // given
      const drinks = [
        { bac: 0, origBac: 0.02 },
        { bac: 0.01, origBac: 0.02 },
        { bac: 0.02, origBac: 0.02 },
      ]

      // when
      const statuses = drinks.map((drink) => divideHistory(drink))

      // then
      expect(statuses).toEqual(['Out of your system', 'Being processed', 'In your system'])
    })
  })

  describe('formatBacDelta', () => {
    test('matches legacy BAC delta text', () => {
      // given / when / then
      for (const step of sequence.steps) {
        const actual = step.state.drinks.map((drink) => formatBacDelta(drink))
        expect(actual).toEqual(step.status.bacDelta)
      }
    })
  })

  describe('formatTimeToProcess', () => {
    test('matches legacy time-to-process text', () => {
      // given / when / then
      for (const step of sequence.steps) {
        const actual = step.state.drinks.map((drink) =>
          formatTimeToProcess(step.state.drinks, drink),
        )
        expect(actual).toEqual(step.status.timeToProcess)
      }
    })

    test('returns N/A when the drink is not in the list', () => {
      // given
      const drinks = [
        {
          name: 'Beer',
          abv: 5,
          vol: 16,
          units: 'oz' as const,
          bac: 0.01,
          origBac: 0.02,
          bacWhenAdded: 0,
          time: 1000,
        },
      ]

      // when
      const result = formatTimeToProcess(drinks, { time: 2000 })

      // then
      expect(result).toBe('N/A')
    })
  })

  describe('time-to values', () => {
    test('matches legacy time-to-limit and time-to-zero values', () => {
      // given / when / then
      for (const step of sequence.steps) {
        expect(timeToLimit(step.state, sequence.prefs)).toBe(step.status.timeToLimit)
        expect(timeToZero(step.state)).toBe(step.status.timeToZero)
        expect(timeToLimit(step.state, sequence.prefs, true)).toBe(step.status.minutesToLimit)
        expect(timeToZero(step.state, true)).toBe(step.status.minutesToZero)
      }
    })

    test('returns both display strings and minute values', () => {
      // given
      const state: BacState = { bac: 0.1, lastUpdate: 0, drinks: [] }
      const prefs: Prefs = { ...sequence.prefs, limit: 0.08 }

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
