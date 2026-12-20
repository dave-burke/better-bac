import { describe, expect, test } from 'vitest'

import {
  DRINKS_EXPORT_FILENAME,
  DRINKS_EXPORT_VERSION,
  MAX_FAVORITE_DRINKS,
  analyzeFavoriteImport,
  filterFavorites,
  mergeFavoriteImport,
  parseDrinkFeed,
  pruneFavorites,
  serializeFavoritesExport,
  sortFavorites,
  upsertFavorite,
  validateImportUrl,
} from './favorites'
import type { DrinkDraft, FavoriteDrink } from './types'

const NOW = 1_700_000_000_000

function makeFavorite(overrides: Partial<FavoriteDrink> = {}): FavoriteDrink {
  return {
    name: 'House Lager',
    abv: 5,
    vol: 16,
    units: 'oz',
    count: 3,
    lastTime: NOW - 1_000,
    updated: NOW - 2_000,
    ...overrides,
  }
}

function makeDraft(overrides: Partial<DrinkDraft> = {}): DrinkDraft {
  return {
    name: 'House Lager',
    abv: 5,
    vol: 16,
    units: 'oz',
    ...overrides,
  }
}

function makeFeed(data: unknown[], overrides: Record<string, unknown> = {}) {
  return {
    version: DRINKS_EXPORT_VERSION,
    updated: NOW,
    data,
    ...overrides,
  }
}

function makeImported(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Imported Pale Ale',
    abv: 5.5,
    vol: 12,
    units: 'oz',
    updated: NOW - 500,
    ...overrides,
  }
}

describe('upsertFavorite', () => {
  test('adds a new favorite with count 1 and current timestamps in sorted order', () => {
    // given
    const favorites = [makeFavorite({ name: 'Other' })]

    // when
    const result = upsertFavorite(favorites, makeDraft(), NOW)

    // then
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({
      name: 'House Lager',
      abv: 5,
      vol: 16,
      units: 'oz',
      count: 1,
      lastTime: NOW,
      updated: NOW,
    })
  })

  test('increments an unchanged favorite without bumping updated', () => {
    // given
    const favorite = makeFavorite()
    const favorites = [favorite]

    // when
    const result = upsertFavorite(favorites, makeDraft(), NOW)

    // then
    expect(result[0]).toEqual({
      ...favorite,
      count: favorite.count + 1,
      lastTime: NOW,
      updated: favorite.updated,
    })
  })

  test('bumps updated when abv changes', () => {
    // given
    const favorite = makeFavorite()

    // when
    const result = upsertFavorite([favorite], makeDraft({ abv: 6 }), NOW)

    // then
    expect(result[0]).toMatchObject({ abv: 6, count: favorite.count + 1, updated: NOW })
  })

  test('bumps updated when volume changes', () => {
    // given
    const favorite = makeFavorite()

    // when
    const result = upsertFavorite([favorite], makeDraft({ vol: 12 }), NOW)

    // then
    expect(result[0]).toMatchObject({ vol: 12, count: favorite.count + 1, updated: NOW })
  })

  test('bumps updated when units change', () => {
    // given
    const favorite = makeFavorite()

    // when
    const result = upsertFavorite([favorite], makeDraft({ units: 'ml', vol: 473 }), NOW)

    // then
    expect(result[0]).toMatchObject({ units: 'ml', vol: 473, updated: NOW })
  })

  test('caps the list at the maximum by evicting the oldest lastTime', () => {
    // given
    const favorites = Array.from({ length: MAX_FAVORITE_DRINKS }, (_, index) =>
      makeFavorite({ name: `Drink ${index}`, lastTime: 0 }),
    )

    // when
    const result = upsertFavorite(favorites, makeDraft({ name: 'Brand New' }), NOW)

    // then
    expect(result).toHaveLength(MAX_FAVORITE_DRINKS)
    expect(result.some((favorite) => favorite.name === 'Brand New')).toBe(true)
    expect(result.some((favorite) => favorite.name === 'Drink 0')).toBe(false)
  })

  test('does not mutate the input list or favorite', () => {
    // given
    const favorite = makeFavorite()
    const favorites = [favorite]
    const snapshot = JSON.parse(JSON.stringify(favorites))

    // when
    upsertFavorite(favorites, makeDraft({ abv: 7 }), NOW)

    // then
    expect(favorites).toEqual(snapshot)
    expect(favorites[0]).toBe(favorite)
  })
})

