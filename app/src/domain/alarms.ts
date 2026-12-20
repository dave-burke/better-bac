/**
 * Pure alarm planning and notification copy. Scheduling and delivery live in
 * the browser layer; this module only computes target epoch timestamps.
 */

import { calcTimeTo } from './bac'
import { clockMillis, type Clock } from './clock'
import { formatBac } from './formatting'
import type { BacState, Prefs } from './types'

export const MIN_ALARM_LEAD_MINUTES = 5
export const MS_PER_MINUTE = 60_000

export type AlarmKind = 'atLimit' | 'atZero'

export interface AlarmPlan {
  atLimitAt: number | null
  atZeroAt: number | null
}

export interface AlarmNotificationContent {
  title: string
  body: string
  tag: string
}

const ALARM_TAGS: Record<AlarmKind, string> = {
  atLimit: 'better-bac-at-limit',
  atZero: 'better-bac-at-zero',
}

/**
 * Compute when BAC is estimated to reach the configured limit and zero.
 * Targets within the lead window are omitted so frequent refreshes do not
 * continually re-arm an alarm that is already effectively here.
 */
export function computeAlarmPlan(
  state: Pick<BacState, 'bac'>,
  prefs: Pick<Prefs, 'alarms' | 'limit'>,
  clock: Clock,
): AlarmPlan {
  const empty: AlarmPlan = { atLimitAt: null, atZeroAt: null }
  if (!prefs.alarms || state.bac <= 0) {
    return empty
  }

  const now = clockMillis(clock)
  let atLimitAt: number | null = null
  let atZeroAt: number | null = null

  if (prefs.limit > 0) {
    const minutesToLimit = calcTimeTo(state.bac, prefs.limit, true)
    if (minutesToLimit > MIN_ALARM_LEAD_MINUTES) {
      atLimitAt = now + minutesToLimit * MS_PER_MINUTE
    }
  }

  const minutesToZero = calcTimeTo(state.bac, 0, true)
  if (minutesToZero > MIN_ALARM_LEAD_MINUTES) {
    atZeroAt = now + minutesToZero * MS_PER_MINUTE
  }

  return { atLimitAt, atZeroAt }
}

/** Build deterministic notification copy for an alarm kind. */
export function buildAlarmNotification(
  kind: AlarmKind,
  prefs: Pick<Prefs, 'limit'>,
): AlarmNotificationContent {
  const title = 'Better BAC'
  if (kind === 'atLimit') {
    return {
      title,
      body: `Your estimated BAC has reached ${formatBac(prefs.limit)}`,
      tag: ALARM_TAGS.atLimit,
    }
  }
  return {
    title,
    body: 'Your estimated BAC has reached zero',
    tag: ALARM_TAGS.atZero,
  }
}
