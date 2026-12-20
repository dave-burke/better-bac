import { cmToIn, inToCm, kgToLbs, lbsToKg } from './conversions'
import { createDefaultPrefs } from './defaults'
import type { DrinkDraft, DrinkUnits, Prefs, RawPrefs, UnitSystem } from './types'

export type ValidationIssueCode =
  'not-a-number' | 'below-minimum' | 'above-maximum' | 'required' | 'invalid'

export interface ValidationIssue {
  field: string
  code: ValidationIssueCode
  message: string
}

export interface NormalizationResult<T> {
  values: T
  issues: ValidationIssue[]
}

export interface DrinkValidationResult {
  valid: boolean
  issues: ValidationIssue[]
  drink?: DrinkDraft
}

export const HEIGHT_MIN = 1.0
export const HEIGHT_MAX = 300.0
export const WEIGHT_MIN = 1.0
export const WEIGHT_MAX = 1000.0
export const AGE_MIN = 1
export const AGE_MAX = 120
export const LIMIT_MIN = 0.0
export const LIMIT_MAX = 1.0
export const HISTORY_MAX_DAYS_MIN = 1
export const HISTORY_MAX_DAYS_MAX = 31
export const HISTORY_MAX_LENGTH_MIN = 0
export const HISTORY_MAX_LENGTH_MAX = 100

export type PrefsNumericField =
  'height' | 'weight' | 'age' | 'limit' | 'historyMaxDays' | 'historyMaxLength'

export type PrefsFieldValidation =
  { valid: true; value: number } | { valid: false; issue: ValidationIssue }

export interface PrefsUnitConversion {
  units: UnitSystem
  height: number
  weight: number
}

interface NumericFieldRule {
  min: number
  max: number
  integer: boolean
  label: string
}

const NUMERIC_FIELD_RULES: Record<PrefsNumericField, NumericFieldRule> = {
  height: { min: HEIGHT_MIN, max: HEIGHT_MAX, integer: false, label: 'Height' },
  weight: { min: WEIGHT_MIN, max: WEIGHT_MAX, integer: false, label: 'Weight' },
  age: { min: AGE_MIN, max: AGE_MAX, integer: true, label: 'Age' },
  limit: { min: LIMIT_MIN, max: LIMIT_MAX, integer: false, label: 'Limit' },
  historyMaxDays: {
    min: HISTORY_MAX_DAYS_MIN,
    max: HISTORY_MAX_DAYS_MAX,
    integer: true,
    label: 'Max history days',
  },
  historyMaxLength: {
    min: HISTORY_MAX_LENGTH_MIN,
    max: HISTORY_MAX_LENGTH_MAX,
    integer: true,
    label: 'Max history items',
  },
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Strictly validate a numeric preference field from a form-like value.
 * Empty strings, unsupported types, non-finite numbers, non-integers for
 * integer fields, and out-of-range values are rejected without coercion.
 */
export function validatePrefsField(field: PrefsNumericField, raw: unknown): PrefsFieldValidation {
  const rule = NUMERIC_FIELD_RULES[field]

  let value: number
  if (typeof raw === 'number') {
    value = raw
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    value = Number(raw)
  } else {
    return {
      valid: false,
      issue: { field, code: 'not-a-number', message: `${rule.label} must be a number` },
    }
  }

  if (!Number.isFinite(value)) {
    return {
      valid: false,
      issue: { field, code: 'not-a-number', message: `${rule.label} must be a number` },
    }
  }

  if (rule.integer && !Number.isInteger(value)) {
    return {
      valid: false,
      issue: { field, code: 'invalid', message: `${rule.label} must be a whole number` },
    }
  }

  if (value < rule.min) {
    return {
      valid: false,
      issue: {
        field,
        code: 'below-minimum',
        message: `${rule.label} must be at least ${rule.min}`,
      },
    }
  }

  if (value > rule.max) {
    return {
      valid: false,
      issue: {
        field,
        code: 'above-maximum',
        message: `${rule.label} must be at most ${rule.max}`,
      },
    }
  }

  return { valid: true, value }
}

function convertedOrStored(field: PrefsNumericField, raw: unknown, stored: number): number {
  if (raw === undefined) {
    return stored
  }
  const result = validatePrefsField(field, raw)
  return result.valid ? result.value : stored
}

/**
 * Convert profile height and weight to a target unit system. Valid raw form
 * values are used when available; blank or invalid fields fall back to the
 * stored values so the resulting prefs stay unit-consistent without putting
 * NaN into form state. Converted values are clamped to the profile bounds.
 */
export function convertPrefsUnits(
  prefs: Pick<Prefs, 'units' | 'height' | 'weight'>,
  targetUnits: UnitSystem,
  raw: { height?: unknown; weight?: unknown } = {},
): PrefsUnitConversion {
  const height = convertedOrStored('height', raw.height, prefs.height)
  const weight = convertedOrStored('weight', raw.weight, prefs.weight)

  if (prefs.units === targetUnits) {
    return { units: targetUnits, height, weight }
  }

  if (targetUnits === 'metric') {
    return {
      units: targetUnits,
      height: clamp(inToCm(height), HEIGHT_MIN, HEIGHT_MAX),
      weight: clamp(lbsToKg(weight), WEIGHT_MIN, WEIGHT_MAX),
    }
  }

  return {
    units: targetUnits,
    height: clamp(cmToIn(height), HEIGHT_MIN, HEIGHT_MAX),
    weight: clamp(kgToLbs(weight), WEIGHT_MIN, WEIGHT_MAX),
  }
}

/**
 * Coerce a raw form or persisted value to a number. Unsupported types become
 * NaN so the caller can decide whether the value is invalid.
 */
function toNumber(value: unknown): number {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    return Number(value)
  }
  if (value === null) {
    return 0
  }
  return Number.NaN
}