describe('sortFavorites', () => {
  test('sorts case-insensitively by name without mutating the input', () => {
    // given
    const favorites = [
      makeFavorite({ name: 'beta' }),
      makeFavorite({ name: 'Alpha' }),
      makeFavorite({ name: 'cherry' }),
      makeFavorite({ name: 'Bravo' }),
    ]
    const snapshot = [...favorites]

    // when
    const result = sortFavorites(favorites)

    // then
    expect(result.map((favorite) => favorite.name)).toEqual(['Alpha', 'beta', 'Bravo', 'cherry'])
    expect(favorites).toEqual(snapshot)
  })
})

describe('filterFavorites', () => {
  const favorites = [
    makeFavorite({ name: 'Alpha Ale' }),
    makeFavorite({ name: 'beta Lager' }),
    makeFavorite({ name: 'Cherry Stout' }),
  ]

  test('matches a case-insensitive substring of the name', () => {
    // when
    const result = filterFavorites(favorites, 'ALE')

    // then
    expect(result.map((favorite) => favorite.name)).toEqual(['Alpha Ale'])
  })

  test('returns every favorite for an empty or whitespace query', () => {
    // when
    const empty = filterFavorites(favorites, '')
    const whitespace = filterFavorites(favorites, '   ')

    // then
    expect(empty).toHaveLength(3)
    expect(whitespace).toHaveLength(3)
  })

  test('returns an empty list when nothing matches', () => {
    // when
    const result = filterFavorites(favorites, 'wine')

    // then
    expect(result).toEqual([])
  })
})

describe('pruneFavorites', () => {
  test('keeps the list at the maximum by evicting the oldest lastTime first', () => {
    // given
    const favorites = Array.from({ length: MAX_FAVORITE_DRINKS + 5 }, (_, index) =>
      makeFavorite({ name: `Drink ${index}`, lastTime: 0 }),
    )
    const recent = Array.from({ length: 5 }, (_, index) =>
      makeFavorite({ name: `Recent ${index}`, lastTime: NOW + index }),
    )
    const input = [...favorites, ...recent]

    // when
    const result = pruneFavorites(input)

    // then
    expect(result).toHaveLength(MAX_FAVORITE_DRINKS)
    expect(result.filter((favorite) => favorite.lastTime === 0)).toHaveLength(
      MAX_FAVORITE_DRINKS - recent.length,
    )
    for (const favorite of recent) {
      expect(result).toContainEqual(favorite)
    }
  })

  test('returns a copy when the list is already within the cap', () => {
    // given
    const favorites = [makeFavorite()]

    // when
    const result = pruneFavorites(favorites)

    // then
    expect(result).toEqual(favorites)
    expect(result).not.toBe(favorites)
  })
})

