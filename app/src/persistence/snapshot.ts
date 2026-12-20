import type { Drink, FavoriteDrink, Prefs } from '../domain/types'
import { CURRENT_SCHEMA_VERSION, type DomainData, type Envelope, type Flags } from './types'

const UNSAFE_FLAG_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function copyFlags(flags: Flags): Flags {
  const copy: Flags = {}
  for (const [key, value] of Object.entries(flags)) {
    if (!UNSAFE_FLAG_KEYS.has(key)) {
      copy[key] = value
    }
  }
  return copy
}

function copyDrink(drink: Drink): Drink {
  return {
    name: drink.name,
    abv: drink.abv,
    vol: drink.vol,
    units: drink.units,
    bac: drink.bac,
    origBac: drink.origBac,
    bacWhenAdded: drink.bacWhenAdded,
    time: drink.time,
  }
}

function copyFavorite(favorite: FavoriteDrink): FavoriteDrink {
  const copy: FavoriteDrink = {
    name: favorite.name,
    abv: favorite.abv,
    vol: favorite.vol,
    units: favorite.units,
    count: favorite.count,
    lastTime: favorite.lastTime,
  }
  if (favorite.updated !== undefined) {
    copy.updated = favorite.updated
  }
  return copy
}

function copyPrefs(prefs: Prefs): Prefs {
  return {
    gender: prefs.gender,
    height: prefs.height,
    weight: prefs.weight,
    age: prefs.age,
    limit: prefs.limit,
    units: prefs.units,
    calc: prefs.calc,
    theme: prefs.theme,
    historyMaxDays: prefs.historyMaxDays,
    historyMaxLength: prefs.historyMaxLength,
    alarms: prefs.alarms,
    customDrinkUrl: prefs.customDrinkUrl,
    importNew: prefs.importNew,
    importUpdated: prefs.importUpdated,
  }
}

/** Copy only persisted domain fields, dropping UI/transient state and proxies. */
export function copyDomainData(data: DomainData): DomainData {
  return {
    state: {
      bac: data.state.bac,
      lastUpdate: data.state.lastUpdate,
      drinks: data.state.drinks.map(copyDrink),
    },
    prefs: copyPrefs(data.prefs),
    favDrinks: data.favDrinks.map(copyFavorite),
    flags: copyFlags(data.flags),
  }
}

/** Build the plain-JSON envelope written to storage. */
export function createEnvelope(
  data: DomainData,
  schemaVersion: number = CURRENT_SCHEMA_VERSION,
): Envelope {
  return {
    schemaVersion,
    ...copyDomainData(data),
  }
}
