import type { Clock } from '../domain/clock'
import type { BacState, Drink, DrinkUnits, FavoriteDrink, Prefs, RawPrefs } from '../domain/types'
import { normalizePrefs } from '../domain/validation'
import { createDefaultDomainData } from './defaults'
import { CURRENT_SCHEMA_VERSION, type DomainData, type Flags } from './types'

type FieldResult<T> = { ok: true; value: T } | { ok: false; reason: string }

export type EnvelopeValidation =
  { valid: true; data: DomainData } | { valid: false; reason: string }

const UNSAFE_FLAG_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isNumericInput(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value)
  }
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))
}

function isDrinkUnits(value: unknown): value is DrinkUnits {
  return value === 'oz' || value === 'ml'
}

function requiredNumber(
  record: Record<string, unknown>,
  field: string,
  owner: string,
): FieldResult<number> {
  const value = record[field]
  if (!isFiniteNumber(value)) {
    return { ok: false, reason: `${owner}.${field} must be a finite number` }
  }
  return { ok: true, value }
}

function parseDrink(raw: unknown, index: number): FieldResult<Drink> {
  const owner = `state.drinks[${index}]`
  if (!isRecord(raw)) {
    return { ok: false, reason: `${owner} must be an object` }
  }

  const name = raw.name
  if (typeof name !== 'string') {
    return { ok: false, reason: `${owner}.name must be a string` }
  }
  if (!isDrinkUnits(raw.units)) {
    return { ok: false, reason: `${owner}.units must be "oz" or "ml"` }
  }

  const abv = requiredNumber(raw, 'abv', owner)
  if (!abv.ok) return abv
  const vol = requiredNumber(raw, 'vol', owner)
  if (!vol.ok) return vol
  const bac = requiredNumber(raw, 'bac', owner)
  if (!bac.ok) return bac
  const origBac = requiredNumber(raw, 'origBac', owner)
  if (!origBac.ok) return origBac
  const bacWhenAdded = requiredNumber(raw, 'bacWhenAdded', owner)
  if (!bacWhenAdded.ok) return bacWhenAdded
  const time = requiredNumber(raw, 'time', owner)
  if (!time.ok) return time

  return {
    ok: true,
    value: {
      name,
      abv: abv.value,
      vol: vol.value,
      units: raw.units,
      bac: bac.value,
      origBac: origBac.value,
      bacWhenAdded: bacWhenAdded.value,
      time: time.value,
    },
  }
}

function parseState(raw: unknown, fallback: BacState): FieldResult<BacState> {
  if (raw === undefined) {
    return { ok: true, value: fallback }
  }
  if (!isRecord(raw)) {
    return { ok: false, reason: 'state must be an object' }
  }

  const bac =
    raw.bac === undefined
      ? { ok: true as const, value: fallback.bac }
      : requiredNumber(raw, 'bac', 'state')
  if (!bac.ok) return bac

  const lastUpdate =
    raw.lastUpdate === undefined
      ? { ok: true as const, value: fallback.lastUpdate }
      : requiredNumber(raw, 'lastUpdate', 'state')
  if (!lastUpdate.ok) return lastUpdate

  let drinks: Drink[]
  if (raw.drinks === undefined) {
    drinks = fallback.drinks
  } else {
    if (!Array.isArray(raw.drinks)) {
      return { ok: false, reason: 'state.drinks must be an array' }
    }
    drinks = []
    for (let index = 0; index < raw.drinks.length; index += 1) {
      const drink = parseDrink(raw.drinks[index], index)
      if (!drink.ok) return drink
      drinks.push(drink.value)
    }
  }

  return {
    ok: true,
    value: {
      bac: bac.value,
      lastUpdate: lastUpdate.value,
      drinks,
    },
  }
}

function optionalEnum<T extends string>(
  raw: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
): FieldResult<T | undefined> {
  const value = raw[field]
  if (value === undefined) {
    return { ok: true, value: undefined }
  }
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    return {
      ok: false,
      reason: `prefs.${field} must be one of ${allowed.join(', ')}`,
    }
  }
  return { ok: true, value: value as T }
}

function optionalBoolean(
  raw: Record<string, unknown>,
  field: string,
): FieldResult<boolean | undefined> {
  const value = raw[field]
  if (value === undefined) {
    return { ok: true, value: undefined }
  }
  if (typeof value !== 'boolean') {
    return { ok: false, reason: `prefs.${field} must be a boolean` }
  }
  return { ok: true, value }
}

function optionalFiniteNumber(
  raw: Record<string, unknown>,
  field: string,
): FieldResult<number | undefined> {
  const value = raw[field]
  if (value === undefined) {
    return { ok: true, value: undefined }
  }
  if (!isFiniteNumber(value)) {
    return { ok: false, reason: `prefs.${field} must be a finite number` }
  }
  return { ok: true, value }
}

