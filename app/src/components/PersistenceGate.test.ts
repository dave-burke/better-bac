import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { h } from 'vue'
import { describe, expect, test } from 'vitest'

import { createMemoryStorageAdapter, type MemoryStorageAdapter } from '../persistence/adapter'
import { STORAGE_KEY } from '../persistence/types'
import { createAppVuetify } from '../plugins/vuetify'
import { initializePersistence } from '../stores/persistence'
import PersistenceGate from './PersistenceGate.vue'

const clock = () => Temporal.Instant.fromEpochMilliseconds(0)

async function setup({
  storedValue = null,
  adapter,
}: {
  storedValue?: string | null
  adapter?: MemoryStorageAdapter
} = {}) {
  const user = userEvent.setup()
  const pinia = createPinia()
  const storage =
    adapter ??
    createMemoryStorageAdapter(storedValue === null ? {} : { [STORAGE_KEY]: storedValue })
  initializePersistence(pinia, {
    adapter: storage,
    clock,
    requestPersistentStorage: async () => false,
  })

  render(PersistenceGate, {
    slots: {
      default: () => h('p', 'Application content'),
    },
    global: {
      plugins: [pinia, createAppVuetify()],
    },
  })

  return { user, adapter: storage }
}

describe('PersistenceGate', () => {
  test('prompts before writing corrupt data and stop leaves it untouched', async () => {
    // given
    const storedValue = '{bad json'

    // when
    const { user, adapter } = await setup({ storedValue })

    // then the prompt appears before any write
    expect(
      await screen.findByRole('heading', { name: 'Saved data needs attention' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/permanently erases all existing saved data/i)).toBeInTheDocument()
    expect(screen.queryByText('Application content')).not.toBeInTheDocument()
    expect(adapter.writeCount).toBe(0)

    // when
    await user.click(screen.getByRole('button', { name: 'Stop' }))

    // then
    expect(await screen.findByRole('heading', { name: 'Startup stopped' })).toBeInTheDocument()
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: '{bad json' })
    expect(screen.queryByText('Application content')).not.toBeInTheDocument()
  })

  test('confirmed overwrite replaces corrupt data and shows app content', async () => {
    // given
    const { user, adapter } = await setup({ storedValue: '{bad json' })
    await screen.findByRole('heading', { name: 'Saved data needs attention' })

    // when
    await user.click(screen.getByRole('button', { name: 'Overwrite with defaults' }))

    // then
    expect(await screen.findByText('Application content')).toBeInTheDocument()
    expect(adapter.writeCount).toBe(1)
    const read = adapter.read(STORAGE_KEY)
    expect(read.ok).toBe(true)
    if (!read.ok || read.value === null) return
    const envelope = JSON.parse(read.value)
    expect(envelope.schemaVersion).toBe(1)
    expect(envelope.state.drinks).toEqual([])
    expect(envelope.flags).toEqual({})
  })

  test('newer saved data blocks app content without being overwritten', async () => {
    // given
    const newer = JSON.stringify({
      schemaVersion: 2,
      state: {},
      prefs: {},
      favDrinks: [],
      flags: {},
    })

    // when
    const { adapter } = await setup({ storedValue: newer })

    // then
    expect(
      await screen.findByRole('heading', { name: 'Newer saved data detected' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/schema version 2/i)).toBeInTheDocument()
    expect(screen.queryByText('Application content')).not.toBeInTheDocument()
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: newer })
  })

  test('unavailable storage shows a warning and keeps app content usable', async () => {
    // given
    const adapter = createMemoryStorageAdapter()
    adapter.failReads('unavailable')
    adapter.failWrites('unavailable')

    // when
    await setup({ adapter })

    // then
    expect(await screen.findByText('Application content')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(/local storage is unavailable/i)
    expect(adapter.writeCount).toBe(0)
  })
})
