import type { Clock } from '../domain/clock'
import { createDefaultDomainData } from './defaults'
import { runMigrations } from './migrations'
import { createEnvelope } from './snapshot'
import {
  CURRENT_SCHEMA_VERSION,
  STORAGE_KEY,
  type DomainData,
  type MigrationRegistry,
  type StorageAdapter,
  type StorageFailureReason,
} from './types'
import { validateEnvelope } from './validate'

export interface LoadOptions {
  targetVersion?: number
  migrations?: MigrationRegistry
}

export type LoadResult =
  | {
      status: 'ok'
      data: DomainData
      storedVersion: number
      migrated: boolean
    }
  | { status: 'empty'; data: DomainData }
  | {
      status: 'unavailable'
      data: DomainData
      reason: StorageFailureReason
      error?: unknown
    }
  | { status: 'corrupt'; reason: string }
  | { status: 'newer-version'; storedVersion: number }

export type SaveResult = { ok: true } | { ok: false; reason: StorageFailureReason; error?: unknown }

/** Read, migrate, and validate persisted data without writing anything. */
export function load(adapter: StorageAdapter, clock: Clock, options: LoadOptions = {}): LoadResult {
  const targetVersion = options.targetVersion ?? CURRENT_SCHEMA_VERSION
  const migrations = options.migrations ?? {}
  const read = adapter.read(STORAGE_KEY)

  if (!read.ok) {
    if (read.reason !== 'unavailable') {
      return { status: 'corrupt', reason: 'Stored data could not be read' }
    }
    return {
      status: 'unavailable',
      data: createDefaultDomainData(clock),
      reason: read.reason,
      error: read.error,
    }
  }

  if (read.value === null) {
    return { status: 'empty', data: createDefaultDomainData(clock) }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(read.value)
  } catch {
    return { status: 'corrupt', reason: 'Stored data is not valid JSON' }
  }

  const migration = runMigrations(parsed, targetVersion, migrations)
  if (migration.status === 'newer-version') {
    return { status: 'newer-version', storedVersion: migration.storedVersion }
  }
  if (migration.status === 'corrupt') {
    return { status: 'corrupt', reason: migration.reason }
  }

  const validation = validateEnvelope(migration.envelope, clock, targetVersion)
  if (!validation.valid) {
    return { status: 'corrupt', reason: validation.reason }
  }

  return {
    status: 'ok',
    data: validation.data,
    storedVersion: migration.storedVersion,
    migrated: migration.migrated,
  }
}

/** Serialize a domain snapshot and write it synchronously. */
export function save(
  adapter: StorageAdapter,
  data: DomainData,
  schemaVersion: number = CURRENT_SCHEMA_VERSION,
): SaveResult {
  try {
    const json = JSON.stringify(createEnvelope(data, schemaVersion))
    return adapter.write(STORAGE_KEY, json)
  } catch (error) {
    return { ok: false, reason: 'error', error }
  }
}

/** Ask the browser to protect local data when the API is available. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persist !== 'function'
    ) {
      return false
    }
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
