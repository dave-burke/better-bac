import { describe, expect, test } from 'vitest'

import type { Clock } from './clock'
import { BAC_DECREASE_PER_HOUR } from './bac'
import {
  bacYMax,
  buildBacSeries,
  DRINK_RISE_MS,
  formatGraphTick,
  MS_PER_HOUR,
  type GraphRange,
} from './graph'
import type { Prefs } from './types'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'

const NOW = TEST_NOW
const clock: Clock = () => Temporal.Instant.fromEpochMilliseconds(NOW)

function build({
  drinks = [],
  bac = 0,
  lastUpdate = NOW,
  prefs = {},
  range = '12h',
  options,
}: {
  drinks?: ReturnType<typeof makeDrink>[]
  bac?: number
  lastUpdate?: number
  prefs?: Partial<Prefs>
  range?: GraphRange
  options?: Parameters<typeof buildBacSeries>[4]
} = {}) {
  const data = makeDomainData({ now: NOW, drinks, bac, lastUpdate, prefs })
  return buildBacSeries(data.state, data.prefs, range, clock, options)
}

function times(points: { time: number }[]): number[] {
  return points.map((point) => point.time)
}

function expectNonDecreasing(values: number[]) {
  for (let i = 1; i < values.length; i++) {
    expect(values[i]!).toBeGreaterThanOrEqual(values[i - 1]!)
  }
}

