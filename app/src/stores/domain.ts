import { defineStore } from 'pinia'

import { clockMillis, systemClock, type Clock } from '../domain/clock'
import { createDefaults } from '../domain/defaults'
import {
  addDrink as addDrinkToState,
  cleanHistory,
  createDrink,
  findHistoryCleanPoint,
  insertDrink,
  recalculate,
  refresh,
  removeDrink,
  updateStatus,
} from '../domain/engine'
import { upsertFavorite } from '../domain/favorites'
import type { Drink, DrinkDraft, FavoriteDrink, Prefs, RawPrefs } from '../domain/types'
import { normalizePrefs } from '../domain/validation'
import { copyDomainData } from '../persistence/snapshot'
import type { DomainData } from '../persistence/types'

/**
 * Authoritative in-memory domain state. It contains only data that belongs in
 * the persisted envelope; UI and transient state live in separate stores.
 */
export const useDomainStore = defineStore('domain', {
  state: (): DomainData => ({
    ...createDefaults(systemClock),
    flags: {},
  }),

  getters: {
    hasFlag:
      (state) =>
      (key: string): boolean =>
        state.flags[key] === true,
  },

  actions: {
    /** Replace all domain data during startup hydration or a confirmed reset. */
    hydrate(data: DomainData) {
      const copy = copyDomainData(data)
      this.$patch((state) => {
        state.state = copy.state
        state.prefs = copy.prefs
        state.favDrinks = copy.favDrinks
        state.flags = copy.flags
      })
    },

    /** Return a plain snapshot suitable for persistence. */
    snapshot(): DomainData {
      return copyDomainData(this.$state)
    },

    addDrink(draft: DrinkDraft, clock: Clock = systemClock) {
      this.$patch((state) => {
        const drink = createDrink(state.prefs, draft, clock)
        addDrinkToState(state.state, drink, clock)
      })
    },

    /** Log a drink and upsert its favorite in one patch so persistence writes once. */
    logDrink(draft: DrinkDraft, clock: Clock = systemClock) {
      const now = clockMillis(clock)
      this.$patch((state) => {
        const drink = createDrink(state.prefs, { ...draft, time: draft.time ?? now }, clock)
        addDrinkToState(state.state, drink, clock)
        state.favDrinks = upsertFavorite(state.favDrinks, draft, now)
      })
    },

    removeDrinkAt(index: number, clock: Clock = systemClock) {
      this.$patch((state) => {
        removeDrink(state.state, index, clock)
      })
    },

    /** Re-insert a removed drink and rebuild all derived BAC values. */
    restoreDrink(drink: Drink, clock: Clock = systemClock) {
      this.$patch((state) => {
        insertDrink(state.state.drinks, { ...drink })
        recalculate(state.state, clock)
        updateStatus(state.state)
      })
    },

    clearDrinks(clock: Clock = systemClock) {
      this.$patch((state) => {
        state.state.drinks.splice(0)
        recalculate(state.state, clock)
        updateStatus(state.state)
      })
    },

    refreshBac(clock: Clock = systemClock) {
      this.$patch((state) => {
        refresh(state.state, clock)
      })
    },

    recalculateBac(clock: Clock = systemClock) {
      this.$patch((state) => {
        recalculate(state.state, clock)
      })
    },

    cleanDrinkHistory(clock: Clock = systemClock) {
      if (findHistoryCleanPoint(this.state, this.prefs, clock) === -1) {
        return
      }
      this.$patch((state) => {
        cleanHistory(state.state, state.prefs, clock)
      })
    },

    updatePrefs(raw: RawPrefs) {
      this.$patch((state) => {
        state.prefs = normalizePrefs(raw, state.prefs).values
      })
    },

    replacePrefs(prefs: Prefs) {
      this.$patch((state) => {
        state.prefs = { ...prefs }
      })
    },

    setFavorites(favorites: FavoriteDrink[]) {
      this.$patch((state) => {
        state.favDrinks = favorites.map((favorite) => ({ ...favorite }))
      })
    },

    addFavorite(favorite: FavoriteDrink) {
      this.$patch((state) => {
        state.favDrinks.push({ ...favorite })
      })
    },

    removeFavoriteAt(index: number) {
      this.$patch((state) => {
        if (Number.isInteger(index) && index >= 0 && index < state.favDrinks.length) {
          state.favDrinks.splice(index, 1)
        }
      })
    },

    setFlag(key: string, value = true) {
      this.$patch((state) => {
        state.flags[key] = value
      })
    },

    /** Return true once for a key, then persist that it has been seen. */
    consumeFirstLaunchFlag(key: string): boolean {
      if (this.flags[key]) {
        return false
      }
      this.$patch((state) => {
        state.flags[key] = true
      })
      return true
    },
  },
})
