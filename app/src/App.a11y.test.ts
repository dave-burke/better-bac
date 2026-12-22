import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { axe } from 'vitest-axe'
import 'vitest-axe/extend-expect'

import App from './App.vue'
import { createMemoryStorageAdapter } from './persistence/adapter'
import { createEnvelope } from './persistence/snapshot'
import { STORAGE_KEY, type DomainData } from './persistence/types'
import { createAppVuetify } from './plugins/vuetify'
import { createAppRouter } from './router'
import { initializePersistence } from './stores/persistence'
import { makeDomainData, makeDrink } from './test/fixtures'

const NOW = 1_705_320_000_000

function populatedData(): DomainData {
  const data = makeDomainData({
    now: NOW,
    bac: 0.09,
    drinks: [
      makeDrink({
        name: 'A very long drink name that should wrap cleanly on narrow screens',
        bac: 0.04,
        origBac: 0.05,
        time: NOW - 30 * 60_000,
      }),
      makeDrink({
        name: 'Wine',
        abv: 12,
        vol: 5,
        bac: 0.03,
        origBac: 0.03,
        time: NOW - 2 * 3_600_000,
      }),
      makeDrink({
        name: 'Old beer',
        bac: 0,
        origBac: 0.02,
        time: NOW - 8 * 3_600_000,
      }),
    ],
    prefs: { limit: 0.08 },
  })
  data.favDrinks = [
    { name: 'Beer', abv: 5, vol: 16, units: 'oz', count: 2, lastTime: NOW, updated: NOW },
    { name: 'Wine', abv: 12, vol: 5, units: 'oz', count: 1, lastTime: NOW, updated: NOW },
  ]
  return data
}

async function renderRoute(route: string, data: DomainData = populatedData()) {
  const pinia = createPinia()
  const adapter = createMemoryStorageAdapter({
    [STORAGE_KEY]: JSON.stringify(createEnvelope(data)),
  })
  initializePersistence(pinia, {
    adapter,
    clock: () => Temporal.Instant.fromEpochMilliseconds(NOW),
    requestPersistentStorage: async () => false,
  })

  const router = createAppRouter(createMemoryHistory())
  await router.push(route)
  await router.isReady()

  const view = render(App, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })
  return { ...view, router }
}

describe('accessibility smoke checks', () => {
  for (const route of [
    '/',
    '/drinks/new',
    '/drinks/0/edit',
    '/favorites',
    '/graph',
    '/prefs',
    '/help',
    '/help/calculations',
    '/about',
    '/does-not-exist',
  ]) {
    test(`has no axe violations on ${route}`, async () => {
      // given / when
      const { container } = await renderRoute(route)

      // then
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
      expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0)
      expect(screen.getByRole('main')).toBeInTheDocument()
      expect(screen.getByRole('banner')).toBeInTheDocument()
      expect(await axe(container)).toHaveNoViolations()
    })
  }

  test('has no axe violations on the welcome route', async () => {
    // given
    const data = makeDomainData({ now: NOW, flags: {} })

    // when
    const { container } = await renderRoute('/welcome', data)

    // then
    expect(await axe(container)).toHaveNoViolations()
  })

  test('exposes an accessible clear-drinks dialog and dismisses it', async () => {
    // given
    const user = userEvent.setup()
    await renderRoute('/')
    const menuButton = screen.getByRole('button', { name: 'More options' })

    // when
    await user.click(menuButton)
    await user.click(await screen.findByRole('menuitem', { name: 'Clear all drinks' }))
    const dialog = await screen.findByRole('dialog')

    // then
    expect(dialog).toHaveAttribute('aria-labelledby', 'clear-drinks-title')
    expect(await axe(document.body)).toHaveNoViolations()

    // when
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    // then
    await waitFor(() =>
      expect(
        screen.getByText('Are you sure you want to clear all your drink history?'),
      ).not.toBeVisible(),
    )
  })

  test('has no axe violations on the persistence recovery screen', async () => {
    // given
    const pinia = createPinia()
    initializePersistence(pinia, {
      adapter: createMemoryStorageAdapter({
        [STORAGE_KEY]: '{not valid json',
      }),
      clock: () => Temporal.Instant.fromEpochMilliseconds(NOW),
      requestPersistentStorage: async () => false,
    })
    const router = createAppRouter(createMemoryHistory())
    await router.push('/')
    await router.isReady()

    // when
    const { container } = render(App, {
      global: { plugins: [pinia, createAppVuetify(), router] },
    })

    // then
    expect(await axe(container)).toHaveNoViolations()
  })
})
