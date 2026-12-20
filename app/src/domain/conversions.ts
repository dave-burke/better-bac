export function roundOneDecimal(unrounded: number): number {
  return Math.round(unrounded * 10) / 10
}

// Volume (technically oz is weight)
export function ozToMl(oz: number): number {
  return roundOneDecimal(29.5735296 * oz)
}

export function mlToOz(ml: number): number {
  return roundOneDecimal(0.0338140227 * ml)
}

// Weight (technically kg is mass)
export function lbsToKg(lbs: number): number {
  // 0.45359237
  return roundOneDecimal(0.4536 * lbs)
}

export function kgToLbs(kg: number): number {
  // 2.20462262
  return roundOneDecimal(2.2046 * kg)
}

// Prefs shows whole pounds. Metric weight keeps one decimal via lbsToKg, which
// is fine enough that converting back to whole pounds does not drift.
export function kgToLbsWhole(kg: number): number {
  return Math.round(2.2046 * kg)
}

// Height
export function inToCm(inches: number): number {
  return roundOneDecimal(2.54 * inches)
}

export function cmToIn(cm: number): number {
  // 0.393700787
  return roundOneDecimal(0.3937 * cm)
}

export const conversions = {
  ozToMl,
  mlToOz,
  lbsToKg,
  kgToLbs,
  inToCm,
  cmToIn,
  round: roundOneDecimal,
}
