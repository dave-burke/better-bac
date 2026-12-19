import { createDefaultPrefs } from './defaults'
import type { DrinkDraft, DrinkUnits, Prefs, RawPrefs } from './types'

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

const HEIGHT_MIN = 1.0
const HEIGHT_MAX = 300.0
const WEIGHT_MIN = 1.0
const WEIGHT_MAX = 1000.0
const AGE_MIN = 1
const AGE_MAX = 120
const LIMIT_MIN = 0.0
const LIMIT_MAX = 1.0

/**
 * Reproduce the coercion of legacy form-like values (including empty strings
 * and null) closely enough to preserve their numeric meaning.
 */
function legacyNumber(value: unknown): number {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    return Number(value)
  }
  if (value === null) {
    return 0
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0
  }
  return Number.NaN
}

function normalizeBounded(
  raw: unknown,
  defaultValue: number,
  min: number,
  max: number,
  field: string,
  label: string,
  issues: ValidationIssue[],
): number {
  let value = legacyNumber(raw)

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

/**
 * Port of Validator.validatePrefs. Returns normalized numeric values plus
 * structured issues instead of showing Mojo dialogs.
 */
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
  const ageNumber = legacyNumber(rawAge)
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

  const values: Prefs = {
    gender: raw.gender ?? defaults.gender,
    height,
    weight,
    age,
    limit,
    units: raw.units ?? defaults.units,
    calc: raw.calc ?? defaults.calc,
    theme: raw.theme ?? defaults.theme,
    historyMaxDays: raw.historyMaxDays ?? defaults.historyMaxDays,
    historyMaxLength: raw.historyMaxLength ?? defaults.historyMaxLength,
    alarms: raw.alarms ?? defaults.alarms,
    customDrinkUrl: raw.customDrinkUrl ?? defaults.customDrinkUrl,
    importNew: raw.importNew ?? defaults.importNew,
    importUpdated: raw.importUpdated ?? defaults.importUpdated,
  }

  return { values, issues }
}

/**
 * Drink validation accepts numbers and numeric form strings, but not booleans
 * or other coercible values.
 */
function drinkNumber(value: unknown): number {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    return Number(value)
  }
  return Number.NaN
}

function isValidUnits(units: unknown): units is DrinkUnits {
  return units === 'oz' || units === 'ml'
}

/**
 * Port of MainAssistant.isValid with the owner-approved fix for null,
 * undefined, and malformed drinks (legacy accidentally accepted them).
 */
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

  const vol = drinkNumber(candidate.vol)
  if (!candidate.vol || !Number.isFinite(vol) || vol <= 0) {
    issues.push({ field: 'vol', code: 'invalid', message: 'Drink volume was invalid' })
  }

  const abv = drinkNumber(candidate.abv) / 100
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
      abv: drinkNumber(candidate.abv),
      vol,
      units: candidate.units as DrinkUnits,
      ...(typeof time === 'number' && Number.isFinite(time) ? { time } : {}),
    },
  }
}
