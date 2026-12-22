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
  recalculateForPrefs,
  refresh,
  removeDrink,
  updateDrink,
  updateStatus,
} from '../domain/engine'
import { pruneFavorites, sortFavorites, upsertFavorite } from '../domain/favorites'
import type { Drink, DrinkDraft, FavoriteDrink, Prefs, RawPrefs } from '../domain/types'
import { normalizePrefs, validatePrefsField, type ValidationIssue } from '../domain/validation'
import { copyDomainData } from '../persistence/snapshot'
import type { DomainData } from '../persistence/types'

const NUMERIC_PREF_FIELDS = [
  'height',
  'weight',
  'age',
  'limit',
  'historyMaxDays',
  'historyMaxLength',
] as const

const CALCULATION_PREF_FIELDS = ['gender', 'height', 'weight', 'age', 'units', 'calc'] as const

type ValidatedPrefsUpdate = Partial<
  Pick<
    Prefs,
    | 'gender'
    | 'height'
    | 'weight'
    | 'age'
    | 'limit'
    | 'units'
    | 'calc'
    | 'theme'
    | 'historyMaxDays'
    | 'historyMaxLength'
    | 'alarms'
    | 'customDrinkUrl'
    | 'importNew'
    | 'importUpdated'
  >
>

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && allowed.includes(value as T)
}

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

    /** Correct a logged drink without touching favorites. */
    updateDrinkAt(index: number, draft: DrinkDraft, clock: Clock = systemClock) {
      this.$patch((state) => {
        updateDrink(state.state, state.prefs, index, draft, clock)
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

    /**
     * Merge valid preference updates and, when calculation inputs changed,
     * recompute existing drinks in the same patch so persistence writes once.
     * Invalid numeric fields are reported and left at their last valid value.
     */
    setPrefs(partial: RawPrefs, clock: Clock = systemClock): ValidationIssue[] {
      const candidate = partial as Record<string, unknown>
      const updates: ValidatedPrefsUpdate = {}
      const issues: ValidationIssue[] = []

      for (const field of NUMERIC_PREF_FIELDS) {
        if (!(field in candidate) || candidate[field] === undefined) {
          continue
        }
        const result = validatePrefsField(field, candidate[field])
        if (result.valid) {
          updates[field] = result.value
        } else {
          issues.push(result.issue)
        }
      }

      if (isOneOf(candidate.gender, ['m', 'f'] as const)) {
        updates.gender = candidate.gender
      }
      if (isOneOf(candidate.units, ['imperial', 'metric'] as const)) {
        updates.units = candidate.units
      }
      if (isOneOf(candidate.calc, ['widmark', 'watson'] as const)) {
        updates.calc = candidate.calc
      }
      if (isOneOf(candidate.theme, ['system', 'light', 'dark', 'mojo'] as const)) {
        updates.theme = candidate.theme
      }
      if (typeof candidate.alarms === 'boolean') {
        updates.alarms = candidate.alarms
      }
      if (typeof candidate.customDrinkUrl === 'string') {
        updates.customDrinkUrl = candidate.customDrinkUrl
      }
      if (typeof candidate.importNew === 'boolean') {
        updates.importNew = candidate.importNew
      }
      if (typeof candidate.importUpdated === 'boolean') {
        updates.importUpdated = candidate.importUpdated
      }

      const calculationChanged = CALCULATION_PREF_FIELDS.some(
        (field) => field in updates && updates[field] !== this.prefs[field],
      )

      if (Object.keys(updates).length === 0) {
        return issues
      }

      this.$patch((state) => {
        Object.assign(state.prefs, updates)
        if (calculationChanged && state.state.drinks.length > 0) {
          recalculateForPrefs(state.state, state.prefs, clock)
        }
      })

      return issues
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

    removeFavoriteByName(name: string) {
      this.$patch((state) => {
        state.favDrinks = state.favDrinks.filter((favorite) => favorite.name !== name)
      })
    },

    /** Restore a deleted favorite, replacing any entry with the same name. */
    restoreFavorite(favorite: FavoriteDrink) {
      this.$patch((state) => {
        const remaining = state.favDrinks.filter((entry) => entry.name !== favorite.name)
        state.favDrinks = pruneFavorites(sortFavorites([...remaining, { ...favorite }]))
      })
    },

    /**
     * Save an import and the review-dialog choices together so persistence
     * writes the favorites and preferences as one update.
     */
    applyFavoriteImport(
      favorites: FavoriteDrink[],
      importPrefs: { importNew: boolean; importUpdated: boolean },
    ) {
      this.$patch((state) => {
        state.favDrinks = pruneFavorites(sortFavorites(favorites))
        state.prefs.importNew = importPrefs.importNew
        state.prefs.importUpdated = importPrefs.importUpdated
      })
    },

    clearFavorites() {
      this.$patch((state) => {
        state.favDrinks = []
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
