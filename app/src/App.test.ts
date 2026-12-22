import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory, createWebHashHistory } from 'vue-router'
import { registerSW } from 'virtual:pwa-register'
import type { RegisterSWOptions } from 'virtual:pwa-register'

import App from './App.vue'
import { createEnvelope } from './persistence/snapshot'
import { createMemoryStorageAdapter } from './persistence/adapter'
import { STORAGE_KEY } from './persistence/types'
import { createAppVuetify } from './plugins/vuetify'
import { createAppRouter } from './router'
import { initializePersistence, usePersistenceStore, type StartupState } from './stores/persistence'
import { makeDomainData, makeDrink } from './test/fixtures'
import type { DomainData } from './persistence/types'

vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn<(options?: RegisterSWOptions) => (reloadPage?: boolean) => Promise<void>>(
    () => async () => {},
  ),
}))

afterEach(() => {
  vi.restoreAllMocks()
})

async function setup({
  initialRoute = '/',
  data,
  emptyStorage = false,
  startupState,
  now = Temporal.Now.instant().epochMilliseconds,
  history = 'memory',
}: {
  initialRoute?: string
  data?: DomainData
  emptyStorage?: boolean
  startupState?: StartupState
  now?: number
  history?: 'memory' | 'hash'
} = {}) {
  const user = userEvent.setup()
  const pinia = createPinia()
  const seeded = data ?? (emptyStorage ? undefined : makeDomainData({ now }))
  const adapter = createMemoryStorageAdapter(
    seeded ? { [STORAGE_KEY]: JSON.stringify(createEnvelope(seeded)) } : {},
  )

  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(now),
    requestPersistentStorage: async () => false,
  })
  if (startupState) {
    usePersistenceStore(pinia).startupState = startupState
  }

  const router = createAppRouter(
    history === 'hash' ? createWebHashHistory() : createMemoryHistory(),
  )
  await router.push(initialRoute)
  await router.isReady()

  render(App, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, router, adapter, pinia }
}

