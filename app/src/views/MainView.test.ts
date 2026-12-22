import { render, screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { VApp } from 'vuetify/components'

import { REFRESH_INTERVAL_MS } from '../composables/useBacRefresh'
import { formatDateTime } from '../domain/formatting'
import { createMemoryStorageAdapter } from '../persistence/adapter'
import { createEnvelope } from '../persistence/snapshot'
import { STORAGE_KEY, type DomainData } from '../persistence/types'
import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import { initializePersistence } from '../stores/persistence'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'
import MainView from './MainView.vue'

const MainViewHarness = defineComponent({
  setup: () => () => h(VApp, null, { default: () => h(MainView) }),
})

async function setup({
  data = makeDomainData(),
  now = Temporal.Now.instant().epochMilliseconds,
  fakeTime = false,
  seedStorage = true,
}: {
  data?: DomainData
  now?: number
  fakeTime?: boolean
  seedStorage?: boolean
} = {}) {
  if (fakeTime) {
    vi.useFakeTimers({ now })
  }
  const user = userEvent.setup(fakeTime ? { advanceTimers: vi.advanceTimersByTime } : undefined)
  const pinia = createPinia()
  const adapter = createMemoryStorageAdapter(
    seedStorage ? { [STORAGE_KEY]: JSON.stringify(createEnvelope(data)) } : {},
  )

  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(now),
    requestPersistentStorage: async () => false,
  })

  const router = createAppRouter(createMemoryHistory())
  await router.push('/')
  await router.isReady()

  render(MainViewHarness, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, adapter, pinia, router }
}

function storedDrinks(adapter: ReturnType<typeof createMemoryStorageAdapter>) {
  const stored = adapter.read(STORAGE_KEY)
  expect(stored.ok).toBe(true)
  if (!stored.ok || !stored.value) {
    return []
  }
  return JSON.parse(stored.value).state.drinks
}

afterEach(() => {
  vi.useRealTimers()
})

