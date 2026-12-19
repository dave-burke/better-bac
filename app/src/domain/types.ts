export type Gender = 'm' | 'f'
export type UnitSystem = 'imperial' | 'metric'
export type CalcMethod = 'widmark' | 'watson'
export type Theme = 'system' | 'light' | 'dark' | 'mojo'
export type DrinkUnits = 'oz' | 'ml'

/** Persisted drink shape. Times are epoch milliseconds. */
export interface Drink {
  name: string
  abv: number
  vol: number
  units: DrinkUnits
  bac: number // remaining BAC contribution after decay
  origBac: number // original calculated BAC contribution
  bacWhenAdded: number // total BAC already in the system when this drink was added
  time: number
}

export interface Prefs {
  gender: Gender
  height: number
  weight: number
  age: number
  limit: number
  units: UnitSystem
  calc: CalcMethod
  theme: Theme
  historyMaxDays: number
  historyMaxLength: number
  alarms: boolean
  customDrinkUrl: string
  importNew: boolean
  importUpdated: boolean
}

export interface FavoriteDrink {
  name: string
  abv: number
  vol: number
  units: DrinkUnits
  count: number
  lastTime: number
  updated?: number
}

/** Runtime drink state. Drinks are newest-first. */
export interface BacState {
  bac: number
  lastUpdate: number
  drinks: Drink[]
}

export interface DomainDefaults {
  state: BacState
  prefs: Prefs
  favDrinks: FavoriteDrink[]
}

/** Values accepted from form-like inputs before normalization. */
export type RawPrefs = Omit<Partial<Prefs>, 'height' | 'weight' | 'age' | 'limit'> & {
  height?: number | string | null
  weight?: number | string | null
  age?: number | string | null
  limit?: number | string | null
}

export interface DrinkDraft {
  name: string
  abv: number
  vol: number
  units: DrinkUnits
  time?: number
}

export type HistoryStatus = 'Out of your system' | 'Being processed' | 'In your system'
