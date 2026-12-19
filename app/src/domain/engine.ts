import { calcBacIncrease, calcBacDecrease, roundBac } from './bac'
import { clockMillis, type Clock } from './clock'
import { createDefaultState } from './defaults'
import type { BacState, Drink, DrinkDraft, Prefs } from './types'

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

/** Insert newest-first, matching MainAssistant.addDrink ordering. */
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

/**
 * High-level legacy addDrink: insert, recalculate, then run the state portion
 * of updateStatus (zero-BAC cleanup).
 */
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

/** High-level legacy handleDrinkDelete: splice, recalculate, updateStatus. */
export function removeDrink(state: BacState, index: number, clock: Clock): void {
  if (!Number.isInteger(index) || index < 0 || index >= state.drinks.length) {
    return
  }
  state.drinks.splice(index, 1)
  recalculate(state, clock)
  updateStatus(state)
}

/** High-level legacy refresh: sober up by elapsed time, then updateStatus. */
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
 * State portion of legacy updateStatus: when rounded BAC is zero, sober up
 * 60 seconds to clear the drinks and force BAC to zero.
 */
export function updateStatus(state: BacState): void {
  const roundedBac = roundBac(state.bac)
  if (roundedBac <= 0) {
    soberUp(state, 60000)
    state.bac = 0
  }
}

/** Clear-all: fresh zero state with a current timestamp. */
export function clearAll(clock: Clock): BacState {
  return createDefaultState(clock)
}

/** Startup history cleanup from StageAssistant.cleanHistory. */
export function cleanHistory(state: BacState, prefs: Prefs, clock: Clock): void {
  const oldestHistoryTime = clockMillis(clock) - prefs.historyMaxDays * 86400000
  let historyCount = 0

  for (let i = 0; i < state.drinks.length; i++) {
    const drink = state.drinks[i]!
    if (drink.bac > 0) {
      continue // current drink
    } else if (historyCount >= prefs.historyMaxLength) {
      // Too many history items
      cleanHistoryAt(state, i)
      break
    } else if (drink.time < oldestHistoryTime) {
      // History items too old
      cleanHistoryAt(state, i)
      break
    } else {
      historyCount++
    }
  }
}

export function cleanHistoryAt(state: BacState, cleanPoint: number): void {
  state.drinks.splice(cleanPoint, state.drinks.length - cleanPoint)
}
