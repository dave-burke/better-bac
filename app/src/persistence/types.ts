import type { BacState, FavoriteDrink, Prefs } from '../domain/types'

/** The single localStorage key that holds all persisted domain data. */
export const STORAGE_KEY = 'better-bac:data'

/** Current persisted envelope version. */
export const CURRENT_SCHEMA_VERSION = 1

export type Flags = Record<string, boolean>

/** The domain data that survives reloads. UI and transient state stay out. */
export interface DomainData {
  state: BacState
  prefs: Prefs
  favDrinks: FavoriteDrink[]
  flags: Flags
}

/** Versioned on-disk wrapper around domain data. */
export interface Envelope extends DomainData {
  schemaVersion: number
}

export type StorageFailureReason = 'unavailable' | 'quota' | 'error'

export type StorageReadResult =
  { ok: true; value: string | null } | { ok: false; reason: StorageFailureReason; error?: unknown }

export type StorageWriteResult =
  { ok: true } | { ok: false; reason: StorageFailureReason; error?: unknown }

/** Small storage surface so tests can substitute an in-memory implementation. */
export interface StorageAdapter {
  read(key: string): StorageReadResult
  write(key: string, value: string): StorageWriteResult
  remove(key: string): StorageWriteResult
}

/**
 * A migration upgrades an envelope from the previous version to `targetVersion`.
 * The runner assigns the final schemaVersion after all steps succeed.
 */
export type Migration = (envelope: Record<string, unknown>) => Record<string, unknown>

/** Migrations keyed by the version they produce. */
export type MigrationRegistry = Record<number, Migration>
