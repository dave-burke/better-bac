import { describe, expect, test } from 'vitest'

import {
  buildAlarmNotification,
  computeAlarmPlan,
  MIN_ALARM_LEAD_MINUTES,
  MS_PER_MINUTE,
} from './alarms'
import type { Clock } from './clock'
import type { BacState, Prefs } from './types'

const NOW = 1_705_320_000_000

function fixedClock(epochMilliseconds: number): Clock {
  return () => Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
}

function stateWithBac(bac: number): Pick<BacState, 'bac'> {
  return { bac }
}

function prefsWith(overrides: Partial<Pick<Prefs, 'alarms' | 'limit'>> = {}) {
  return { alarms: true, limit: 0.08, ...overrides }
}

describe('computeAlarmPlan', () => {
  test('returns no alarms when alarms are disabled', () => {
    // given
    const prefs = prefsWith({ alarms: false })

    // when
    const plan = computeAlarmPlan(stateWithBac(0.2), prefs, fixedClock(NOW))

    // then
    expect(plan).toEqual({ atLimitAt: null, atZeroAt: null })
  })

  test('returns no alarms when BAC is zero', () => {
    // when
    const plan = computeAlarmPlan(stateWithBac(0), prefsWith(), fixedClock(NOW))

    // then
    expect(plan).toEqual({ atLimitAt: null, atZeroAt: null })
  })

  test('clears the limit alarm at or below the lead window', () => {
    // given: limit reached exactly at the lead-time boundary
    const bac = 0.08 + MIN_ALARM_LEAD_MINUTES * 0.00025

    // when
    const plan = computeAlarmPlan(stateWithBac(bac), prefsWith(), fixedClock(NOW))

    // then
    expect(plan.atLimitAt).toBeNull()
    expect(plan.atZeroAt).not.toBeNull()
  })

  test('schedules both alarms beyond the lead window', () => {
    // given
    const bac = 0.02
    const limit = 0.005

    // when
    const plan = computeAlarmPlan(stateWithBac(bac), prefsWith({ limit }), fixedClock(NOW))

    // then
    expect(plan.atLimitAt).toBe(NOW + 60 * MS_PER_MINUTE)
    expect(plan.atZeroAt).toBe(NOW + 80 * MS_PER_MINUTE)
  })

  test('schedules only zero when BAC is already at or below the limit', () => {
    // when
    const plan = computeAlarmPlan(stateWithBac(0.02), prefsWith({ limit: 0.08 }), fixedClock(NOW))

    // then
    expect(plan.atLimitAt).toBeNull()
    expect(plan.atZeroAt).toBe(NOW + 80 * MS_PER_MINUTE)
  })

  test('omits the limit alarm when the limit is zero', () => {
    // when
    const plan = computeAlarmPlan(stateWithBac(0.02), prefsWith({ limit: 0 }), fixedClock(NOW))

    // then
    expect(plan.atLimitAt).toBeNull()
    expect(plan.atZeroAt).toBe(NOW + 80 * MS_PER_MINUTE)
  })
})

describe('buildAlarmNotification', () => {
  test('formats the limit alarm and its deterministic tag', () => {
    // when
    const content = buildAlarmNotification('atLimit', { limit: 0.08 })

    // then
    expect(content).toEqual({
      title: 'Better BAC',
      body: 'Your estimated BAC has reached 0.08',
      tag: 'better-bac-at-limit',
    })
  })

  test('formats the zero alarm and its deterministic tag', () => {
    // when
    const content = buildAlarmNotification('atZero', { limit: 0.08 })

    // then
    expect(content).toEqual({
      title: 'Better BAC',
      body: 'Your estimated BAC has reached zero',
      tag: 'better-bac-at-zero',
    })
  })
})
