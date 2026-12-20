import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from '../App.vue'
import { WELCOME_SEEN_FLAG } from '../domain/flags'
import { createMemoryStorageAdapter } from '../persistence/adapter'
import { createEnvelope } from '../persistence/snapshot'
import { STORAGE_KEY, type DomainData } from '../persistence/types'
import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import { useDomainStore } from '../stores/domain'
import { initializePersistence } from '../stores/persistence'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'

function localTimeText(epochMilliseconds: number): string {
  const zoned = Temporal.Instant.fromEpochMilliseconds(epochMilliseconds).toZonedDateTimeISO(
    Temporal.Now.timeZoneId(),
  )
  return `${String(zoned.hour).padStart(2, '0')}:${String(zoned.minute).padStart(2, '0')}`
}

async function setup({
  data = makeDomainData({ now: TEST_NOW }),
  initialRoute = '/drinks/new',
  now = TEST_NOW,
  fakeTime = true,
}: {
  data?: DomainData
  initialRoute?: string
  now?: number
  fakeTime?: boolean
} = {}) {
  if (fakeTime) {
    vi.useFakeTimers({ now })
  }
  const user = userEvent.setup(fakeTime ? { advanceTimers: vi.advanceTimersByTime } : undefined)
  const pinia = createPinia()
  const adapter = createMemoryStorageAdapter({
    [STORAGE_KEY]: JSON.stringify(createEnvelope(data)),
  })

  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(now),
    requestPersistentStorage: async () => false,
  })

  const router = createAppRouter(createMemoryHistory())
  await router.push(initialRoute)
  await router.isReady()

  render(App, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, router, adapter, pinia }
}

function nameInput() {
  return screen.getByRole('textbox', { name: 'Name' })
}

function abvInput() {
  return screen.getByRole('textbox', { name: 'A.B.V.' })
}

function volumeInput() {
  return screen.getByRole('textbox', { name: 'Volume' })
}

function timeInput() {
  return screen.getByLabelText('Time')
}

afterEach(() => {
  vi.useRealTimers()
})

describe('CustomDrinkView', () => {
  test('logs a trimmed drink and favorite, persists, and navigates home', async () => {
    // given
    const { user, router, adapter, pinia } = await setup()
    const domain = useDomainStore(pinia)

    // when
    await user.type(nameInput(), '  Test Beer  ')
    await user.type(abvInput(), '5')
    await user.type(volumeInput(), '16')
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.state.drinks).toHaveLength(1)
    expect(domain.state.drinks[0]).toMatchObject({
      name: 'Test Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
      time: TEST_NOW,
    })
    expect(domain.favDrinks.find((favorite) => favorite.name === 'Test Beer')).toMatchObject({
      count: 1,
      lastTime: TEST_NOW,
      updated: TEST_NOW,
    })

    const stored = adapter.read(STORAGE_KEY)
    expect(stored.ok).toBe(true)
    if (!stored.ok || stored.value === null) {
      throw new Error('Expected the logged drink to be persisted')
    }
    const envelope = JSON.parse(stored.value)
    expect(envelope.state.drinks[0]).toMatchObject({ name: 'Test Beer' })
    expect(
      envelope.favDrinks.find((favorite: { name: string }) => favorite.name === 'Test Beer'),
    ).toMatchObject({ count: 1 })
  })

  test('cancel leaves domain state untouched and returns to the previous route', async () => {
    // given
    const data = makeDomainData({
      now: TEST_NOW,
      drinks: [makeDrink({ name: 'Existing', time: TEST_NOW - 60_000 })],
      bac: 0.02,
    })
    const { user, router, pinia } = await setup({ data })
    const domain = useDomainStore(pinia)
    const before = domain.snapshot()

    // when
    await user.type(nameInput(), 'Discarded')
    await user.type(abvInput(), '40')
    await user.type(volumeInput(), '1.5')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.state).toEqual(before.state)
    expect(domain.favDrinks).toEqual(before.favDrinks)
  })

  test('bottom-navigation Back leaves domain state untouched and returns home', async () => {
    // given
    const { user, router, pinia } = await setup()
    const domain = useDomainStore(pinia)
    const before = domain.snapshot()

    // when
    await user.type(nameInput(), 'Discarded')
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.state).toEqual(before.state)
    expect(domain.favDrinks).toEqual(before.favDrinks)
  })

  test('falls back to home when there is no previous route', async () => {
    // given
    const { user, router } = await setup()
    await router.replace('/drinks/new')

    // when
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
  })
})

describe('main screen custom drink entry points', () => {
  test('Add opens favorites, and Custom drink opens a blank custom drink form', async () => {
    // given
    const data = {
      ...makeDomainData({ now: TEST_NOW }),
      flags: { [WELCOME_SEEN_FLAG]: true, 'favDrinks-suggestImport': true },
    }
    const { user, router } = await setup({ data, initialRoute: '/' })

    // when
    await user.click(screen.getByRole('button', { name: 'Add' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/favorites'))

    // when
    await user.click(screen.getByRole('button', { name: 'Custom drink' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/drinks/new'))
    expect(nameInput()).toHaveValue('')
    expect(abvInput()).toHaveValue('')
    expect(volumeInput()).toHaveValue('')
    expect(timeInput()).toHaveValue(localTimeText(TEST_NOW))
    await waitFor(() => expect(nameInput()).toHaveFocus())
  })

  test('Add again pre-fills the selected drink and creates a new drink on submit', async () => {
    // given
    const original = makeDrink({
      name: 'Wine',
      abv: 12,
      vol: 150,
      units: 'ml',
      bac: 0.03,
      origBac: 0.03,
      time: TEST_NOW - 600_000,
    })
    const { user, router, pinia } = await setup({
      data: makeDomainData({ now: TEST_NOW, drinks: [original], bac: 0.03 }),
      initialRoute: '/',
    })
    const domain = useDomainStore(pinia)

    // when
    await user.click(screen.getByRole('button', { name: 'Actions for Wine' }))

    // then
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    // when
    await user.click(screen.getByRole('menuitem', { name: 'Add again' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/drinks/new'))
    expect(nameInput()).toHaveValue('Wine')
    expect(abvInput()).toHaveValue('12')
    expect(volumeInput()).toHaveValue('150')
    expect(screen.getByRole('button', { name: 'ml' })).toHaveClass('v-btn--active')
    expect(timeInput()).toHaveValue(localTimeText(TEST_NOW))
    await waitFor(() => expect(volumeInput()).toHaveFocus())

    // when
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.state.drinks).toHaveLength(2)
    expect(domain.state.drinks.find((drink) => drink.time === original.time)).toMatchObject({
      name: 'Wine',
      abv: 12,
      vol: 150,
      units: 'ml',
      origBac: original.origBac,
    })
    expect(domain.state.drinks.find((drink) => drink.time === TEST_NOW)).toMatchObject({
      name: 'Wine',
      abv: 12,
      vol: 150,
      units: 'ml',
    })
    expect(screen.getAllByText('Wine')).toHaveLength(2)
  })

  test('Add again from a drink with a menu keeps Edit disabled', async () => {
    // given
    const now = TEST_NOW
    const { user } = await setup({
      data: makeDomainData({
        now,
        drinks: [makeDrink({ name: 'Beer', time: now - 60_000 })],
        bac: 0.02,
      }),
      initialRoute: '/',
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Actions for Beer' }))
    const menu = await screen.findByRole('menu', { name: 'Drink actions' })

    // then
    expect(within(menu).getByRole('menuitem', { name: 'Add again' })).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Edit' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })
})