describe('parseDrinkFeed', () => {
  test('parses a valid v1.0 feed with explicit units', () => {
    // given
    const feed = makeFeed([
      makeImported({ name: 'Pale Ale', abv: 5.2, vol: 12, units: 'oz', updated: 123 }),
      makeImported({ name: 'Lager', abv: 4.8, vol: 330, units: 'ml', updated: 456 }),
    ])

    // when
    const result = parseDrinkFeed(JSON.stringify(feed))

    // then
    expect(result).toEqual({
      version: DRINKS_EXPORT_VERSION,
      updated: NOW,
      drinks: [
        { name: 'Pale Ale', abv: 5.2, vol: 12, units: 'oz', updated: 123 },
        { name: 'Lager', abv: 4.8, vol: 330, units: 'ml', updated: 456 },
      ],
    })
  })

  test('defaults missing units to oz and trims names', () => {
    // given
    const feed = makeFeed([{ name: '  No Units Ale  ', abv: 5, vol: 12, updated: 1 }])

    // when
    const result = parseDrinkFeed(feed)

    // then
    expect(result.drinks).toEqual([
      { name: 'No Units Ale', abv: 5, vol: 12, units: 'oz', updated: 1 },
    ])
  })

  test('keeps only the first drink when names are duplicated', () => {
    // given
    const feed = makeFeed([
      makeImported({ name: 'Duplicate', abv: 5 }),
      makeImported({ name: 'Duplicate', abv: 9 }),
    ])

    // when
    const result = parseDrinkFeed(feed)

    // then
    expect(result.drinks).toHaveLength(1)
    expect(result.drinks[0]!.abv).toBe(5)
  })

  test('skips invalid drinks', () => {
    // given
    const feed = makeFeed([
      makeImported({ name: 'Valid' }),
      makeImported({ name: '   ' }),
      makeImported({ name: 'Zero ABV', abv: 0 }),
      makeImported({ name: 'Too Strong', abv: 101 }),
      makeImported({ name: 'No Volume', vol: 0 }),
      makeImported({ name: 'Bad Units', units: 'pints' }),
      makeImported({ name: 'No Updated', updated: undefined }),
      makeImported({ name: 'Negative Updated', updated: -1 }),
      null,
      'not an object',
    ])

    // when
    const result = parseDrinkFeed(feed)

    // then
    expect(result.drinks.map((drink) => drink.name)).toEqual(['Valid'])
  })

  test('rejects malformed JSON', () => {
    // when / then
    expect(() => parseDrinkFeed('{not json')).toThrow(/No valid JSON/)
  })

  test('rejects missing or invalid feed-level fields', () => {
    // when / then
    expect(() => parseDrinkFeed(null)).toThrow(/expected a JSON object/)
    expect(() => parseDrinkFeed({})).toThrow(/version/)
    expect(() => parseDrinkFeed(makeFeed([], { version: '2.0' }))).toThrow(/version/)
    expect(() => parseDrinkFeed(makeFeed([], { updated: undefined }))).toThrow(/updated/)
    expect(() => parseDrinkFeed(makeFeed([], { updated: Number.NaN }))).toThrow(/updated/)
    expect(() => parseDrinkFeed(makeFeed([], { data: undefined }))).toThrow(/data/)
  })

  test('accepts an empty data array', () => {
    // when
    const result = parseDrinkFeed(makeFeed([]))

    // then
    expect(result.drinks).toEqual([])
  })
})

describe('analyzeFavoriteImport', () => {
  test('separates new drinks from drinks with a changed abv', () => {
    // given
    const favorites = [
      makeFavorite({ name: 'Same', abv: 5 }),
      makeFavorite({ name: 'Changed', abv: 5 }),
    ]
    const imported = [
      { name: 'Same', abv: 5, vol: 12, units: 'oz' as const, updated: 1 },
      { name: 'Changed', abv: 6, vol: 12, units: 'oz' as const, updated: 2 },
      { name: 'Brand New', abv: 7, vol: 12, units: 'oz' as const, updated: 3 },
    ]

    // when
    const result = analyzeFavoriteImport(favorites, imported)

    // then
    expect(result.newDrinks.map((drink) => drink.name)).toEqual(['Brand New'])
    expect(result.updatedDrinks.map((drink) => drink.name)).toEqual(['Changed'])
  })

  test('handles names that collide with object prototype properties', () => {
    // given
    const favorites = [makeFavorite({ name: '__proto__', abv: 5 })]
    const imported = [
      { name: '__proto__', abv: 6, vol: 12, units: 'oz' as const, updated: 1 },
      { name: 'constructor', abv: 4, vol: 12, units: 'oz' as const, updated: 2 },
    ]

    // when
    const result = analyzeFavoriteImport(favorites, imported)

    // then
    expect(result.updatedDrinks.map((drink) => drink.name)).toEqual(['__proto__'])
    expect(result.newDrinks.map((drink) => drink.name)).toEqual(['constructor'])
  })
})

