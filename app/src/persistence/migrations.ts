import { CURRENT_SCHEMA_VERSION, type MigrationRegistry } from './types'

export type MigrationResult =
  | {
      status: 'ok'
      envelope: Record<string, unknown>
      storedVersion: number
      migrated: boolean
    }
  | { status: 'corrupt'; reason: string }
  | { status: 'newer-version'; storedVersion: number }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Run versioned migrations against a parsed envelope. Never writes storage.
 * Newer data is returned separately so callers can refuse to overwrite it.
 */
export function runMigrations(
  input: unknown,
  targetVersion: number = CURRENT_SCHEMA_VERSION,
  migrations: MigrationRegistry = {},
): MigrationResult {
  if (!isRecord(input)) {
    return { status: 'corrupt', reason: 'Stored data is not an object' }
  }

  const version = input.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    return { status: 'corrupt', reason: 'Stored schema version is invalid' }
  }

  if (version > targetVersion) {
    return { status: 'newer-version', storedVersion: version }
  }

  let envelope: Record<string, unknown> = { ...input }
  for (let nextVersion = version + 1; nextVersion <= targetVersion; nextVersion += 1) {
    const migrate = migrations[nextVersion]
    if (!migrate) {
      return {
        status: 'corrupt',
        reason: `No migration is available for schema version ${nextVersion}`,
      }
    }

    try {
      const migrated = migrate(envelope)
      if (!isRecord(migrated)) {
        return {
          status: 'corrupt',
          reason: `Migration to schema version ${nextVersion} produced invalid data`,
        }
      }
      envelope = { ...migrated }
    } catch {
      return {
        status: 'corrupt',
        reason: `Migration to schema version ${nextVersion} failed`,
      }
    }
  }

  return {
    status: 'ok',
    envelope: { ...envelope, schemaVersion: targetVersion },
    storedVersion: version,
    migrated: version !== targetVersion,
  }
}