describe('buildBacSeries', () => {
  test('handles an empty drink list without projection or in-range activity', () => {
    // given / when
    const series = build()

    // then
    expect(series.points).toEqual([expect.objectContaining({ time: NOW, bac: 0, kind: 'current' })])
    expect(series.projectionPoints).toEqual([])
    expect(series.hasDrinksInRange).toBe(false)
    expect(series.domainStart).toBe(NOW - 12 * MS_PER_HOUR)
    expect(series.domainEnd).toBe(NOW)
  })

  test('plots a single active drink and the current decayed BAC', () => {
    // given
    const drinkTime = NOW - 2 * MS_PER_HOUR
    const drinks = [
      makeDrink({
        name: 'Beer',
        time: drinkTime,
        bac: 0.01,
        origBac: 0.04,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.01 })

    // then
    expect(series.points.map((point) => point.bac)).toEqual([0, 0.04, 0.01])
    expect(times(series.points)).toEqual([drinkTime, drinkTime + DRINK_RISE_MS, NOW])
    expect(series.points[0]).toMatchObject({ kind: 'drink-before', label: 'Beer' })
    expect(series.points[1]).toMatchObject({ kind: 'drink-after', label: 'Beer' })
    expect(series.points[2]).toMatchObject({ kind: 'current', label: 'Current' })
    expect(series.hasDrinksInRange).toBe(true)
  })

  test('keeps overlapping drinks chronological without inserting a zero crossing', () => {
    // given
    const drinks = [
      makeDrink({
        name: 'Wine',
        time: NOW - MS_PER_HOUR,
        bac: 0.035,
        origBac: 0.03,
        bacWhenAdded: 0.02,
      }),
      makeDrink({
        name: 'Beer',
        time: NOW - 3 * MS_PER_HOUR,
        bac: 0,
        origBac: 0.05,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.035 })

    // then
    expect(times(series.points)).toEqual([
      NOW - 3 * MS_PER_HOUR,
      NOW - 3 * MS_PER_HOUR + DRINK_RISE_MS,
      NOW - MS_PER_HOUR,
      NOW - MS_PER_HOUR + DRINK_RISE_MS,
      NOW,
    ])
    expect(series.points.map((point) => point.bac)).toEqual([0, 0.05, 0.02, 0.05, 0.035])
    expect(series.points.some((point) => point.kind === 'zero')).toBe(false)
  })

  test('inserts an exact-slope zero crossing between drinks separated by sobriety', () => {
    // given
    const firstTime = NOW - 10 * MS_PER_HOUR
    const secondTime = NOW - MS_PER_HOUR
    const drinks = [
      makeDrink({
        name: 'Late beer',
        time: secondTime,
        bac: 0.015,
        origBac: 0.03,
        bacWhenAdded: 0,
      }),
      makeDrink({
        name: 'Early beer',
        time: firstTime,
        bac: 0,
        origBac: 0.02,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.015 })

    // then
    const zero = series.points.find((point) => point.kind === 'zero')
    expect(zero).toBeDefined()
    const expectedZeroTime =
      firstTime + DRINK_RISE_MS + (0.02 / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR
    expect(zero!.time).toBe(expectedZeroTime)
    expect(zero!.time).toBeLessThan(secondTime)
    expect(zero!.bac).toBe(0)
    expectNonDecreasing(times(series.points))
  })

  test('clamps a computed zero crossing to the next drink time', () => {
    // given
    const firstTime = NOW - 2 * MS_PER_HOUR
    const secondTime = NOW - MS_PER_HOUR
    const drinks = [
      makeDrink({
        name: 'Second',
        time: secondTime,
        bac: 0,
        origBac: 0.03,
        bacWhenAdded: 0,
      }),
      makeDrink({
        name: 'First',
        time: firstTime,
        bac: 0,
        origBac: 0.05,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.015 })

    // then
    const zero = series.points.find((point) => point.kind === 'zero')
    expect(zero).toBeDefined()
    expect(zero!.time).toBe(secondTime)
    expectNonDecreasing(times(series.points))
  })

  test('inserts the final zero crossing before now while sober and omits projection', () => {
    // given
    const drinkTime = NOW - 3 * MS_PER_HOUR
    const drinks = [
      makeDrink({ name: 'Beer', time: drinkTime, bac: 0, origBac: 0.02, bacWhenAdded: 0 }),
    ]

    // when
    const series = build({ drinks, bac: 0 })

    // then
    const zero = series.points.find((point) => point.kind === 'zero')
    expect(zero).toBeDefined()
    expect(zero!.time).toBe(
      drinkTime + DRINK_RISE_MS + (0.02 / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR,
    )
    expect(zero!.time).toBeLessThanOrEqual(NOW)
    expect(series.points[series.points.length - 1]).toMatchObject({
      time: NOW,
      bac: 0,
      kind: 'current',
    })
    expect(series.projectionPoints).toEqual([])
    expect(series.domainEnd).toBe(NOW)
  })

  test('keeps same-timestamp drinks monotonically non-decreasing in X', () => {
    // given
    const sharedTime = NOW - MS_PER_HOUR
    const drinks = [
      makeDrink({
        name: 'Second',
        time: sharedTime,
        bac: 0.05,
        origBac: 0.03,
        bacWhenAdded: 0.02,
      }),
      makeDrink({
        name: 'First',
        time: sharedTime,
        bac: 0.02,
        origBac: 0.02,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.05 })

    // then
    expectNonDecreasing(times(series.points))
    expect(series.points.map((point) => point.label)).toEqual([
      'First',
      'First',
      'Second',
      'Second',
      'Current',
    ])
  })

  test('interpolates a left-boundary point when decay crosses the 12h window', () => {
    // given
    const drinkTime = NOW - 13 * MS_PER_HOUR
    const drinks = [
      makeDrink({
        name: 'Big drink',
        time: drinkTime,
        bac: 0.005,
        origBac: 0.2,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.005, range: '12h' })

    // then
    const windowStart = NOW - 12 * MS_PER_HOUR
    expect(series.points[0]!.time).toBe(windowStart)
    expect(series.points[0]!.kind).toBe('boundary')
    expect(series.points[0]!.bac).toBeCloseTo(0.185, 3)
    expect(series.domainStart).toBe(windowStart)
    expect(series.hasDrinksInRange).toBe(true)
  })

  test('reports no in-range activity when all drinks and decay predate the window', () => {
    // given
    const drinks = [
      makeDrink({
        name: 'Old beer',
        time: NOW - 20 * MS_PER_HOUR,
        bac: 0,
        origBac: 0.02,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const twelveHour = build({ drinks, bac: 0, range: '12h' })
    const twentyFourHour = build({ drinks, bac: 0, range: '24h' })
    const all = build({ drinks, bac: 0, range: 'all' })

    // then
    expect(twelveHour.hasDrinksInRange).toBe(false)
    expect(twelveHour.points.map((point) => point.kind)).toEqual(['current'])
    expect(twentyFourHour.hasDrinksInRange).toBe(true)
    expect(all.hasDrinksInRange).toBe(true)
    expect(all.points.some((point) => point.label === 'Old beer')).toBe(true)
  })

  test('projects to zero with no limit-crossing point when at or below the limit', () => {
    // given
    const drinks = [
      makeDrink({
        name: 'Beer',
        time: NOW - MS_PER_HOUR,
        bac: 0.02,
        origBac: 0.02,
        bacWhenAdded: 0,
      }),
    ]
    const expectedZero = NOW + (0.02 / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR

    // when
    const series = build({ drinks, bac: 0.02, prefs: { limit: 0.03 } })

    // then
    expect(series.projectionPoints.map((point) => point.kind)).toEqual([
      'current',
      'projected-zero',
    ])
    expect(series.projectionPoints[0]).toMatchObject({ time: NOW, bac: 0.02 })
    expect(series.projectionPoints[1]).toMatchObject({ time: expectedZero, bac: 0 })
    expect(series.domainEnd).toBe(expectedZero)
  })

  test('inserts a projected limit crossing when BAC is above the limit', () => {
    // given
    const drinks = [
      makeDrink({
        name: 'Wine',
        time: NOW - MS_PER_HOUR,
        bac: 0.04,
        origBac: 0.04,
        bacWhenAdded: 0,
      }),
    ]
    const expectedLimitTime = NOW + (0.01 / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR
    const expectedZero = NOW + (0.04 / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR

    // when
    const series = build({ drinks, bac: 0.04, prefs: { limit: 0.03 } })

    // then
    expect(series.projectionPoints.map((point) => point.kind)).toEqual([
      'current',
      'projected-limit',
      'projected-zero',
    ])
    expect(series.projectionPoints[1]).toMatchObject({
      time: expectedLimitTime,
      bac: 0.03,
      label: 'Projected limit',
    })
    expect(series.projectionPoints[2]).toMatchObject({
      time: expectedZero,
      bac: 0,
      label: 'Projected sober',
    })
    expect(series.domainEnd).toBe(expectedZero)
  })

  test('omits the limit crossing when the limit is zero', () => {
    // given
    const drinks = [
      makeDrink({
        name: 'Beer',
        time: NOW - MS_PER_HOUR,
        bac: 0.02,
        origBac: 0.02,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({ drinks, bac: 0.02, prefs: { limit: 0 } })

    // then
    expect(series.projectionPoints.map((point) => point.kind)).toEqual([
      'current',
      'projected-zero',
    ])
  })

  test('can disable projection while keeping now at the right edge', () => {
    // given
    const drinks = [
      makeDrink({
        name: 'Beer',
        time: NOW - MS_PER_HOUR,
        bac: 0.02,
        origBac: 0.02,
        bacWhenAdded: 0,
      }),
    ]

    // when
    const series = build({
      drinks,
      bac: 0.02,
      options: { includeProjection: false },
    })

    // then
    expect(series.projectionPoints).toEqual([])
    expect(series.domainEnd).toBe(NOW)
  })
})

describe('formatGraphTick', () => {
  const instant = Temporal.Instant.from('2024-01-15T15:04:00Z')
  const epochMs = instant.epochMilliseconds

  test('uses local wall-clock time for intraday spans', () => {
    expect(formatGraphTick(epochMs, 12 * MS_PER_HOUR, 'UTC')).toBe('3:04 PM')
    expect(formatGraphTick(epochMs, 24 * MS_PER_HOUR, 'UTC')).toBe('3:04 PM')
  })

  test('uses date and time for multi-day spans', () => {
    expect(formatGraphTick(epochMs, 3 * 24 * MS_PER_HOUR, 'UTC')).toBe('1/15 3:04 PM')
  })

  test('uses dates for long spans', () => {
    expect(formatGraphTick(epochMs, 30 * 24 * MS_PER_HOUR, 'UTC')).toBe('1/15')
  })

  test('honors the explicit time zone', () => {
    expect(formatGraphTick(epochMs, 12 * MS_PER_HOUR, 'America/New_York')).toBe('10:04 AM')
  })
})

describe('bacYMax', () => {
  test('provides a sensible minimum scale', () => {
    expect(bacYMax(0, 0)).toBeGreaterThanOrEqual(0.08)
  })

  test('leaves headroom above the peak and limit', () => {
    expect(bacYMax(0.05, 0)).toBeGreaterThan(0.05)
    expect(bacYMax(0.05, 0.08)).toBeGreaterThanOrEqual(0.08)
    expect(bacYMax(0.2, 0)).toBeGreaterThan(0.2)
  })
})
