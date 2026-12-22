import { describe, expect, test } from 'vitest'

import type { Clock } from './clock'
import { resolvePastDateTime, resolvePastTime } from './drinkTime'

const TIME_ZONE = 'America/New_York'

function clockAt(zoned: string): Clock {
  const instant = Temporal.ZonedDateTime.from(zoned).toInstant()
  return () => instant
}

function epoch(zoned: string): number {
  return Temporal.ZonedDateTime.from(zoned).epochMilliseconds
}

describe('resolvePastTime', () => {
  test('keeps an earlier wall-clock time on the current day', () => {
    // given
    const clock = clockAt('2026-01-15T12:00:00-05:00[America/New_York]')

    // when
    const result = resolvePastTime(Temporal.PlainTime.from('09:30'), clock, TIME_ZONE)

    // then
    expect(result).toEqual({
      time: epoch('2026-01-15T09:30:00-05:00[America/New_York]'),
      isYesterday: false,
    })
  })

  test('treats the same minute as today even when seconds have advanced', () => {
    // given
    const clock = clockAt('2026-01-15T12:00:45-05:00[America/New_York]')

    // when
    const result = resolvePastTime(Temporal.PlainTime.from('12:00'), clock, TIME_ZONE)

    // then
    expect(result).toEqual({
      time: epoch('2026-01-15T12:00:00-05:00[America/New_York]'),
      isYesterday: false,
    })
  })

  test('wraps a future wall-clock time to the previous calendar day', () => {
    // given
    const clock = clockAt('2026-01-15T12:00:00-05:00[America/New_York]')

    // when
    const result = resolvePastTime(Temporal.PlainTime.from('12:01'), clock, TIME_ZONE)

    // then
    expect(result).toEqual({
      time: epoch('2026-01-14T12:01:00-05:00[America/New_York]'),
      isYesterday: true,
    })
  })

  test('subtracts a calendar day across the spring DST transition', () => {
    // given
    const clock = clockAt('2026-03-08T12:00:00-04:00[America/New_York]')

    // when
    const result = resolvePastTime(Temporal.PlainTime.from('13:00'), clock, TIME_ZONE)

    // then
    expect(result.isYesterday).toBe(true)
    expect(result.time).toBe(epoch('2026-03-07T13:00:00-05:00[America/New_York]'))
    expect(epoch('2026-03-08T13:00:00-04:00[America/New_York]') - result.time).toBe(
      23 * 60 * 60 * 1000,
    )
  })

  test('subtracts a calendar day across the fall DST transition', () => {
    // given
    const clock = clockAt('2026-11-01T12:00:00-05:00[America/New_York]')

    // when
    const result = resolvePastTime(Temporal.PlainTime.from('13:00'), clock, TIME_ZONE)

    // then
    expect(result.isYesterday).toBe(true)
    expect(result.time).toBe(epoch('2026-10-31T13:00:00-04:00[America/New_York]'))
    expect(epoch('2026-11-01T13:00:00-05:00[America/New_York]') - result.time).toBe(
      25 * 60 * 60 * 1000,
    )
  })
})

describe('resolvePastDateTime', () => {
  const clock = clockAt('2026-01-15T12:00:00-05:00[America/New_York]')

  function resolve(date: string, time: string): number | null {
    return resolvePastDateTime(
      Temporal.PlainDate.from(date),
      Temporal.PlainTime.from(time),
      clock,
      TIME_ZONE,
    )
  }

  test('keeps the given date, however long ago', () => {
    // given / when
    const result = resolve('2026-01-02', '23:15')

    // then
    expect(result).toBe(epoch('2026-01-02T23:15:00-05:00[America/New_York]'))
  })

  test('accepts the current minute', () => {
    // given / when
    const result = resolve('2026-01-15', '12:00')

    // then
    expect(result).toBe(epoch('2026-01-15T12:00:00-05:00[America/New_York]'))
  })

  test.each([
    ['2026-01-15', '12:01'],
    ['2026-01-16', '00:00'],
  ])('rejects the future instant %s %s', (date, time) => {
    // given / when
    const result = resolve(date, time)

    // then
    expect(result).toBeNull()
  })
})