describe('mergeFavoriteImport', () => {
  test('adds new drinks with no usage history', () => {
    // given
    const imported = {
      name: 'New Ale',
      abv: 6,
      vol: 12,
      units: 'ml' as const,
      updated: 123,
    }

    // when
    const result = mergeFavoriteImport([], [imported], [])

    // then
    expect(result).toEqual([
      {
        name: 'New Ale',
        abv: 6,
        vol: 12,
        units: 'ml',
        count: 0,
        lastTime: 0,
        updated: 123,
      },
    ])
  })

  test('updates only abv and updated, preserving serving and usage details', () => {
    // given
    const existing = makeFavorite({
      name: 'My Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
      count: 7,
      lastTime: NOW - 100,
      updated: 10,
    })
    const imported = {
      name: 'My Beer',
      abv: 5.5,
      vol: 12,
      units: 'ml' as const,
      updated: 20,
    }

    // when
    const result = mergeFavoriteImport([existing], [], [imported])

    // then
    expect(result).toEqual([
      {
        name: 'My Beer',
        abv: 5.5,
        vol: 16,
        units: 'oz',
        count: 7,
        lastTime: NOW - 100,
        updated: 20,
      },
    ])
  })

  test('does not mutate the input favorites', () => {
    // given
    const existing = makeFavorite({ name: 'My Beer', abv: 5 })
    const snapshot = JSON.parse(JSON.stringify([existing]))

    // when
    mergeFavoriteImport(
      [existing],
      [{ name: 'New', abv: 4, vol: 12, units: 'oz', updated: 1 }],
      [{ name: 'My Beer', abv: 6, vol: 12, units: 'oz', updated: 2 }],
    )

    // then
    expect([existing]).toEqual(snapshot)
  })
})

describe('serializeFavoritesExport', () => {
  test('round-trips through the feed parser with units and escaped names', () => {
    // given
    const favorites = [
      makeFavorite({ name: 'He said "hello"', abv: 5, vol: 12, units: 'oz', updated: 10 }),
      makeFavorite({ name: 'No Timestamp', abv: 6, vol: 330, units: 'ml', updated: undefined }),
    ]

    // when
    const json = serializeFavoritesExport(favorites, NOW)
    const parsed = JSON.parse(json)
    const feed = parseDrinkFeed(json)

    // then
    expect(parsed.version).toBe(DRINKS_EXPORT_VERSION)
    expect(parsed.updated).toBe(NOW)
    expect(parsed.data[0]).toEqual({
      name: 'He said "hello"',
      abv: 5,
      vol: 12,
      units: 'oz',
      updated: 10,
    })
    expect(parsed.data[1].updated).toBe(0)
    expect(feed.drinks).toEqual([
      { name: 'He said "hello"', abv: 5, vol: 12, units: 'oz', updated: 10 },
      { name: 'No Timestamp', abv: 6, vol: 330, units: 'ml', updated: 0 },
    ])
  })

  test('uses the export filename constant expected by the download flow', () => {
    // then
    expect(DRINKS_EXPORT_FILENAME).toBe('better-bac-drinks.json')
  })
})

describe('validateImportUrl', () => {
  test('accepts absolute http and https URLs', () => {
    // when / then
    expect(validateImportUrl('http://example.com/drinks.json')).toBe(true)
    expect(validateImportUrl('https://example.com/drinks.json')).toBe(true)
    expect(validateImportUrl('  https://example.com/drinks.json  ')).toBe(true)
  })

  test('rejects other protocols, relative URLs, and empty values', () => {
    // when / then
    expect(validateImportUrl('')).toBe(false)
    expect(validateImportUrl('ftp://example.com/drinks.json')).toBe(false)
    expect(validateImportUrl('/drinks.json')).toBe(false)
    expect(validateImportUrl('not a url')).toBe(false)
  })
})
