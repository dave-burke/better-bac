import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { useTheme } from 'vuetify'

import App from '@/App.vue'
import { calcBacIncrease, calcTimeTo } from '@/domain/bac'
import { cmToIn, inToCm, lbsToKg } from '@/domain/conversions'
import { CONTINUE_DELAY_MS, WELCOME_SEEN_FLAG } from '@/domain/flags'
import { timeToLimit } from '@/domain/history'
import { createMemoryStorageAdapter } from '@/persistence/adapter'
import { createEnvelope } from '@/persistence/snapshot'
import { STORAGE_KEY, type DomainData, type StorageAdapter } from '@/persistence/types'
import { createAppVuetify } from '@/plugins/vuetify'
import { createAppRouter } from '@/router'
import { useDomainStore } from '@/stores/domain'
import { initializePersistence, usePersistenceStore } from '@/stores/persistence'
import { makeDomainData, makeDrink, TEST_NOW } from '@/test/fixtures'

const ThemeProbe = defineComponent({
  setup() {
    const theme = useTheme()
    return () =>
      h('div', {
        'data-testid': 'theme-probe',
        'data-theme': theme.name.value,
        'data-system': String(theme.isSystem.value),
      })
  },
})

const Harness = defineComponent({
  setup: () => () => h('div', [h(App), h(ThemeProbe)]),
})

async function setup({
  data,
  emptyStorage = false,
  corrupt = false,
  adapter: providedAdapter,
  initialRoute = '/prefs',
  now = TEST_NOW,
  fakeTime = false,
}: {
  data?: DomainData
  emptyStorage?: boolean
  corrupt?: boolean
  adapter?: StorageAdapter
  initialRoute?: string
  now?: number
  fakeTime?: boolean
} = {}) {
  if (fakeTime) {
    vi.useFakeTimers({ now })
  }
  const user = userEvent.setup(fakeTime ? { advanceTimers: vi.advanceTimersByTime } : undefined)
  const pinia = createPinia()
  const seeded = data ?? (emptyStorage ? undefined : makeDomainData({ now }))
  const adapter =
    providedAdapter ??
    createMemoryStorageAdapter(
      corrupt
        ? { [STORAGE_KEY]: '{bad json' }
        : seeded
          ? { [STORAGE_KEY]: JSON.stringify(createEnvelope(seeded)) }
          : {},
    )

  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(now),
    requestPersistentStorage: async () => false,
  })

  const router = createAppRouter(createMemoryHistory())
  await router.push(initialRoute)
  await router.isReady()

  render(Harness, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return {
    user,
    router,
    adapter,
    pinia,
    domain: useDomainStore(pinia),
    persistence: usePersistenceStore(pinia),
  }
}

function storedPrefs(adapter: StorageAdapter): Record<string, unknown> {
  const read = adapter.read(STORAGE_KEY)
  if (!read.ok || read.value === null) {
    throw new Error('Expected stored preferences')
  }
  return JSON.parse(read.value).prefs
}

function textbox(name: string): HTMLInputElement {
  return screen.getByRole('textbox', { name }) as HTMLInputElement
}

function storedFlags(adapter: StorageAdapter): Record<string, boolean> {
  const read = adapter.read(STORAGE_KEY)
  if (!read.ok || read.value === null) {
    throw new Error('Expected stored domain data')
  }
  return JSON.parse(read.value).flags
}

const CONTINUE_LABEL = 'Continue'

async function acknowledgeWelcome(user: ReturnType<typeof userEvent.setup>) {
  expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
  await vi.advanceTimersByTimeAsync(CONTINUE_DELAY_MS)
  await user.click(screen.getByRole('button', { name: CONTINUE_LABEL }))
}

