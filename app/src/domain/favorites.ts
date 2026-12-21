import type { DrinkDraft, DrinkUnits, FavoriteDrink } from './types'

export const OFFICIAL_DRINKS_URL =
  'https://raw.githubusercontent.com/dave-burke/better-bac/refs/heads/main/data/all-drinks.json'
export const DRINKS_EXPORT_FILENAME = 'better-bac-drinks.json'
export const DRINKS_EXPORT_VERSION = '1.0'
export const MAX_FAVORITE_DRINKS = 1000
export const DEFAULT_IMPORT_UNITS: DrinkUnits = 'oz'

/** A drink as it appears in an import feed, before it becomes a favorite. */
export interface ImportedDrink {
  name: string
  abv: number
  vol: number
  units: DrinkUnits
  updated: number
}

export interface DrinkFeed {
  version: string
  updated: number
  drinks: ImportedDrink[]
}

export interface FavoriteImportAnalysis {
  newDrinks: ImportedDrink[]
  updatedDrinks: ImportedDrink[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Sort by name without regard to case, leaving the input array untouched. */
export function sortFavorites(favorites: readonly FavoriteDrink[]): FavoriteDrink[] {
  return [...favorites].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

/**
 * Cap the list at MAX_FAVORITE_DRINKS, evicting the drinks that were used least
 * recently. The relative order of the surviving drinks is preserved.
 */
export function pruneFavorites(favorites: readonly FavoriteDrink[]): FavoriteDrink[] {
  const result = [...favorites]

  while (result.length > MAX_FAVORITE_DRINKS) {
    let oldestIndex = 0
    for (let index = 1; index < result.length; index += 1) {
      if (result[index]!.lastTime < result[oldestIndex]!.lastTime) {
        oldestIndex = index
      }
    }
    result.splice(oldestIndex, 1)
  }

  return result
}

/** Case-insensitive substring match on the drink name. */
export function filterFavorites(
  favorites: readonly FavoriteDrink[],
  query: string,
): FavoriteDrink[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') {
    return [...favorites]
  }
  return favorites.filter((favorite) => favorite.name.toLowerCase().includes(needle))
}

function parseImportedDrink(raw: unknown): ImportedDrink | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') {
    return null
  }

  const name = raw.name.trim()
  if (name === '') {
    return null
  }
  if (typeof raw.abv !== 'number' || !Number.isFinite(raw.abv) || raw.abv <= 0 || raw.abv > 100) {
    return null
  }
  if (typeof raw.vol !== 'number' || !Number.isFinite(raw.vol) || raw.vol <= 0) {
    return null
  }

  let units: DrinkUnits = DEFAULT_IMPORT_UNITS
  if (raw.units !== undefined) {
    if (raw.units !== 'oz' && raw.units !== 'ml') {
      return null
    }
    units = raw.units
  }

  if (typeof raw.updated !== 'number' || !Number.isFinite(raw.updated) || raw.updated < 0) {
    return null
  }

  return { name, abv: raw.abv, vol: raw.vol, units, updated: raw.updated }
}

/**
 * Parse and validate a drink feed. Accepts either a JSON string or an already
 * parsed value. Invalid drinks are skipped, and duplicate names keep only the
 * first occurrence.
 */
export function parseDrinkFeed(input: unknown): DrinkFeed {
  let raw: unknown = input

  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      throw new Error('No valid JSON found at this location')
    }
  }

  if (!isRecord(raw)) {
    throw new Error('Invalid drink feed: expected a JSON object')
  }
  if (raw.version !== DRINKS_EXPORT_VERSION) {
    throw new Error('Invalid drink feed: missing or unsupported version')
  }
  if (typeof raw.updated !== 'number' || !Number.isFinite(raw.updated)) {
    throw new Error('Invalid drink feed: missing or invalid updated field')
  }
  if (!Array.isArray(raw.data)) {
    throw new Error('Invalid drink feed: data must be an array')
  }

  const drinks: ImportedDrink[] = []
  const seenNames = new Set<string>()

  for (const entry of raw.data) {
    const drink = parseImportedDrink(entry)
    if (!drink || seenNames.has(drink.name)) {
      continue
    }
    seenNames.add(drink.name)
    drinks.push(drink)
  }

  return { version: DRINKS_EXPORT_VERSION, updated: raw.updated, drinks }
}

