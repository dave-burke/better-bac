import { render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from '@/App.vue'
import { CONTINUE_DELAY_MS, WELCOME_SEEN_FLAG } from '@/domain/flags'
import { createMemoryStorageAdapter } from '@/persistence/adapter'
import { createEnvelope } from '@/persistence/snapshot'
import { STORAGE_KEY, type DomainData } from '@/persistence/types'
import { createAppVuetify } from '@/plugins/vuetify'
import { createAppRouter } from '@/router'
import { useDomainStore } from '@/stores/domain'
import { initializePersistence, usePersistenceStore } from '@/stores/persistence'
import { makeDomainData, TEST_NOW } from '@/test/fixtures'

const CONTINUE_LABEL = 'Continue'
const ONE_SECOND_MS = 1_000

async function setup({
  data,
  emptyStorage = false,
  initialRoute = '/',
  fakeTime = true,
}: {
  data?: DomainData
  emptyStorage?: boolean
  initialRoute?: string
  fakeTime?: boolean
} = {}) {
  if (fakeTime) {
    vi.useFakeTimers({ now: TEST_NOW })
  }
  const user = userEvent.setup(fakeTime ? { advanceTimers: vi.advanceTimersByTime } : undefined)
  const pinia = createPinia()
  const seeded = data ?? (emptyStorage ? undefined : makeDomainData({ now: TEST_NOW }))
  const adapter = createMemoryStorageAdapter(
    seeded ? { [STORAGE_KEY]: JSON.stringify(createEnvelope(seeded)) } : {},
  )

  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(TEST_NOW),
    requestPersistentStorage: async () => false,
  })

  const router = createAppRouter(createMemoryHistory())
  await router.push(initialRoute)
  await router.isReady()

  const view = render(App, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return {
    user,
    router,
    adapter,
    domain: useDomainStore(pinia),
    persistence: usePersistenceStore(pinia),
    ...view,
  }
}

function storedFlags(adapter: ReturnType<typeof createMemoryStorageAdapter>) {
  const read = adapter.read(STORAGE_KEY)
  if (!read.ok || read.value === null) {
    throw new Error('Expected stored domain data')
  }
  return JSON.parse(read.value).flags as Record<string, boolean>
}

afterEach(() => {
  vi.useRealTimers()
})

describe('WelcomeView', () => {
  test('shows the disclaimer on first launch without writing storage and gates Continue', async () => {
    // given
    await setup({ emptyStorage: true, initialRoute: '/' })

    // then
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    expect(screen.getByText(/This app will/)).toHaveTextContent(
      /estimate your Blood Alcohol Content \(BAC\)/,
    )
    expect(screen.getByRole('link', { name: 'GNU General Public License' })).toHaveAttribute(
      'href',
      'https://www.gnu.org/licenses/gpl-3.0.html',
    )
    expect(screen.getByText(/choose "About" or "Help" in the app menu/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()

    // then
    const continueButton = screen.getByRole('button', { name: CONTINUE_LABEL })
    expect(continueButton).toBeDisabled()

    // when
    await vi.advanceTimersByTimeAsync(CONTINUE_DELAY_MS - 1)

    // then
    expect(continueButton).toBeDisabled()

    // when
    await vi.advanceTimersByTimeAsync(1)

    // then
    expect(continueButton).toBeEnabled()
  })

  test('counts down while Continue is disabled', async () => {
    // given
    await setup({ emptyStorage: true, initialRoute: '/' })
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    const continueButton = screen.getByRole('button', { name: CONTINUE_LABEL })

    // then
    const countdown = screen.getByText('You can continue in 5 seconds.')
    expect(countdown).toBeInTheDocument()
    expect(countdown).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(continueButton).toBeDisabled()

    // when
    await vi.advanceTimersByTimeAsync(ONE_SECOND_MS)

    // then
    expect(screen.getByText('You can continue in 4 seconds.')).toBeInTheDocument()

    // when
    await vi.advanceTimersByTimeAsync(3 * ONE_SECOND_MS)

    // then
    expect(screen.getByText('You can continue in 1 second.')).toBeInTheDocument()
    expect(continueButton).toBeDisabled()

    // when
    await vi.advanceTimersByTimeAsync(ONE_SECOND_MS)

    // then
    expect(screen.queryByText(/You can continue in/)).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('You can continue now.')
    expect(continueButton).toBeEnabled()
  })

  test('persists acknowledgement and routes to profile setup', async () => {
    // given
    const { user, router, adapter, persistence } = await setup({
      emptyStorage: true,
      initialRoute: '/',
    })
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    expect(adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: null })

    // when
    await vi.advanceTimersByTimeAsync(CONTINUE_DELAY_MS)
    await user.click(screen.getByRole('button', { name: CONTINUE_LABEL }))

    // then
    await waitFor(() => expect(router.currentRoute.value.name).toBe('prefs'))
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()
    expect(persistence.needsProfileSetup).toBe(true)
    expect(storedFlags(adapter)[WELCOME_SEEN_FLAG]).toBe(true)
  })

  test('routes straight to the main scene when profile setup is already complete', async () => {
    // given
    const { user, router } = await setup({
      data: makeDomainData({ now: TEST_NOW, flags: {} }),
      initialRoute: '/',
    })
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    expect(router.currentRoute.value.name).toBe('welcome')

    // when
    await vi.advanceTimersByTimeAsync(CONTINUE_DELAY_MS)
    await user.click(screen.getByRole('button', { name: CONTINUE_LABEL }))

    // then
    await waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
  })

  test('opens directly on the main scene when the disclaimer was already acknowledged', async () => {
    // given / when
    const { router } = await setup({ initialRoute: '/' })

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(router.currentRoute.value.name).toBe('home')
    expect(screen.queryByRole('heading', { name: /This is important!/ })).not.toBeInTheDocument()
  })

  test('allows direct visits with Continue immediately enabled once acknowledged', async () => {
    // given
    const { user, router } = await setup({ initialRoute: '/welcome' })
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    const continueButton = screen.getByRole('button', { name: CONTINUE_LABEL })
    expect(continueButton).toBeEnabled()
    expect(screen.queryByText(/You can continue in/)).not.toBeInTheDocument()

    // when
    await user.click(continueButton)

    // then
    await waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
  })

  test('allows About and Help before acknowledgement and returns to the welcome scene', async () => {
    // given
    const { user, router } = await setup({
      emptyStorage: true,
      initialRoute: '/',
      fakeTime: false,
    })
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'Preferences' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('menuitem', { name: 'Help' })).toHaveAttribute('aria-disabled', 'false')
    expect(screen.getByRole('menuitem', { name: 'About' })).toHaveAttribute(
      'aria-disabled',
      'false',
    )

    // when
    await user.click(screen.getByRole('menuitem', { name: 'About' }))

    // then
    expect(await screen.findByRole('heading', { name: 'About Better BAC' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Help' }))

    // then
    expect(await screen.findByRole('heading', { name: 'User Manual' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    expect(router.currentRoute.value.name).toBe('welcome')
  })

  test('clears the pending continue timer on unmount', async () => {
    // given
    const { unmount } = await setup({ emptyStorage: true, initialRoute: '/' })
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    const timerCount = vi.getTimerCount()
    expect(timerCount).toBeGreaterThan(0)

    // when
    unmount()

    // then
    expect(vi.getTimerCount()).toBe(timerCount - 1)
  })
})
