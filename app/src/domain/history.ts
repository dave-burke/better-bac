/**
 * History helpers for classifying drinks and formatting BAC-delta,
 * time-to-process, time-to-limit, and time-to-zero values.
 */

import { calcTimeTo, roundBac } from './bac'
import type { BacState, Drink, HistoryStatus, Prefs } from './types'

/** Return the history divider label for a drink, based on its remaining BAC. */
export function divideHistory(
  item: Pick<Drink, 'bac' | 'origBac'> | null | undefined,
): HistoryStatus | undefined {
  if (!item) {
    return undefined
  }
  if (item.bac === 0) {
    return 'Out of your system'
  }
  if (item.bac < item.origBac) {
    return 'Being processed'
  }
  return 'In your system'
}

export function formatBacDelta(drink: Pick<Drink, 'bacWhenAdded' | 'origBac'>): string {
  const roundedBacWhenAdded = roundBac(drink.bacWhenAdded)
  const roundedNewBac = roundBac(drink.bacWhenAdded + drink.origBac)
  return `${roundedBacWhenAdded}->${roundedNewBac}`
}

export function formatTimeToProcess(drinks: readonly Drink[], drink: Pick<Drink, 'time'>): string {
  let bacAhead = 0
  for (let i = drinks.length - 1; i >= 0; i--) {
    const current = drinks[i]!
    bacAhead += current.bac
    if (drink.time === current.time) {
      if (bacAhead === 0) {
        return ''
      }
      return 'Time left in your system: ' + calcTimeTo(bacAhead, 0)
    }
  }
  return 'N/A'
}

export function timeToLimit(state: BacState, prefs: Prefs, asInt: true): number
export function timeToLimit(state: BacState, prefs: Prefs, asInt?: false): string
export function timeToLimit(state: BacState, prefs: Prefs, asInt: boolean): number | string
export function timeToLimit(state: BacState, prefs: Prefs, asInt?: boolean): number | string {
  if (asInt) {
    return calcTimeTo(state.bac, prefs.limit, true)
  }
  return calcTimeTo(state.bac, prefs.limit)
}

export function timeToZero(state: BacState, asInt: true): number
export function timeToZero(state: BacState, asInt?: false): string
export function timeToZero(state: BacState, asInt: boolean): number | string
export function timeToZero(state: BacState, asInt?: boolean): number | string {
  if (asInt) {
    return calcTimeTo(state.bac, 0, true)
  }
  return calcTimeTo(state.bac, 0)
}

export interface StatusTimes {
  timeToLimit: string
  timeToZero: string
  minutesToLimit: number
  minutesToZero: number
}

export function statusTimes(state: BacState, prefs: Prefs): StatusTimes {
  return {
    timeToLimit: calcTimeTo(state.bac, prefs.limit),
    timeToZero: calcTimeTo(state.bac, 0),
    minutesToLimit: calcTimeTo(state.bac, prefs.limit, true),
    minutesToZero: calcTimeTo(state.bac, 0, true),
  }
}
