import { describe, expect, test } from 'vitest'

import { createDefaultDomainData } from './defaults'
import { runMigrations } from './migrations'
import { createEnvelope } from './snapshot'
import type { MigrationRegistry } from './types'

const clock = () => Temporal.Instant.fromEpochMilliseconds(1_000)

describe('migrations', () => {
  test('treats version 1 as the baseline', () => {
    // given
    const envelope = createEnvelope(createDefaultDomainData(clock), 1)

    // when
    const result = runMigrations(envelope, 1)

    // then
    expect(result).toMatchObject({
      status: 'ok',
      storedVersion: 1,
      migrated: false,
      envelope: { schemaVersion: 1 },
    })
  })

  test('migrates a version-1 fixture through an injected future version', () => {
    // given
    const data = createDefaultDomainData(clock)
    data.flags = { welcome: true }
    const envelope = createEnvelope(data, 1)
    const migrations: MigrationRegistry = {
      2: (current) => ({
        ...current,
        flags: { ...(current.flags as Record<string, boolean>), upgraded: true },
      }),
    }

    // when
    const result = runMigrations(envelope, 2, migrations)

    // then
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.storedVersion).toBe(1)
    expect(result.migrated).toBe(true)
    expect(result.envelope.schemaVersion).toBe(2)
    expect(result.envelope.flags).toEqual({ welcome: true, upgraded: true })
    expect(envelope.schemaVersion).toBe(1)
  })

  test('refuses data from a newer schema version', () => {
    // given
    const envelope = { ...createEnvelope(createDefaultDomainData(clock)), schemaVersion: 99 }

    // when
    const result = runMigrations(envelope, 1)

    // then
    expect(result).toEqual({ status: 'newer-version', storedVersion: 99 })
  })

  test('reports corrupt data when a migration step is missing or fails', () => {
    // given
    const envelope = createEnvelope(createDefaultDomainData(clock), 1)

    // when
    const missing = runMigrations(envelope, 2)
    const failed = runMigrations(envelope, 2, {
      2: () => {
        throw new Error('bad migration')
      },
    })

    // then
    expect(missing).toMatchObject({ status: 'corrupt' })
    expect(failed).toMatchObject({ status: 'corrupt' })
  })
})
