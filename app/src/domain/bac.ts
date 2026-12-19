/**
 * BAC calculations: Widmark/Watson drink contributions, total body water,
 * fixed-rate decay, time-to-target estimates, and BAC rounding.
 */

import { kgToLbs, lbsToKg, inToCm, mlToOz } from './conversions'
import type { Drink, Gender, Prefs } from './types'

export const BAC_DECREASE_PER_HOUR = 0.015

export type BacDrinkInput = Pick<Drink, 'abv' | 'vol' | 'units'>

export function calcBacIncrease(prefs: Prefs, drink: BacDrinkInput): number {
  const abv = drink.abv / 100 // convert to percentage
  let drinkOz: number
  if (drink.units === 'ml') {
    drinkOz = mlToOz(drink.vol) * abv
  } else {
    drinkOz = drink.vol * abv // pure alcohol in fluid ounces
  }

  if (prefs.calc === 'watson') {
    let heightCm: number
    let weightKg: number
    if (prefs.units === 'metric') {
      heightCm = prefs.height
      weightKg = prefs.weight
    } else {
      heightCm = inToCm(prefs.height)
      weightKg = lbsToKg(prefs.weight)
    }
    return calcBacIncreaseWatson(drinkOz, heightCm, weightKg, prefs.gender, prefs.age)
  }

  // Widmark
  let weightLbs: number
  if (prefs.units === 'metric') {
    weightLbs = kgToLbs(prefs.weight)
  } else {
    weightLbs = prefs.weight
  }
  return calcBacIncreaseWidmark(drinkOz, prefs.gender, weightLbs)
}

export function calcBacIncreaseWidmark(drinkOz: number, gender: Gender, weightLbs: number): number {
  const r = gender === 'm' ? 0.68 : 0.55 // male: 0.58 low - 0.68 mid - 0.9 high
  let bacDelta = drinkOz / (weightLbs * r)
  bacDelta = bacDelta * 0.0514 // pounds per fluid ounce
  bacDelta = bacDelta * 1.055 // specific gravity of blood (grams per milliliter)
  bacDelta = bacDelta * 100 // grams per 100ml--Widmark's preferred units
  return bacDelta
}

export function calcBacIncreaseWatson(
  drinkOz: number,
  heightCm: number,
  weightKg: number,
  gender: Gender,
  age: number,
): number {
  const grams = drinkOz * 23.36 // (35/3); convert to grams
  const tbw = calcTbw(heightCm, weightKg, gender, age)

  // tbw is in liters
  let bacDelta = grams * (0.8 / tbw) // grams per liter
  bacDelta = bacDelta * 100 // grams per 100 milliliter
  bacDelta = bacDelta / 1000 // convert grams to kilograms?
  return bacDelta
}

export function calcTbw(heightCm: number, weightKg: number, gender: Gender, age: number): number {
  if (gender === 'm') {
    return 2.447 - 0.09516 * age + 0.1074 * heightCm + 0.3362 * weightKg
  }
  return -2.097 + 0.1069 * heightCm + 0.2466 * weightKg
}

export function calcBacDecrease(milliseconds: number): number {
  const timeDelta = milliseconds / 1000.0 / 60.0 / 60.0 // hours
  return BAC_DECREASE_PER_HOUR * timeDelta
}

export function calcTimeTo(currentBac: number, targetBac: number, asInt: true): number
export function calcTimeTo(currentBac: number, targetBac: number, asInt?: false): string
export function calcTimeTo(currentBac: number, targetBac: number, asInt: boolean): number | string
export function calcTimeTo(
  currentBac: number,
  targetBac: number,
  asInt?: boolean,
): number | string {
  let bacDelta = currentBac - targetBac
  if (bacDelta <= 0) {
    bacDelta = 0
  }

  const totalMinutes = Math.round(bacDelta / 0.00025)
  if (asInt) {
    return totalMinutes
  }

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours + 'h' + minutes + 'm'
}

export function roundBac(unrounded: number): number {
  return Math.round(unrounded * 10000) / 10000
}
