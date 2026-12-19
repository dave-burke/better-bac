import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from './App.vue'
import { createMemoryStorageAdapter, type MemoryStorageAdapter } from './persistence/adapter'
import { STORAGE_KEY } from './persistence/types'
import { createAppVuetify } from './plugins/vuetify'
import { createAppRouter } from './router'
import { initializePersistence, usePersistenceStore } from './stores/persistence'

const clock = () => Temporal.Instant.fromEpochMilliseconds(0)

async function setup(initialRoute = '/', pinia = createPinia()) {
  const user = userEvent.setup()
  const router = createAppRouter(createMemoryHistory())
  await router.push(initialRoute)
  await router.isReady()

  render(App, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  const harness = {
    user,
    router,
  }

  return harness
}

async function setupPersistence({
  storedValue = null,
  adapter,
}: {
  storedValue?: string | null
  adapter?: MemoryStorageAdapter
} = {}) {
  const pinia = createPinia()
  const storage =
    adapter ??
    createMemoryStorageAdapter(storedValue === null ? {} : { [STORAGE_KEY]: storedValue })
  initializePersistence(pinia, {
    adapter: storage,
    clock,
    requestPersistentStorage: async () => false,
  })
  const harness = await setup('/', pinia)
  return {
    ...harness,
    adapter: storage,
    persistence: usePersistenceStore(pinia),
  }
}

describe('App', () => {
  test('renders the placeholder home view at the root route', async () => {
    // given
    const route = '/'

    // when
    await setup(route)

    // then
    expect(screen.getByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
    expect(screen.getByText(/application shell/i)).toBeInTheDocument()
  })

  test('renders the not-found view for an unknown route', async () => {
    // given
    const route = '/does-not-exist'

    // when
    await setup(route)

    // then
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText(/does not exist/i)).toBeInTheDocument()
  })

  test('navigates from the not-found view back to home', async () => {
    // given
    const { user } = await setup('/does-not-exist')

    // when
    await user.click(screen.getByRole('link', { name: 'Back to home' }))

    // then
    expect(await screen.findByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
  })

  test('prompts before writing corrupt data and stop leaves it untouched', async () => {
    // given
    const storedValue = '{bad json'

    // when
    const { user, adapter } = await setupPersistence({ storedValue })

    // then the prompt appears before any write
    expect(
      await screen.findByRole('heading', { name: 'Saved data needs attention' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/permanently erases all existing saved data/i)).toBeInTheDocument()
    expect(adapter.writeCount).toBe(0)

    // when
    await user.click(screen.getByRole('button', { name: 'Stop' }))

    // then
    expect(await screen.findByRole('heading', { name: 'Startup stopped' })).toBeInTheDocument()
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: '{bad json' })
    expect(screen.queryByRole('heading', { name: 'Better BAC' })).not.toBeInTheDocument()
  })

  test('confirmed overwrite replaces corrupt data and starts the app', async () => {
    // given
    const { user, adapter } = await setupPersistence({ storedValue: '{bad json' })
    await screen.findByRole('heading', { name: 'Saved data needs attention' })

    // when
    await user.click(screen.getByRole('button', { name: 'Overwrite with defaults' }))

    // then
    expect(await screen.findByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
    expect(adapter.writeCount).toBe(1)
    const read = adapter.read(STORAGE_KEY)
    expect(read.ok).toBe(true)
    if (!read.ok || read.value === null) return
    const envelope = JSON.parse(read.value)
    expect(envelope.schemaVersion).toBe(1)
    expect(envelope.state.drinks).toEqual([])
    expect(envelope.flags).toEqual({})
  })

  test('newer saved data stops startup without being overwritten', async () => {
    // given
    const newer = JSON.stringify({
      schemaVersion: 2,
      state: {},
      prefs: {},
      favDrinks: [],
      flags: {},
    })
    const { adapter } = await setupPersistence({ storedValue: newer })

    // then
    expect(
      await screen.findByRole('heading', { name: 'Newer saved data detected' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/schema version 2/i)).toBeInTheDocument()
    expect(adapter.writeCount).toBe(0)
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: newer })
    expect(screen.queryByRole('heading', { name: 'Better BAC' })).not.toBeInTheDocument()
  })

  test('unavailable storage starts from memory and shows a warning', async () => {
    // given
    const adapter = createMemoryStorageAdapter()
    adapter.failReads('unavailable')
    adapter.failWrites('unavailable')

    // when
    await setupPersistence({ adapter })

    // then
    expect(await screen.findByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(/local storage is unavailable/i)
    expect(adapter.writeCount).toBe(0)
  })
})
