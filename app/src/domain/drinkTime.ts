import type { Clock } from './clock'

export interface ResolvedDrinkTime {
  /** Epoch milliseconds for the resolved instant. */
  time: number
  /** True when the selected wall-clock time fell on the previous calendar day. */
  isYesterday: boolean
}

/**
 * Resolve a wall-clock time against the current day. A time later than now is
 * interpreted as the same time yesterday, keeping the result within the past
 * 24 hours. Subtracting a calendar day on a ZonedDateTime stays DST-safe.
 */
export function resolvePastTime(
  time: Temporal.PlainTime,
  clock: Clock,
  timeZone: string,
): ResolvedDrinkTime {
  const now = clock().toZonedDateTimeISO(timeZone)
  const today = now.toPlainDate().toZonedDateTime({ timeZone, plainTime: time })

  if (Temporal.ZonedDateTime.compare(today, now) > 0) {
    const yesterday = today.subtract({ days: 1 })
    return { time: yesterday.epochMilliseconds, isYesterday: true }
  }

  return { time: today.epochMilliseconds, isYesterday: false }
}

/**
 * Resolve a local date and wall-clock time to epoch milliseconds, or null when
 * that instant is in the future.
 */
export function resolvePastDateTime(
  date: Temporal.PlainDate,
  time: Temporal.PlainTime,
  clock: Clock,
  timeZone: string,
): number | null {
  const resolved = date.toZonedDateTime({ timeZone, plainTime: time }).epochMilliseconds
  return resolved > clock().epochMilliseconds ? null : resolved
}
