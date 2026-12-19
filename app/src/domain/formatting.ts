import { roundBac } from './bac'
import { systemTimeZone } from './clock'

export { formatBacDelta, formatTimeToProcess } from './history'

function toZonedDateTime(instant: Temporal.Instant, timeZone: string): Temporal.ZonedDateTime {
  return instant.toZonedDateTimeISO(timeZone)
}

/** Format time as h:mm AM/PM, with the approved 12-hour midnight fix. */
export function formatTime(instant: Temporal.Instant, timeZone: string = systemTimeZone()): string {
  const zoned = toZonedDateTime(instant, timeZone)
  const minutes = String(zoned.minute).padStart(2, '0')
  let hours = zoned.hour
  const suffix = hours >= 12 ? 'PM' : 'AM'

  if (hours > 12) {
    hours -= 12
  } else if (hours === 0) {
    hours = 12
  }

  return `${hours}:${minutes} ${suffix}`
}

/** Format date as m/d, optionally with /year. */
export function formatDate(
  instant: Temporal.Instant,
  timeZone: string = systemTimeZone(),
  withYear = false,
): string {
  const zoned = toZonedDateTime(instant, timeZone)
  let dateString = `${zoned.month}/${zoned.day}`
  if (withYear) {
    dateString += `/${zoned.year}`
  }
  return dateString
}

/** Format date/time as m/d h:mm AM/PM. */
export function formatDateTime(
  instant: Temporal.Instant,
  timeZone: string = systemTimeZone(),
): string {
  return `${formatDate(instant, timeZone)} ${formatTime(instant, timeZone)}`
}

export function formatName(name: string): string {
  return name
}

export function formatAbv(abv: number): string {
  return `${abv}%`
}

export function formatVol(vol: number, units: string | { units: string }): string {
  const unitLabel = typeof units === 'string' ? units : units.units
  return `${vol}${unitLabel}`
}

export function formatBac(bac: number): string {
  return String(roundBac(bac))
}
