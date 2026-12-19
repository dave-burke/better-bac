/**
 * Time source for domain code. Production uses Temporal.Now; tests inject a
 * fixed instant so elapsed-time behavior is deterministic.
 */
export type Clock = () => Temporal.Instant

export const systemClock: Clock = () => Temporal.Now.instant()

export function clockMillis(clock: Clock): number {
  return clock().epochMilliseconds
}

/** System time zone id. */
export function systemTimeZone(): string {
  return Temporal.Now.timeZoneId()
}