function parsePrefs(raw: unknown, fallback: Prefs): FieldResult<Prefs> {
  if (raw === undefined) {
    return { ok: true, value: fallback }
  }
  if (!isRecord(raw)) {
    return { ok: false, reason: 'prefs must be an object' }
  }

  const gender = optionalEnum(raw, 'gender', ['m', 'f'] as const)
  if (!gender.ok) return gender
  const units = optionalEnum(raw, 'units', ['imperial', 'metric'] as const)
  if (!units.ok) return units
  const calc = optionalEnum(raw, 'calc', ['widmark', 'watson'] as const)
  if (!calc.ok) return calc
  const theme = optionalEnum(raw, 'theme', ['system', 'light', 'dark', 'mojo'] as const)
  if (!theme.ok) return theme

  const alarms = optionalBoolean(raw, 'alarms')
  if (!alarms.ok) return alarms
  const importNew = optionalBoolean(raw, 'importNew')
  if (!importNew.ok) return importNew
  const importUpdated = optionalBoolean(raw, 'importUpdated')
  if (!importUpdated.ok) return importUpdated

  const customDrinkUrl = raw.customDrinkUrl
  if (customDrinkUrl !== undefined && typeof customDrinkUrl !== 'string') {
    return { ok: false, reason: 'prefs.customDrinkUrl must be a string' }
  }

  for (const field of ['height', 'weight', 'age', 'limit'] as const) {
    const value = raw[field]
    if (value !== undefined && !isNumericInput(value)) {
      return { ok: false, reason: `prefs.${field} must be a finite number` }
    }
  }

  const historyMaxDays = optionalFiniteNumber(raw, 'historyMaxDays')
  if (!historyMaxDays.ok) return historyMaxDays
  const historyMaxLength = optionalFiniteNumber(raw, 'historyMaxLength')
  if (!historyMaxLength.ok) return historyMaxLength

  // Profile bounds and integer normalization remain owned by the core domain.
  const normalized = normalizePrefs(raw as RawPrefs, fallback)
  return {
    ok: true,
    value: {
      ...normalized.values,
      gender: gender.value ?? fallback.gender,
      units: units.value ?? fallback.units,
      calc: calc.value ?? fallback.calc,
      theme: theme.value ?? fallback.theme,
      historyMaxDays: historyMaxDays.value ?? fallback.historyMaxDays,
      historyMaxLength: historyMaxLength.value ?? fallback.historyMaxLength,
      alarms: alarms.value ?? fallback.alarms,
      customDrinkUrl: customDrinkUrl ?? fallback.customDrinkUrl,
      importNew: importNew.value ?? fallback.importNew,
      importUpdated: importUpdated.value ?? fallback.importUpdated,
    },
  }
}

function parseFavorite(raw: unknown, index: number): FieldResult<FavoriteDrink> {
  const owner = `favDrinks[${index}]`
  if (!isRecord(raw)) {
    return { ok: false, reason: `${owner} must be an object` }
  }
  if (typeof raw.name !== 'string') {
    return { ok: false, reason: `${owner}.name must be a string` }
  }
  if (!isDrinkUnits(raw.units)) {
    return { ok: false, reason: `${owner}.units must be "oz" or "ml"` }
  }

  const abv = requiredNumber(raw, 'abv', owner)
  if (!abv.ok) return abv
  const vol = requiredNumber(raw, 'vol', owner)
  if (!vol.ok) return vol
  const count = requiredNumber(raw, 'count', owner)
  if (!count.ok) return count
  const lastTime = requiredNumber(raw, 'lastTime', owner)
  if (!lastTime.ok) return lastTime

  let updated: number | undefined
  if (raw.updated !== undefined) {
    if (!isFiniteNumber(raw.updated)) {
      return { ok: false, reason: `${owner}.updated must be a finite number` }
    }
    updated = raw.updated
  }

  return {
    ok: true,
    value: {
      name: raw.name,
      abv: abv.value,
      vol: vol.value,
      units: raw.units,
      count: count.value,
      lastTime: lastTime.value,
      ...(updated === undefined ? {} : { updated }),
    },
  }
}

function parseFavorites(raw: unknown, fallback: FavoriteDrink[]): FieldResult<FavoriteDrink[]> {
  if (raw === undefined) {
    return { ok: true, value: fallback }
  }
  if (!Array.isArray(raw)) {
    return { ok: false, reason: 'favDrinks must be an array' }
  }

  const favorites: FavoriteDrink[] = []
  for (let index = 0; index < raw.length; index += 1) {
    const favorite = parseFavorite(raw[index], index)
    if (!favorite.ok) return favorite
    favorites.push(favorite.value)
  }
  return { ok: true, value: favorites }
}

function parseFlags(raw: unknown): FieldResult<Flags> {
  if (raw === undefined) {
    return { ok: true, value: {} }
  }
  if (!isRecord(raw)) {
    return { ok: false, reason: 'flags must be an object' }
  }

  const flags: Flags = {}
  for (const [key, value] of Object.entries(raw)) {
    if (UNSAFE_FLAG_KEYS.has(key)) {
      continue
    }
    if (typeof value !== 'boolean') {
      return { ok: false, reason: `flags.${key} must be a boolean` }
    }
    flags[key] = value
  }
  return { ok: true, value: flags }
}

/** Validate an already-migrated envelope and merge missing fields with defaults. */
export function validateEnvelope(
  input: unknown,
  clock: Clock,
  expectedVersion: number = CURRENT_SCHEMA_VERSION,
): EnvelopeValidation {
  if (!isRecord(input)) {
    return { valid: false, reason: 'Stored data is not an object' }
  }
  if (input.schemaVersion !== expectedVersion) {
    return { valid: false, reason: 'Stored schema version does not match the app version' }
  }

  const defaults = createDefaultDomainData(clock)
  const state = parseState(input.state, defaults.state)
  if (!state.ok) return { valid: false, reason: state.reason }

  const prefs = parsePrefs(input.prefs, defaults.prefs)
  if (!prefs.ok) return { valid: false, reason: prefs.reason }

  const favDrinks = parseFavorites(input.favDrinks, defaults.favDrinks)
  if (!favDrinks.ok) return { valid: false, reason: favDrinks.reason }

  const flags = parseFlags(input.flags)
  if (!flags.ok) return { valid: false, reason: flags.reason }

  return {
    valid: true,
    data: {
      state: state.value,
      prefs: prefs.value,
      favDrinks: favDrinks.value,
      flags: flags.value,
    },
  }
}