/** Coerce a form value to a number, default invalid values, and clamp to bounds. */
function normalizeBounded(
  raw: unknown,
  defaultValue: number,
  min: number,
  max: number,
  field: string,
  label: string,
  issues: ValidationIssue[],
): number {
  let value = toNumber(raw)

  if (Number.isNaN(value)) {
    issues.push({ field, code: 'not-a-number', message: `${label} must be a number` })
    value = defaultValue
  }

  if (value < min) {
    issues.push({ field, code: 'below-minimum', message: `${label} must be at least ${min}` })
    value = min
  }
  if (value > max) {
    issues.push({ field, code: 'above-maximum', message: `${label} must be at most ${max}` })
    value = max
  }

  return value
}

/** Normalize an integer profile field and clamp it to its allowed bounds. */
function normalizeIntegerBounded(
  raw: unknown,
  defaultValue: number,
  min: number,
  max: number,
  field: string,
  label: string,
  issues: ValidationIssue[],
): number {
  if (raw === undefined || raw === null || raw === '') {
    return defaultValue
  }

  const numeric = toNumber(raw)
  if (!Number.isFinite(numeric)) {
    issues.push({ field, code: 'not-a-number', message: `${label} must be a number` })
    return defaultValue
  }

  let value = Math.floor(numeric)
  if (value < min) {
    issues.push({ field, code: 'below-minimum', message: `${label} must be at least ${min}` })
    value = min
  }
  if (value > max) {
    issues.push({ field, code: 'above-maximum', message: `${label} must be at most ${max}` })
    value = max
  }

  return value
}