describe('MainView', () => {
  test('shows current estimated BAC and time estimates, including the at-limit state', async () => {
    // given
    const now = TEST_NOW
    const data = makeDomainData({
      now,
      drinks: [makeDrink({ name: 'Beer', bac: 0.03, origBac: 0.03, time: now - 600_000 })],
      bac: 0.03,
      prefs: { limit: 0.03 },
    })

    // when
    await setup({ data, now, fakeTime: true })

    // then
    expect(screen.getByText('Current Status (Estimated)')).toBeInTheDocument()
    expect(screen.getByText('0.03')).toBeInTheDocument()
    expect(screen.getByText('Time to limit')).toBeInTheDocument()
    expect(screen.getByText('0h0m')).toBeInTheDocument()
    expect(screen.getByText('Time to zero')).toBeInTheDocument()
    expect(screen.getByText('2h0m')).toBeInTheDocument()
    expect(screen.getByText('At or above your limit')).toBeInTheDocument()
  })

  test('renders drinks in labeled groups, formatted drink details, and omits time left for history', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const fresh = makeDrink({
      name: 'Fresh Beer',
      bac: 0.02,
      origBac: 0.02,
      bacWhenAdded: 0.01,
      time: now - 10 * 60_000,
    })
    const processing = makeDrink({
      name: 'Processing Wine',
      abv: 12,
      vol: 5,
      bac: 0.01,
      origBac: 0.03,
      bacWhenAdded: 0,
      time: now - 60 * 60_000,
    })
    const finished = makeDrink({
      name: 'Old Whiskey',
      abv: 40,
      vol: 1.5,
      bac: 0,
      origBac: 0.04,
      bacWhenAdded: 0.02,
      time: now - 3 * 60 * 60_000,
    })
    const data = makeDomainData({ now, drinks: [fresh, processing, finished], bac: 0.03 })

    // when
    await setup({ data, now })

    // then
    const active = within(screen.getByRole('list', { name: 'In your system' }))
    expect(active.getByText('Fresh Beer')).toBeInTheDocument()
    expect(active.getByText('Processing Wine')).toBeInTheDocument()
    const out = within(screen.getByRole('list', { name: 'Out of your system' }))
    expect(out.getByText('Old Whiskey')).toBeInTheDocument()

    expect(screen.getByText('Fresh Beer')).toBeInTheDocument()
    expect(screen.getByText('16oz / 5% / 0.02')).toBeInTheDocument()
    expect(
      screen.getByText(formatDateTime(Temporal.Instant.fromEpochMilliseconds(fresh.time))),
    ).toBeInTheDocument()
    expect(screen.getByText('BAC change when added: 0.01->0.03')).toBeInTheDocument()
    expect(screen.getByText('Time left in your system: 2h0m')).toBeInTheDocument()

    expect(screen.getByText('Processing Wine')).toBeInTheDocument()
    expect(screen.getByText('5oz / 12% / 0.03')).toBeInTheDocument()
    expect(screen.getByText('Time left in your system: 0h40m')).toBeInTheDocument()

    const finishedRow = screen.getByText('Old Whiskey').closest('.v-list-item')
    expect(finishedRow).not.toBeNull()
    expect(
      within(finishedRow as HTMLElement).queryByText(/Time left in your system/),
    ).not.toBeInTheDocument()
  })

  test('deletes from the per-drink menu and restores the drink with Undo', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const drinks = [
      makeDrink({ name: 'Fresh Beer', bac: 0.02, origBac: 0.02, time: now - 600_000 }),
      makeDrink({
        name: 'Processing Wine',
        bac: 0.01,
        origBac: 0.03,
        time: now - 3_600_000,
      }),
      makeDrink({
        name: 'Old Whiskey',
        bac: 0,
        origBac: 0.04,
        time: now - 10_800_000,
      }),
    ]
    const { user, adapter } = await setup({
      data: makeDomainData({ now, drinks, bac: 0.03 }),
      now,
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Actions for Processing Wine' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'Add again' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('menuitem', { name: 'Edit' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )

    // when
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    await nextTick()

    // then
    expect(screen.queryByText('Processing Wine', { exact: true })).not.toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'In your system' })).toBeInTheDocument()
    expect(storedDrinks(adapter).map((drink: { name: string }) => drink.name)).toEqual([
      'Fresh Beer',
      'Old Whiskey',
    ])

    // when
    await user.click(await screen.findByRole('button', { name: 'Undo' }))

    // then
    expect(screen.getByText('Processing Wine')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'In your system' })).toBeInTheDocument()
    expect(storedDrinks(adapter).map((drink: { name: string }) => drink.name)).toEqual([
      'Fresh Beer',
      'Processing Wine',
      'Old Whiskey',
    ])
  })

  test('deletes, restores, and re-adds a drink that is out of the system', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const drinks = [
      makeDrink({ name: 'Fresh Beer', bac: 0.02, origBac: 0.02, time: now - 600_000 }),
      makeDrink({ name: 'Old Whiskey', bac: 0, origBac: 0.04, time: now - 10_800_000 }),
    ]
    const { user, adapter, router } = await setup({
      data: makeDomainData({ now, drinks, bac: 0.02 }),
      now,
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Actions for Old Whiskey' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

    // then
    expect(screen.queryByText('Old Whiskey')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Out of your system' })).not.toBeInTheDocument()
    expect(screen.getByText('Fresh Beer')).toBeInTheDocument()

    // when
    await user.click(await screen.findByRole('button', { name: 'Undo' }))

    // then
    const out = within(screen.getByRole('list', { name: 'Out of your system' }))
    expect(out.getByText('Old Whiskey')).toBeInTheDocument()
    expect(storedDrinks(adapter).map((drink: { name: string }) => drink.name)).toEqual([
      'Fresh Beer',
      'Old Whiskey',
    ])

    // when
    await user.click(screen.getByRole('button', { name: 'Actions for Old Whiskey' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Add again' }))

    // then
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/drinks/new'))
  })

  test('moves a drink out of the system once its BAC reaches zero', async () => {
    // given
    const data = makeDomainData({
      now: TEST_NOW,
      drinks: [makeDrink({ name: 'Beer', bac: 0.0001, origBac: 0.02, time: TEST_NOW - 600_000 })],
      bac: 0.0001,
    })
    await setup({ data, now: TEST_NOW, fakeTime: true })
    expect(screen.getByRole('list', { name: 'In your system' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Out of your system' })).not.toBeInTheDocument()

    // when
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS)
    await nextTick()

    // then
    const out = within(screen.getByRole('list', { name: 'Out of your system' }))
    expect(out.getByText('Beer')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'In your system' })).not.toBeInTheDocument()
  })

  test('prunes expired history on startup while preserving active drinks', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [
        makeDrink({ name: 'Active', bac: 0.02, origBac: 0.02, time: now - 3_600_000 }),
        makeDrink({ name: 'Recent', bac: 0, origBac: 0.02, time: now - 86_400_000 }),
        makeDrink({
          name: 'Expired',
          bac: 0,
          origBac: 0.02,
          time: now - 8 * 86_400_000,
        }),
      ],
      bac: 0.02,
      prefs: { historyMaxDays: 7, historyMaxLength: 30 },
    })

    // when
    await setup({ data, now })
    await nextTick()

    // then
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Recent')).toBeInTheDocument()
    expect(screen.queryByText('Expired')).not.toBeInTheDocument()
  })

  test('prunes excess history on startup while preserving active drinks', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [
        makeDrink({ name: 'Active', bac: 0.02, origBac: 0.02, time: now - 3_600_000 }),
        makeDrink({ name: 'Newest history', bac: 0, origBac: 0.02, time: now - 86_400_000 }),
        makeDrink({
          name: 'Excess history',
          bac: 0,
          origBac: 0.02,
          time: now - 2 * 86_400_000,
        }),
      ],
      bac: 0.02,
      prefs: { historyMaxDays: 7, historyMaxLength: 1 },
    })

    // when
    await setup({ data, now })
    await nextTick()

    // then
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Newest history')).toBeInTheDocument()
    expect(screen.queryByText('Excess history')).not.toBeInTheDocument()
  })

  test('updates BAC on the 30-second refresh interval', async () => {
    // given
    const data = makeDomainData({
      now: TEST_NOW,
      drinks: [makeDrink({ name: 'Beer', bac: 0.02, origBac: 0.02, time: TEST_NOW - 3_600_000 })],
      bac: 0.02,
    })
    await setup({ data, now: TEST_NOW, fakeTime: true })
    expect(screen.getByText('0.02')).toBeInTheDocument()

    // when
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS)
    await nextTick()

    // then
    expect(screen.getByText('0.0199')).toBeInTheDocument()
  })

  test('does not write to storage while already sober', async () => {
    // given
    const { adapter } = await setup({
      now: TEST_NOW,
      fakeTime: true,
      seedStorage: false,
    })
    expect(adapter.writeCount).toBe(0)

    // when
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS * 3)

    // then
    expect(adapter.writeCount).toBe(0)
  })
})
