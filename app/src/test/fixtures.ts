import type { BacState, Drink, Prefs } from '../domain/types'
import { createDefaultDomainData } from '../persistence/defaults'
import type { DomainData } from '../persistence/types'

export const TEST_NOW = 1_705_320_000_000

export function makeDrink(overrides: Partial<Drink> & Pick<Drink, 'name'>): Drink {
  return {
    abv: 5,
    vol: 16,
    units: 'oz',
    bac: 0.02,
    origBac: 0.02,
    bacWhenAdded: 0,
    time: TEST_NOW,
    ...overrides,
  }
}

export function makeDomainData({
  now = TEST_NOW,
  drinks = [],
  bac = 0,
  lastUpdate = now,
  prefs = {},
}: {
  now?: number
  drinks?: Drink[]
  bac?: number
  lastUpdate?: number
  prefs?: Partial<Prefs>
} = {}): DomainData {
  const defaults = createDefaultDomainData(() => Temporal.Instant.fromEpochMilliseconds(now))
  const state: BacState = { bac, lastUpdate, drinks }
  return {
    ...defaults,
    state,
    prefs: { ...defaults.prefs, ...prefs },
  }
}