/**
 * Split imported drinks into ones that are new and ones whose A.B.V. differs
 * from the saved favorite. Existing serving and usage details are not part of
 * the comparison.
 */
export function analyzeFavoriteImport(
  favorites: readonly FavoriteDrink[],
  imported: readonly ImportedDrink[],
): FavoriteImportAnalysis {
  const existingByName = new Map(favorites.map((favorite) => [favorite.name, favorite]))
  const newDrinks: ImportedDrink[] = []
  const updatedDrinks: ImportedDrink[] = []

  for (const drink of imported) {
    const existing = existingByName.get(drink.name)
    if (!existing) {
      newDrinks.push(drink)
    } else if (drink.abv !== existing.abv) {
      updatedDrinks.push(drink)
    }
  }

  return { newDrinks, updatedDrinks }
}

/**
 * Merge selected imports into a favorite list. New drinks start with no usage
 * history. Updated drinks keep the user's volume, units, count, and last-used
 * time; only A.B.V. and the feed timestamp change.
 */
export function mergeFavoriteImport(
  favorites: readonly FavoriteDrink[],
  newDrinks: readonly ImportedDrink[],
  updatedDrinks: readonly ImportedDrink[],
): FavoriteDrink[] {
  const merged = new Map<string, FavoriteDrink>()

  for (const favorite of favorites) {
    merged.set(favorite.name, { ...favorite })
  }

  for (const drink of updatedDrinks) {
    const existing = merged.get(drink.name)
    if (!existing) {
      continue
    }
    merged.set(drink.name, {
      ...existing,
      abv: drink.abv,
      updated: drink.updated,
    })
  }

  for (const drink of newDrinks) {
    if (merged.has(drink.name)) {
      continue
    }
    merged.set(drink.name, {
      name: drink.name,
      abv: drink.abv,
      vol: drink.vol,
      units: drink.units,
      count: 0,
      lastTime: 0,
      updated: drink.updated,
    })
  }

  return [...merged.values()]
}

/** Serialize favorites in the versioned feed format accepted by the importer. */
export function serializeFavoritesExport(
  favorites: readonly FavoriteDrink[],
  updated: number,
): string {
  return JSON.stringify({
    version: DRINKS_EXPORT_VERSION,
    updated,
    data: favorites.map((favorite) => ({
      name: favorite.name,
      abv: favorite.abv,
      vol: favorite.vol,
      units: favorite.units,
      updated: favorite.updated ?? 0,
    })),
  })
}

/** Accept only absolute HTTP(S) URLs for custom feed imports. */
export function validateImportUrl(raw: string): boolean {
  const value = raw.trim()
  if (value === '') {
    return false
  }

  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Insert or update a favorite from a logged drink. Matching is by name; an
 * existing favorite keeps its `updated` timestamp unless its serving details
 * changed. The result is sorted by name and capped at MAX_FAVORITE_DRINKS.
 * Returns a new list and leaves the input untouched.
 */
export function upsertFavorite(
  favorites: readonly FavoriteDrink[],
  draft: DrinkDraft,
  now: number,
): FavoriteDrink[] {
  const index = favorites.findIndex((favorite) => favorite.name === draft.name)

  if (index === -1) {
    return pruneFavorites(
      sortFavorites([
        ...favorites,
        {
          name: draft.name,
          abv: draft.abv,
          vol: draft.vol,
          units: draft.units,
          count: 1,
          lastTime: now,
          updated: now,
        },
      ]),
    )
  }

  const updated = favorites.map((favorite, favoriteIndex) => {
    if (favoriteIndex !== index) {
      return favorite
    }

    const servingChanged =
      favorite.abv !== draft.abv || favorite.vol !== draft.vol || favorite.units !== draft.units

    return {
      ...favorite,
      abv: draft.abv,
      vol: draft.vol,
      units: draft.units,
      count: favorite.count + 1,
      lastTime: now,
      ...(servingChanged ? { updated: now } : {}),
    }
  })

  return pruneFavorites(sortFavorites(updated))
}