/** Normalize profile values and return structured issues for invalid input. */
export function normalizePrefs(
  raw: RawPrefs,
  defaults: Prefs = createDefaultPrefs(),
): NormalizationResult<Prefs> {
  const issues: ValidationIssue[] = []

  const height = normalizeBounded(
    raw.height,
    defaults.height,
    HEIGHT_MIN,
    HEIGHT_MAX,
    'height',
    'Height',
    issues,
  )
  const weight = normalizeBounded(
    raw.weight,
    defaults.weight,
    WEIGHT_MIN,
    WEIGHT_MAX,
    'weight',
    'Weight',
    issues,
  )

  let age: number
  const rawAge = raw.age
  const ageNumber = toNumber(rawAge)
  if (rawAge === '' || !Number.isFinite(ageNumber)) {
    issues.push({ field: 'age', code: 'not-a-number', message: 'Age must be a number' })
    age = defaults.age
  } else {
    age = Math.floor(ageNumber)
  }
  if (age < AGE_MIN) {
    issues.push({ field: 'age', code: 'below-minimum', message: `Age must be at least ${AGE_MIN}` })
    age = AGE_MIN
  }
  if (age > AGE_MAX) {
    issues.push({ field: 'age', code: 'above-maximum', message: `Age must be at most ${AGE_MAX}` })
    age = AGE_MAX
  }

  const limit = normalizeBounded(
    raw.limit,
    defaults.limit,
    LIMIT_MIN,
    LIMIT_MAX,
    'limit',
    'Limit',
    issues,
  )

  const historyMaxDays = normalizeIntegerBounded(
    raw.historyMaxDays,
    defaults.historyMaxDays,
    HISTORY_MAX_DAYS_MIN,
    HISTORY_MAX_DAYS_MAX,
    'historyMaxDays',
    'Max history days',
    issues,
  )
  const historyMaxLength = normalizeIntegerBounded(
    raw.historyMaxLength,
    defaults.historyMaxLength,
    HISTORY_MAX_LENGTH_MIN,
    HISTORY_MAX_LENGTH_MAX,
    'historyMaxLength',
    'Max history items',
    issues,
  )

  const values: Prefs = {
    gender: raw.gender ?? defaults.gender,
    height,
    weight,
    age,
    limit,
    units: raw.units ?? defaults.units,
    calc: raw.calc ?? defaults.calc,
    theme: raw.theme ?? defaults.theme,
    historyMaxDays,
    historyMaxLength,
    alarms: raw.alarms ?? defaults.alarms,
    customDrinkUrl: raw.customDrinkUrl ?? defaults.customDrinkUrl,
    importNew: raw.importNew ?? defaults.importNew,
    importUpdated: raw.importUpdated ?? defaults.importUpdated,
  }

  return { values, issues }
}

function isValidUnits(units: unknown): units is DrinkUnits {
  return units === 'oz' || units === 'ml'
}

/** Validate a drink and return its normalized values or structured issues. */
export function validateDrink(input: unknown): DrinkValidationResult {
  const issues: ValidationIssue[] = []

  if (input === null || input === undefined || typeof input !== 'object') {
    return {
      valid: false,
      issues: [{ field: 'drink', code: 'required', message: 'Drink is required' }],
    }
  }

  const candidate = input as Record<string, unknown>
  const name = candidate.name
  if (typeof name !== 'string' || name === '') {
    issues.push({ field: 'name', code: 'required', message: 'Drink name was invalid' })
  }

  const vol = toNumber(candidate.vol)
  if (!candidate.vol || !Number.isFinite(vol) || vol <= 0) {
    issues.push({ field: 'vol', code: 'invalid', message: 'Drink volume was invalid' })
  }

  const abv = toNumber(candidate.abv) / 100
  if (!abv || !Number.isFinite(abv) || abv <= 0 || abv >= 1) {
    issues.push({ field: 'abv', code: 'invalid', message: 'Drink abv was invalid' })
  }

  if (!isValidUnits(candidate.units)) {
    issues.push({ field: 'units', code: 'invalid', message: 'Drink units were invalid' })
  }

  const time = candidate.time
  if (time !== undefined && (typeof time !== 'number' || !Number.isFinite(time))) {
    issues.push({ field: 'time', code: 'invalid', message: 'Drink time was invalid' })
  }

  if (issues.length > 0) {
    return { valid: false, issues }
  }

  return {
    valid: true,
    issues,
    drink: {
      name: name as string,
      abv: toNumber(candidate.abv),
      vol,
      units: candidate.units as DrinkUnits,
      ...(typeof time === 'number' && Number.isFinite(time) ? { time } : {}),
    },
  }
}