describe('App', () => {
  test('renders the main scene with the shared app bar and action placeholders', async () => {
    // given
    const { user } = await setup({ initialRoute: '/' })

    // then
    expect(screen.getByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
    expect(screen.getByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(screen.getByText("Drinks you've had")).toBeInTheDocument()
    expect(screen.getByText('No drinks recorded yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Graph' })).toBeEnabled()

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'Preferences' })).toHaveAttribute(
      'aria-disabled',
      'false',
    )
    expect(screen.getByRole('menuitem', { name: 'Clear all drinks' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('menuitem', { name: 'Help' })).toHaveAttribute('aria-disabled', 'false')
    expect(screen.getByRole('menuitem', { name: 'About' })).toHaveAttribute(
      'aria-disabled',
      'false',
    )
  })

  test('moves focus to main content with the skip link without changing the hash route', async () => {
    // given
    const { user, router } = await setup({ initialRoute: '/', history: 'hash' })

    // when
    await user.click(screen.getByRole('link', { name: 'Skip to main content' }))

    // then
    expect(router.currentRoute.value.name).toBe('home')
    expect(screen.getByRole('main')).toHaveFocus()
  })

  test('moves focus to main content after route navigation', async () => {
    // given
    const { router } = await setup({ initialRoute: '/' })

    // when
    await router.push('/graph')

    // then
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
  })

  test('redirects first-run deep links to the welcome scene and disables Preferences', async () => {
    // given
    const { user, router } = await setup({ emptyStorage: true, initialRoute: '/prefs' })

    // then
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    expect(router.currentRoute.value.name).toBe('welcome')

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
  })

  test('opens home directly when the welcome disclaimer was already acknowledged', async () => {
    // given / when
    const { router } = await setup({ initialRoute: '/' })

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(router.currentRoute.value.name).toBe('home')
    expect(screen.queryByRole('heading', { name: /This is important!/ })).not.toBeInTheDocument()
  })

  test('opens Help from the app menu, navigates into a topic, and backs out to home', async () => {
    // given
    const { user } = await setup({ initialRoute: '/' })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Help' }))

    // then
    expect(await screen.findByRole('heading', { name: 'User Manual' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('link', { name: 'Main screen' }))

    // then
    expect(await screen.findByRole('heading', { name: 'Main screen' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByRole('heading', { name: 'User Manual' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
  })

  test('disables the Help menu item while on the User Manual TOC', async () => {
    // given
    const { user } = await setup({ initialRoute: '/help' })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'Help' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('menuitem', { name: 'About' })).toHaveAttribute(
      'aria-disabled',
      'false',
    )
  })

  test('opens About from the app menu and returns with Back', async () => {
    // given
    const { user } = await setup({ initialRoute: '/' })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'About' }))

    // then
    expect(await screen.findByRole('heading', { name: 'About Better BAC' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
  })

  test('disables the About menu item while on the About route', async () => {
    // given
    const { user } = await setup({ initialRoute: '/about' })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'About' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('menuitem', { name: 'Help' })).toHaveAttribute('aria-disabled', 'false')
  })

  test('opens the graph from the main navigation and returns with Back', async () => {
    // given
    const { user } = await setup({ initialRoute: '/' })

    // when
    await user.click(screen.getByRole('button', { name: 'Graph' }))

    // then
    expect(await screen.findByRole('heading', { name: 'BAC over time' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '12 Hours' })).toHaveClass('v-btn--active')

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
  })

  test('opens preferences from the app menu', async () => {
    // given
    const { user } = await setup({ initialRoute: '/' })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Preferences' }))

    // then
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
  })

  test.each([
    { origin: 'Graph', heading: 'BAC over time' },
    { origin: 'About', heading: 'About Better BAC' },
  ])('backs out from preferences through $origin to home', async ({ origin, heading }) => {
    // given
    const { user, router } = await setup({ initialRoute: '/' })
    await router.push({ name: origin.toLowerCase() })
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Preferences' }))
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  })

  test('canceling clear-all leaves drinks untouched', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [makeDrink({ name: 'Test Beer', bac: 0.02, origBac: 0.02, time: now })],
      bac: 0.02,
    })
    const { user } = await setup({ data, now })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Clear all drinks' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText('Are you sure you want to clear all your drink history?'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    // then
    await waitFor(() =>
      expect(
        screen.queryByText('Are you sure you want to clear all your drink history?'),
      ).not.toBeVisible(),
    )
    expect(screen.getByText('Test Beer')).toBeInTheDocument()
  })

  test('confirming clear-all removes drinks, resets BAC, and persists', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [makeDrink({ name: 'Test Beer', bac: 0.02, origBac: 0.02, time: now })],
      bac: 0.02,
    })
    const { user, adapter } = await setup({ data, now })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Clear all drinks' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clear all' }),
    )

    // then
    expect(await screen.findByText('No drinks recorded yet.')).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    const stored = adapter.read(STORAGE_KEY)
    if (!stored.ok || stored.value === null) {
      throw new Error('Expected clear-all to persist domain data')
    }
    const envelope = JSON.parse(stored.value)
    expect(envelope.state.drinks).toEqual([])
    expect(envelope.state.bac).toBe(0)
  })

  test('hides clear-all outside the main route', async () => {
    // given
    const { user } = await setup({ initialRoute: '/does-not-exist' })

    // when
    await user.click(screen.getByRole('button', { name: 'More options' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'Preferences' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Clear all drinks' })).not.toBeInTheDocument()
  })

  test('renders the not-found view for an unknown route', async () => {
    // given
    const route = '/does-not-exist'

    // when
    await setup({ initialRoute: route })

    // then
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText(/does not exist/i)).toBeInTheDocument()
  })

  test('navigates from the not-found view back to home', async () => {
    // given
    const { user } = await setup({ initialRoute: '/does-not-exist' })

    // when
    await user.click(screen.getByRole('link', { name: 'Back to home' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
  })

  test('syncs the theme-color metadata and system-bar color with system color-scheme changes', async () => {
    // given
    let prefersDark = true
    const listeners = new Set<() => void>()
    const media = {
      get matches() {
        return prefersDark
      },
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addListener(listener: () => void) {
        listeners.add(listener)
      },
      removeListener(listener: () => void) {
        listeners.delete(listener)
      },
      addEventListener(_type: string, listener: () => void) {
        listeners.add(listener)
      },
      removeEventListener(_type: string, listener: () => void) {
        listeners.delete(listener)
      },
      dispatchEvent: () => false,
    } as unknown as MediaQueryList
    vi.spyOn(window, 'matchMedia').mockReturnValue(media)

    // when
    await setup({ data: makeDomainData({ prefs: { theme: 'system' } }) })

    // then
    const themeColor = document.querySelector('meta[name="theme-color"]')
    await waitFor(() => {
      expect(themeColor).toHaveAttribute('content', '#7AA7D9')
      expect(document.documentElement.style.getPropertyValue('--app-theme-color')).toBe('#7AA7D9')
    })

    // when
    prefersDark = false
    for (const listener of listeners) {
      listener()
    }

    // then
    await waitFor(() => {
      expect(themeColor).toHaveAttribute('content', '#1F75BF')
      expect(document.documentElement.style.getPropertyValue('--app-theme-color')).toBe('#1F75BF')
    })
  })

  test('shows an available app update and supports dismiss and reload', async () => {
    // given
    let registerOptions: RegisterSWOptions | undefined
    const updateServiceWorker = vi.fn<() => Promise<void>>(async () => {})
    vi.mocked(registerSW).mockImplementationOnce((options) => {
      registerOptions = options
      return updateServiceWorker
    })
    const { user } = await setup({ initialRoute: '/' })

    // when
    registerOptions?.onNeedRefresh?.()

    // then
    expect(await screen.findByText('A new version of Better BAC is available')).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))

    // then
    await waitFor(() =>
      expect(screen.queryByText('A new version of Better BAC is available')).not.toBeVisible(),
    )

    // when
    registerOptions?.onNeedRefresh?.()
    await user.click(await screen.findByRole('button', { name: 'Reload' }))

    // then
    expect(updateServiceWorker).toHaveBeenCalledWith(true)
  })

  test('does not render the app bar when startup is not ready', async () => {
    // given / when
    await setup({ startupState: 'corrupt' })

    // then
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Saved data needs attention' })).toBeInTheDocument()
  })
})
