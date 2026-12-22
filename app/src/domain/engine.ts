/**
 * Drink-state engine. Creates and orders drinks, recalculates their BAC
 * contributions, applies decay, and maintains drink history.
 */

import { calcBacIncrease, calcBacDecrease, roundBac } from './bac'
import { clockMillis, type Clock } from './clock'
import type { BacState, Drink, DrinkDraft, Prefs } from './types'

const MILLISECONDS_PER_DAY = 86_400_000

/** Create a drink and calculate its BAC contribution from prefs. */
export function createDrink(prefs: Prefs, draft: DrinkDraft, clock: Clock): Drink {
  const time = draft.time ?? clockMillis(clock)
  const bac = calcBacIncrease(prefs, draft)
  return {
    name: draft.name,
    abv: draft.abv,
    vol: draft.vol,
    units: draft.units,
    bac,
    origBac: bac,
    bacWhenAdded: 0,
    time,
  }
}

/** Insert a drink so the list stays newest-first. */
export function insertDrink(drinks: Drink[], drink: Drink): void {
  let inserted = -1
  for (let i = 0; i < drinks.length; i++) {
    if (drink.time > drinks[i]!.time) {
      drinks.splice(i, 0, drink)
      inserted = i
      break
    }
  }
  if (inserted === -1) {
    drinks.push(drink)
  }
}

/** Insert a drink, recalculate, then run the zero-BAC cleanup. */
export function addDrink(state: BacState, drink: Drink, clock: Clock): void {
  insertDrink(state.drinks, drink)
  recalculate(state, clock)
  updateStatus(state)
}

export function createAndAddDrink(
  state: BacState,
  prefs: Prefs,
  draft: DrinkDraft,
  clock: Clock,
): Drink {
  const drink = createDrink(prefs, draft, clock)
  addDrink(state, drink, clock)
  return drink
}

/**
 * Replace a drink's details and recompute its BAC contribution, then
 * recalculate and run the zero-BAC cleanup. The drink keeps its list position
 * unless its time changes.
 */
export function updateDrink(
  state: BacState,
  prefs: Prefs,
  index: number,
  draft: DrinkDraft,
  clock: Clock,
): void {
  const previous = state.drinks[index]
  if (!previous) {
    return
  }
  const drink = createDrink(prefs, { ...draft, time: draft.time ?? previous.time }, clock)
  if (drink.time === previous.time) {
    state.drinks[index] = drink
  } else {
    state.drinks.splice(index, 1)
    insertDrink(state.drinks, drink)
  }
  recalculate(state, clock)
  updateStatus(state)
}

/** Remove a drink, recalculate, then run the zero-BAC cleanup. */
export function removeDrink(state: BacState, index: number, clock: Clock): void {
  if (!Number.isInteger(index) || index < 0 || index >= state.drinks.length) {
    return
  }
  state.drinks.splice(index, 1)
  recalculate(state, clock)
  updateStatus(state)
}

/** Sober up by elapsed time, then run the zero-BAC cleanup. */
export function refresh(state: BacState, clock: Clock): void {
  soberUp(state, getTimeSinceLastUpdate(state, clock))
  updateStatus(state)
}

export function getTimeSinceLastUpdate(state: BacState, clock: Clock): number {
  const newUpdateTime = clockMillis(clock)
  const milliseconds = newUpdateTime - state.lastUpdate
  state.lastUpdate = newUpdateTime
  return milliseconds
}

/**
 * Recompute drink contributions after profile or formula changes, then replay
 * the drink timeline so current BAC, statuses, and time estimates stay in sync.
 */
export function recalculateForPrefs(state: BacState, prefs: Prefs, clock: Clock): void {
  for (const drink of state.drinks) {
    drink.origBac = calcBacIncrease(prefs, drink)
  }
  recalculate(state, clock)
  updateStatus(state)
}

export function recalculate(state: BacState, clock: Clock): void {
  if (state.drinks.length === 0) {
    state.bac = 0
    state.lastUpdate = clockMillis(clock)
  } else {
    state.bac = 0
    state.lastUpdate = state.drinks[state.drinks.length - 1]!.time

    for (let i = state.drinks.length - 1; i >= 0; i--) {
      const drink = state.drinks[i]!
      soberUp(state, drink.time - state.lastUpdate)

      // reset drink
      drink.bac = drink.origBac
      drink.bacWhenAdded = state.bac

      state.bac += drink.bac
      state.lastUpdate = drink.time
    }
  }
  soberUp(state, getTimeSinceLastUpdate(state, clock))
}

export function soberUp(state: BacState, milliseconds: number): void {
  let bacDelta = calcBacDecrease(milliseconds)

  state.bac -= bacDelta
  if (state.bac < 0) {
    state.bac = 0
  }

  for (let i = state.drinks.length - 1; i >= 0; i--) {
    const drink = state.drinks[i]!
    if (drink.bac === 0) {
      // skip
    } else if (drink.bac <= bacDelta) {
      bacDelta -= drink.bac
      drink.bac = 0
    } else {
      drink.bac -= bacDelta
      bacDelta = 0
      break
    }
  }
}

/**
 * When rounded BAC is zero, sober up 60 seconds to clear the drinks and force
 * BAC to zero.
 */
export function updateStatus(state: BacState): void {
  const roundedBac = roundBac(state.bac)
  if (roundedBac <= 0) {
    soberUp(state, 60000)
    state.bac = 0
  }
}

/** Find the first expired or excess history item, or -1 when nothing needs pruning. */
export function findHistoryCleanPoint(
  state: Pick<BacState, 'drinks'>,
  prefs: Pick<Prefs, 'historyMaxDays' | 'historyMaxLength'>,
  clock: Clock,
): number {
  const oldestHistoryTime = clockMillis(clock) - prefs.historyMaxDays * MILLISECONDS_PER_DAY
  let historyCount = 0

  for (let i = 0; i < state.drinks.length; i++) {
    const drink = state.drinks[i]!
    if (drink.bac > 0) {
      continue // current drink
    }
    if (historyCount >= prefs.historyMaxLength || drink.time < oldestHistoryTime) {
      return i
    }
    historyCount++
  }

  return -1
}

/** Startup history cleanup. */
export function cleanHistory(state: BacState, prefs: Prefs, clock: Clock): void {
  const cleanPoint = findHistoryCleanPoint(state, prefs, clock)
  if (cleanPoint !== -1) {
    cleanHistoryAt(state, cleanPoint)
  }
}

export function cleanHistoryAt(state: BacState, cleanPoint: number): void {
  state.drinks.splice(cleanPoint, state.drinks.length - cleanPoint)
}
