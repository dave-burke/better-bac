import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from '../App.vue'
import { createMemoryStorageAdapter } from '../persistence/adapter'
import { createEnvelope } from '../persistence/snapshot'
import { STORAGE_KEY } from '../persistence/types'
import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import { useDomainStore } from '../stores/domain'
import { initializePersistence } from '../stores/persistence'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'

const HOUR = 3_600_000
const recent = makeDrink({ name: 'Beer', time: TEST_NOW - HOUR + 12_345 })
const old = makeDrink({ name: 'Wine', abv: 12, vol: 150, units: 'ml', time: TEST_NOW - 72 * HOUR })

function localDateTime(epochMilliseconds: number): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(epochMilliseconds)
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .toPlainDateTime()
}

async function setup(route = '/') {
  vi.useFakeTimers({ now: TEST_NOW })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const pinia = createPinia()
  const data = makeDomainData({ drinks: [recent, old], bac: 0.02 })
  data.favDrinks = [{ name: 'Wine', abv: 12, vol: 150, units: 'ml', count: 3, lastTime: TEST_NOW }]
  const adapter = createMemoryStorageAdapter({
    [STORAGE_KEY]: JSON.stringify(createEnvelope(data)),
  })
  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(TEST_NOW),
    requestPersistentStorage: async () => false,
  })

  const router = createAppRouter(createMemoryHistory())
  await router.push(route)
  await router.isReady()
  render(App, { global: { plugins: [pinia, createAppVuetify(), router] } })

  const domain = useDomainStore(pinia)
  return {
    user,
    router,
    domain,
    async openEdit(name: string) {
      await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))
      await screen.findByRole('heading', { name: 'Edit drink' })
    },
    storedDrinks() {
      const stored = adapter.read(STORAGE_KEY)
      if (!stored.ok || stored.value === null) {
        throw new Error('Expected persisted data')
      }
      return JSON.parse(stored.value).state.drinks
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('EditDrinkView', () => {
  test('pre-fills an old drink and saves it in place without touching favorites', async () => {
    // given
    const { user, router, domain, openEdit, storedDrinks } = await setup()
    const favorites = domain.snapshot().favDrinks
    await openEdit('Wine')
    const local = localDateTime(old.time)
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Wine')
    expect(screen.getByRole('textbox', { name: 'A.B.V.' })).toHaveValue('12')
    expect(screen.getByRole('textbox', { name: 'Volume' })).toHaveValue('150')
    expect(screen.getByRole('button', { name: 'ml' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Date')).toHaveValue(local.toPlainDate().toString())
    expect(screen.getByLabelText('Time')).toHaveValue(
      local.toPlainTime().toString({ smallestUnit: 'minute' }),
    )

    // when
    await user.clear(screen.getByRole('textbox', { name: 'Name' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Port')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.state.drinks).toHaveLength(2)
    expect(domain.state.drinks[1]).toMatchObject({ name: 'Port', time: old.time })
    expect(storedDrinks()[1]).toMatchObject({ name: 'Port', time: old.time })
    expect(domain.favDrinks).toEqual(favorites)
  })

  test('moves a drink when its date and time change', async () => {
    // given
    const { user, router, domain, openEdit } = await setup()
    await openEdit('Wine')
    const moved = localDateTime(TEST_NOW).subtract({ minutes: 30 })

    // when
    await fireEvent.update(screen.getByLabelText('Date'), moved.toPlainDate().toString())
    await fireEvent.update(
      screen.getByLabelText('Time'),
      moved.toPlainTime().toString({ smallestUnit: 'minute' }),
    )
    await user.click(screen.getByRole('button', { name: 'Save' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.state.drinks.map((drink) => drink.name)).toEqual(['Wine', 'Beer'])
  })

  test.each(['Cancel', 'Back'])('%s changes nothing', async (action) => {
    // given
    const { user, router, domain, openEdit } = await setup()
    await openEdit('Beer')
    const before = domain.snapshot()

    // when
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Discarded')
    await user.click(screen.getByRole('button', { name: action }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.snapshot()).toEqual(before)
  })

  test('redirects home when the drink does not exist', async () => {
    // given / when
    const { router } = await setup('/drinks/2/edit')

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
  })
})
