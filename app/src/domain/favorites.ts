import type { DrinkDraft, FavoriteDrink } from './types'

/**
 * Insert or update a favorite from a logged drink. Matching is by name; an
 * existing favorite keeps its `updated` timestamp unless its serving details
 * changed. Returns a new list and leaves the input untouched.
 */
export function upsertFavorite(
  favorites: readonly FavoriteDrink[],
  draft: DrinkDraft,
  now: number,
): FavoriteDrink[] {
  const index = favorites.findIndex((favorite) => favorite.name === draft.name)

  if (index === -1) {
    return [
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
    ]
  }

  return favorites.map((favorite, favoriteIndex) => {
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
}
