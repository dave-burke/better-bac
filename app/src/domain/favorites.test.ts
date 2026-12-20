import { describe, expect, test } from 'vitest'

import { upsertFavorite } from './favorites'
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

describe('upsertFavorite', () => {
  test('appends a new favorite with count 1 and current timestamps', () => {
    // given
    const favorites = [makeFavorite({ name: 'Other' })]

    // when
    const result = upsertFavorite(favorites, makeDraft(), NOW)

    // then
    expect(result).toHaveLength(2)
    expect(result[1]).toEqual({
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