function stubNotificationPermission(
  initial: NotificationPermission,
  requestResult: NotificationPermission = initial,
) {
  let permission = initial
  const requestPermission = vi.fn<() => Promise<NotificationPermission>>(async () => {
    permission = requestResult
    return permission
  })

  class FakeNotification {
    static get permission(): NotificationPermission {
      return permission
    }

    static requestPermission = requestPermission
  }

  vi.stubGlobal('Notification', FakeNotification)
  return { requestPermission }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PrefsView', () => {
  test('renders all profile and advanced fields with imperial values and labels', async () => {
    // given
    const data = makeDomainData({
      prefs: {
        gender: 'f',
        height: 65,
        weight: 140,
        age: 40,
        limit: 0.05,
        units: 'imperial',
        calc: 'watson',
        theme: 'dark',
        historyMaxDays: 14,
        historyMaxLength: 50,
        alarms: false,
      },
    })

    // when
    await setup({ data, initialRoute: '/prefs' })

    // then
    expect(screen.getByRole('heading', { name: 'About you' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Advanced' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Gender' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Appearance' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Units' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Calc method' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Female' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Watson' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Imperial' })).toHaveAttribute('aria-pressed', 'true')
    expect(textbox('Height (in inches)')).toHaveValue('65')
    expect(textbox('Weight (in lbs)')).toHaveValue('140')
    expect(textbox('Age')).toHaveValue('40')
    expect(textbox('Limit')).toHaveValue('0.05')
    expect(textbox('Max history days')).toHaveValue('14')
    expect(textbox('Max history items')).toHaveValue('50')
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
  })

  test('renders metric labels and values when metric units are stored', async () => {
    // given
    const data = makeDomainData({
      prefs: { units: 'metric', height: 170, weight: 65 },
    })

    // when
    await setup({ data })

    // then
    expect(textbox('Height (in cm)')).toHaveValue('170')
    expect(textbox('Weight (in kg)')).toHaveValue('65')
  })

  test('converts height and weight in place when switching units', async () => {
    // given
    const { user, adapter } = await setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Metric' }))

    // then
    expect(textbox('Height (in cm)')).toHaveValue(String(inToCm(68)))
    expect(textbox('Weight (in kg)')).toHaveValue(String(Math.round(lbsToKg(180))))
    await waitFor(() => {
      expect(storedPrefs(adapter)).toMatchObject({
        units: 'metric',
        height: inToCm(68),
        weight: lbsToKg(180),
      })
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Imperial' }))

    // then
    expect(textbox('Height (in inches)')).toHaveValue(String(cmToIn(inToCm(68))))
    expect(textbox('Weight (in lbs)')).toHaveValue('180')
  })

  test('rounds stored weight to a whole number for display', async () => {
    // given
    const data = makeDomainData({
      prefs: { units: 'metric', height: 170, weight: 81.6 },
    })

    // when
    await setup({ data })

    // then
    expect(textbox('Weight (in kg)')).toHaveValue('82')
  })

  test('keeps blank and invalid fields intact while stored values stay unit-consistent', async () => {
    // given
    const { user, adapter } = await setup()
    await user.clear(textbox('Height (in inches)'))

    // when
    await user.click(screen.getByRole('button', { name: 'Metric' }))

    // then
    expect(textbox('Height (in cm)')).toHaveValue('')
    expect(storedPrefs(adapter)).toMatchObject({
      units: 'metric',
      height: inToCm(68),
      weight: lbsToKg(180),
    })

    // when
    await user.type(textbox('Height (in cm)'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Imperial' }))

    // then
    expect(textbox('Height (in inches)')).toHaveValue('abc')
    expect(storedPrefs(adapter)).toMatchObject({
      units: 'imperial',
      height: cmToIn(inToCm(68)),
    })
    expect(textbox('Height (in inches)').value).not.toContain('NaN')
  })

  test('auto-saves every preference control', async () => {
    // given
    const { user, adapter } = await setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Female' }))
    await user.clear(textbox('Height (in inches)'))
    await user.type(textbox('Height (in inches)'), '70')
    await user.clear(textbox('Weight (in lbs)'))
    await user.type(textbox('Weight (in lbs)'), '80')
    await user.clear(textbox('Age'))
    await user.type(textbox('Age'), '40')
    await user.clear(textbox('Limit'))
    await user.type(textbox('Limit'), '0.05')
    await user.click(screen.getByRole('button', { name: 'Light' }))
    await user.click(screen.getByRole('button', { name: 'Watson' }))
    await user.clear(textbox('Max history days'))
    await user.type(textbox('Max history days'), '14')
    await user.clear(textbox('Max history items'))
    await user.type(textbox('Max history items'), '50')

    // then
    await waitFor(() => {
      expect(storedPrefs(adapter)).toMatchObject({
        gender: 'f',
        height: 70,
        weight: 80,
        age: 40,
        limit: 0.05,
        theme: 'light',
        calc: 'watson',
        historyMaxDays: 14,
        historyMaxLength: 50,
        alarms: false,
      })
    })
  })

  test('shows inline errors, blocks Done, and preserves the last valid values', async () => {
    // given
    const data = makeDomainData({
      prefs: {
        height: 70,
        weight: 180,
        age: 30,
        limit: 0.08,
        historyMaxDays: 7,
        historyMaxLength: 30,
      },
    })
    const { user, adapter, router } = await setup({ data })

    // when
    await user.clear(textbox('Height (in inches)'))
    await fireEvent.update(textbox('Height (in inches)'), '301')
    await user.clear(textbox('Age'))
    await fireEvent.update(textbox('Age'), '2.5')
    await user.clear(textbox('Limit'))
    await fireEvent.update(textbox('Limit'), '1.1')
    await user.clear(textbox('Max history days'))
    await fireEvent.update(textbox('Max history days'), '0')
    await user.clear(textbox('Max history items'))
    await fireEvent.update(textbox('Max history items'), '101')

    // then
    expect(await screen.findByText('Height must be at most 300')).toBeInTheDocument()
    expect(screen.getByText('Age must be a whole number')).toBeInTheDocument()
    expect(screen.getByText('Limit must be at most 1')).toBeInTheDocument()
    expect(screen.getByText('Max history days must be at least 1')).toBeInTheDocument()
    expect(screen.getByText('Max history items must be at most 100')).toBeInTheDocument()
    expect(textbox('Height (in inches)')).toHaveValue('301')
    expect(storedPrefs(adapter)).toMatchObject({
      height: 70,
      age: 30,
      limit: 0.08,
      historyMaxDays: 7,
      historyMaxLength: 30,
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Done' }))

    // then
    await waitFor(() => expect(textbox('Height (in inches)')).toHaveFocus())
    expect(router.currentRoute.value.name).toBe('prefs')

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(storedPrefs(adapter)).toMatchObject({ height: 70, age: 30 })
  })

  test('recalculates logged drinks and time-to-limit after profile, formula, and limit changes', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const drink = makeDrink({
      name: 'Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
      bac: 0.02,
      origBac: 0.02,
      time: now - 1_800_000,
    })
    const data = makeDomainData({ now, drinks: [drink], bac: 0.02, prefs: { limit: 0.08 } })
    const { user, domain } = await setup({ data, now })

    // when
    await user.clear(textbox('Weight (in lbs)'))
    await user.type(textbox('Weight (in lbs)'), '220')
    await user.click(screen.getByRole('button', { name: 'Watson' }))
    await user.clear(textbox('Limit'))
    await user.type(textbox('Limit'), '0.01')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    // then
    const expectedPrefs = { ...data.prefs, weight: 220, calc: 'watson' as const, limit: 0.01 }
    expect(domain.prefs).toMatchObject(expectedPrefs)
    expect(domain.state.drinks[0]?.origBac).toBeCloseTo(calcBacIncrease(expectedPrefs, drink), 12)
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    const expectedTime = calcTimeTo(domain.state.bac, expectedPrefs.limit)
    expect(screen.getByText(expectedTime)).toBeInTheDocument()
    expect(timeToLimit(domain.state, domain.prefs)).toBe(expectedTime)
  })

  test('syncs the Vuetify theme immediately and restores it on reload', async () => {
    // given
    const data = makeDomainData({ prefs: { theme: 'light' } })
    const { user, adapter } = await setup({ data })
    const probe = screen.getByTestId('theme-probe')
    expect(probe).toHaveAttribute('data-theme', 'light')

    // when
    await user.click(screen.getByRole('button', { name: 'Dark' }))

    // then
    await waitFor(() => expect(probe).toHaveAttribute('data-theme', 'dark'))
    expect(storedPrefs(adapter).theme).toBe('dark')
    await waitFor(() =>
      expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
        'content',
        '#2196F3',
      ),
    )

    // when
    await user.click(screen.getByRole('button', { name: 'System' }))

    // then
    await waitFor(() => expect(probe).toHaveAttribute('data-system', 'true'))
    expect(storedPrefs(adapter).theme).toBe('system')
    await waitFor(() =>
      expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
        'content',
        '#1867C0',
      ),
    )

    // when
    cleanup()
    const reload = await setup({ adapter, initialRoute: '/prefs' })

    // then
    await waitFor(() =>
      expect(screen.getByTestId('theme-probe')).toHaveAttribute('data-system', 'true'),
    )
    expect(reload.domain.prefs.theme).toBe('system')
  })

  test('safely ignores an unregistered stored theme', async () => {
    // given
    const data = makeDomainData({ prefs: { theme: 'mojo' } })

    // when
    const { domain } = await setup({ data })

    // then
    expect(domain.prefs.theme).toBe('mojo')
    expect(screen.getByTestId('theme-probe')).toHaveAttribute('data-theme', 'light')
    expect(screen.getByRole('button', { name: 'System' })).not.toHaveClass(/v-btn--active/)
    expect(screen.getByRole('button', { name: 'Light' })).not.toHaveClass(/v-btn--active/)
    expect(screen.getByRole('button', { name: 'Dark' })).not.toHaveClass(/v-btn--active/)
  })

  test('redirects fresh empty storage through the disclaimer and setup once', async () => {
    // given
    const first = await setup({ emptyStorage: true, initialRoute: '/', fakeTime: true })

    // then
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()
    expect(first.router.currentRoute.value.name).toBe('welcome')
    expect(first.adapter.read(STORAGE_KEY)).toEqual({ ok: true, value: null })
    expect(screen.getByRole('button', { name: CONTINUE_LABEL })).toBeDisabled()

    // when
    await vi.advanceTimersByTimeAsync(CONTINUE_DELAY_MS)
    await first.user.click(screen.getByRole('button', { name: CONTINUE_LABEL }))

    // then
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()
    expect(first.persistence.needsProfileSetup).toBe(true)
    expect(storedFlags(first.adapter)[WELCOME_SEEN_FLAG]).toBe(true)

    // when
    await first.user.click(screen.getByRole('button', { name: 'Done' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(first.persistence.needsProfileSetup).toBe(false)
    expect(first.adapter.read(STORAGE_KEY)).toMatchObject({ ok: true })

    // when
    cleanup()
    await setup({ adapter: first.adapter, initialRoute: '/', fakeTime: true })

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'About you' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /This is important!/ })).not.toBeInTheDocument()
  })

  test('completes fresh setup through Back and persists it', async () => {
    // given
    const { user, adapter, persistence } = await setup({
      emptyStorage: true,
      initialRoute: '/',
      fakeTime: true,
    })
    await acknowledgeWelcome(user)
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(persistence.needsProfileSetup).toBe(false)
    expect(adapter.read(STORAGE_KEY)).toMatchObject({ ok: true })
  })

  test('redirects to the disclaimer then setup after confirming a corrupt-data reset', async () => {
    // given
    const { user } = await setup({ corrupt: true, initialRoute: '/', fakeTime: true })
    expect(screen.getByText('Saved data needs attention')).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Overwrite with defaults' }))

    // then
    expect(await screen.findByRole('heading', { name: /This is important!/ })).toBeInTheDocument()

    // when
    await vi.advanceTimersByTimeAsync(CONTINUE_DELAY_MS)
    await user.click(screen.getByRole('button', { name: CONTINUE_LABEL }))

    // then
    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Done' }))

    // then
    expect(await screen.findByText('Current Status (Estimated)')).toBeInTheDocument()
  })

  test('defaults alarms off and disables the switch when notifications are unsupported', async () => {
    // given
    vi.stubGlobal('Notification', undefined)

    // when
    await setup()

    // then
    const toggle = screen.getByRole('checkbox', { name: 'Alarms' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toBeDisabled()
    expect(screen.getByText('Notifications are not supported in this browser.')).toBeInTheDocument()
  })

  test('enables alarms immediately when permission is already granted', async () => {
    // given
    stubNotificationPermission('granted')
    const { user, adapter } = await setup()
    const toggle = screen.getByRole('checkbox', { name: 'Alarms' })
    expect(toggle).toBeEnabled()

    // when
    await user.click(toggle)

    // then
    await waitFor(() => expect(storedPrefs(adapter).alarms).toBe(true))
    expect(toggle).toBeChecked()
    expect(screen.getByText(/Alarms are on\./)).toBeInTheDocument()
  })

  test('requests permission from the toggle gesture and persists a grant', async () => {
    // given
    const { requestPermission } = stubNotificationPermission('default', 'granted')
    const { user, adapter } = await setup()

    // when
    await user.click(screen.getByRole('checkbox', { name: 'Alarms' }))

    // then
    expect(requestPermission).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(storedPrefs(adapter).alarms).toBe(true))
  })

  test('keeps alarms off when the permission prompt is denied', async () => {
    // given
    stubNotificationPermission('default', 'denied')
    const { user, adapter } = await setup()

    // when
    await user.click(screen.getByRole('checkbox', { name: 'Alarms' }))

    // then
    await waitFor(() =>
      expect(
        screen.getByText('Notifications are blocked in your browser settings.'),
      ).toBeInTheDocument(),
    )
    expect(storedPrefs(adapter).alarms).toBe(false)
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).toBeDisabled()
  })

  test('keeps alarms off when the permission prompt is dismissed', async () => {
    // given
    stubNotificationPermission('default', 'default')
    const { user, adapter } = await setup()

    // when
    await user.click(screen.getByRole('checkbox', { name: 'Alarms' }))

    // then
    await waitFor(() =>
      expect(
        screen.getByText(
          'Notifications are best-effort while the app is open. Enabling alarms will ask for permission.',
        ),
      ).toBeInTheDocument(),
    )
    expect(storedPrefs(adapter).alarms).toBe(false)
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).toBeEnabled()
  })

  test('disables the switch and explains blocked notifications', async () => {
    // given
    stubNotificationPermission('denied')

    // when
    await setup()

    // then
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).toBeDisabled()
    expect(
      screen.getByText('Notifications are blocked in your browser settings.'),
    ).toBeInTheDocument()
  })

  test('surfaces revoked permission when alarms were previously enabled', async () => {
    // given
    stubNotificationPermission('denied')
    const data = makeDomainData({ prefs: { alarms: true } })

    // when
    await setup({ data })

    // then
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).toBeDisabled()
    expect(
      screen.getByText('Alarms are on, but notifications are blocked in your browser settings.'),
    ).toBeInTheDocument()
  })

  test('explains when previously enabled alarms need permission again', async () => {
    // given
    stubNotificationPermission('default')
    const data = makeDomainData({ prefs: { alarms: true } })

    // when
    await setup({ data })

    // then
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).not.toBeChecked()
    expect(
      screen.getByText(
        'Alarms are on, but notifications require permission. Turn Alarms off and on to grant permission.',
      ),
    ).toBeInTheDocument()
  })

  test('shows active status and pending alarm times when granted', async () => {
    // given
    stubNotificationPermission('granted')
    const drink = makeDrink({ name: 'Beer', bac: 0.02, origBac: 0.02, time: TEST_NOW })
    const data = makeDomainData({
      drinks: [drink],
      bac: 0.02,
      prefs: { alarms: true, limit: 0.018 },
    })

    // when
    await setup({ data })

    // then
    expect(screen.getByRole('checkbox', { name: 'Alarms' })).toBeChecked()
    expect(screen.getByText(/Alarms are on\./)).toBeInTheDocument()
    expect(screen.getByText(/Next: limit at .*, zero at/)).toBeInTheDocument()
  })
})
