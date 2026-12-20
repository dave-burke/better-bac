import { clockMillis, type Clock } from './clock'
import type { BacState, DomainDefaults, FavoriteDrink, Prefs } from './types'

export function createDefaultState(clock: Clock): BacState {
  return {
    bac: 0.0,
    lastUpdate: clockMillis(clock),
    drinks: [],
  }
}

export function createDefaultPrefs(): Prefs {
  return {
    gender: 'm',
    height: 68,
    weight: 180,
    age: 25,
    limit: 0.08,
    units: 'imperial',
    calc: 'widmark',
    theme: 'system',
    historyMaxDays: 7,
    historyMaxLength: 30,
    alarms: false,
    customDrinkUrl: '',
    importNew: true,
    importUpdated: true,
  }
}

export function createDefaultFavorites(): FavoriteDrink[] {
  const beer: FavoriteDrink = {
    name: 'Beer (generic)',
    abv: 5,
    vol: 16,
    units: 'oz',
    count: 0,
    lastTime: 0,
  }
  const wine: FavoriteDrink = {
    name: 'Wine (generic)',
    abv: 12,
    vol: 4,
    units: 'oz',
    count: 0,
    updated: 0,
    lastTime: 0,
  }
  const shot: FavoriteDrink = {
    name: 'Shot (generic)',
    abv: 40,
    vol: 1.5,
    units: 'oz',
    count: 0,
    updated: 0,
    lastTime: 0,
  }
  const rumAndCola: FavoriteDrink = {
    name: 'Rum & Cola',
    abv: 16,
    vol: 5,
    units: 'oz',
    count: 0,
    updated: 0,
    lastTime: 0,
  }
  const cocktail: FavoriteDrink = {
    name: 'Cocktail (generic)',
    abv: 28,
    vol: 3,
    units: 'oz',
    count: 0,
    updated: 0,
    lastTime: 0,
  }
  return [beer, wine, shot, rumAndCola, cocktail]
}

export function createDefaults(clock: Clock): DomainDefaults {
  return {
    state: createDefaultState(clock),
    prefs: createDefaultPrefs(),
    favDrinks: createDefaultFavorites(),
  }
}
