import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia, type Pinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from '../App.vue'
import { OFFICIAL_DRINKS_URL } from '../domain/favorites'
import { WELCOME_SEEN_FLAG } from '../domain/flags'
import type { FavoriteDrink, Prefs } from '../domain/types'
import { createMemoryStorageAdapter } from '../persistence/adapter'
import { createEnvelope } from '../persistence/snapshot'
import { STORAGE_KEY, type DomainData } from '../persistence/types'
import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import { useDomainStore } from '../stores/domain'
import { useDrinkTemplateStore } from '../stores/drinkTemplate'
import { initializePersistence } from '../stores/persistence'
import { makeDomainData, TEST_NOW } from '../test/fixtures'

const SUGGEST_FLAG = 'favDrinks-suggestImport'
const REMIND_FLAG = 'favDrinks-remindImport'

function makeFavorite(overrides: Partial<FavoriteDrink> = {}): FavoriteDrink {
  return {
    name: 'House Lager',
    abv: 5,
    vol: 16,
    units: 'oz',
    count: 2,
    lastTime: TEST_NOW - 1_000,
    updated: TEST_NOW - 2_000,
    ...overrides,
  }
}

function makeFavoritesData({
  favorites = [],
  flags = { [SUGGEST_FLAG]: true },
  prefs = {},
  now = TEST_NOW,
}: {
  favorites?: FavoriteDrink[]
  flags?: Record<string, boolean>
  prefs?: Partial<Prefs>
  now?: number
} = {}): DomainData {
  return {
    ...makeDomainData({ now, prefs }),
    favDrinks: favorites,
    flags: { [WELCOME_SEEN_FLAG]: true, ...flags },
  }
}

function makeFeed(data: unknown[], overrides: Record<string, unknown> = {}) {
  return {
    version: '1.0',
    updated: TEST_NOW,
    data,
    ...overrides,
  }
}

function makeImported(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Imported Pale Ale',
    abv: 5.5,
    vol: 12,
    units: 'oz',
    updated: TEST_NOW - 500,
    ...overrides,
  }
}

function feedResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  } as Response
}

function stubFetch(implementation: (url: string) => Promise<Response>) {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(implementation)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function renderApp(pinia: Pinia, initialRoute = '/favorites') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(initialRoute)
  await router.isReady()

  const result = render(App, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { router, ...result }
}

async function setup({
  data = makeFavoritesData(),
  initialRoute = '/favorites',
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

  const { router, unmount } = await renderApp(pinia, initialRoute)
  return { user, router, adapter, pinia, unmount }
}

async function openAppMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'More options' }))
}

function storedFavorites(adapter: ReturnType<typeof createMemoryStorageAdapter>) {
  const stored = adapter.read(STORAGE_KEY)
  expect(stored.ok).toBe(true)
  if (!stored.ok || stored.value === null) {
    return []
  }
  return JSON.parse(stored.value).favDrinks as FavoriteDrink[]
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('FavoritesView', () => {
  test('renders saved drinks sorted case-insensitively and filters them with search', async () => {
    // given
    const favorites = [
      makeFavorite({ name: 'beta' }),
      makeFavorite({ name: 'Alpha' }),
      makeFavorite({ name: 'cherry' }),
    ]
    const { user } = await setup({ data: makeFavoritesData({ favorites }) })

    // then
    expect(screen.getByRole('heading', { name: 'Favorite drinks', level: 2 })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Saved drinks' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(items[0]!).getByText('Alpha')).toBeInTheDocument()
    expect(within(items[1]!).getByText('beta')).toBeInTheDocument()
    expect(within(items[2]!).getByText('cherry')).toBeInTheDocument()
    expect(within(items[0]!).getByText('5%')).toBeInTheDocument()

    // when
    const search = screen.getByRole('textbox', { name: 'Search drinks' })
    await user.type(search, 'ALP')

    // then
    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.queryByText('beta')).not.toBeInTheDocument()
    expect(screen.getByTestId('search-status')).toHaveTextContent('1 of 3 saved drinks')

    // when
    await user.clear(search)

    // then
    expect(screen.getByText('beta')).toBeInTheDocument()

    // when
    await user.type(search, 'no such drink')

    // then
    expect(screen.getByText('No drinks found')).toBeInTheDocument()
    expect(screen.getByTestId('search-status')).toHaveTextContent(
      'No saved drinks match your search.',
    )
    expect(screen.getByRole('link', { name: 'Beer Advocate' })).toHaveAttribute(
      'href',
      'https://www.beeradvocate.com/',
    )

    // when
    await user.click(screen.getByRole('button', { name: 'Clear search' }))

    // then
    expect(screen.getByText('cherry')).toBeInTheDocument()
  })

  test('shows guidance and the ABV link when there are no saved drinks', async () => {
    // given / when
    await setup({ data: makeFavoritesData({ favorites: [] }) })

    // then
    expect(screen.getByText('No saved drinks yet')).toBeInTheDocument()
    expect(screen.getByText('Update list', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByText('Custom drink', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Beer Advocate' })).toHaveAttribute(
      'href',
      'https://www.beeradvocate.com/',
    )
  })

  test('tapping a favorite pre-fills the custom drink form and cancel returns home', async () => {
    // given
    const favorite = makeFavorite({
      name: 'My Beer',
      abv: 6,
      vol: 12,
      units: 'ml',
    })
    const { user, router } = await setup({
      data: makeFavoritesData({ favorites: [favorite] }),
    })

    // when
    await user.click(screen.getByText('My Beer'))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/drinks/new'))
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('My Beer')
    expect(screen.getByRole('textbox', { name: 'A.B.V.' })).toHaveValue('6')
    expect(screen.getByRole('textbox', { name: 'Volume' })).toHaveValue('12')
    expect(screen.getByRole('button', { name: 'ml' })).toHaveClass('v-btn--active')

    // when
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
  })

  test('Custom drink clears any pending template and opens a blank form', async () => {
    // given
    const { user, router, pinia } = await setup({
      data: makeFavoritesData({ favorites: [makeFavorite()] }),
    })
    useDrinkTemplateStore(pinia).setTemplate({
      name: 'Stale',
      abv: 9,
      vol: 9,
      units: 'oz',
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Custom drink' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/drinks/new'))
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('')
    expect(screen.getByRole('textbox', { name: 'A.B.V.' })).toHaveValue('')
    expect(screen.getByRole('textbox', { name: 'Volume' })).toHaveValue('')
  })

  test('Back returns to the previous route without changing favorites', async () => {
    // given
    const data = makeFavoritesData({ favorites: [makeFavorite()] })
    const { user, router, pinia } = await setup({ data })
    const domain = useDomainStore(pinia)
    const before = domain.snapshot()

    // when
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.path).toBe('/'))
    expect(domain.favDrinks).toEqual(before.favDrinks)
  })

  test('deleting a favorite persists immediately and Undo restores it', async () => {
    // given
    const favorites = [makeFavorite({ name: 'Delete Me' }), makeFavorite({ name: 'Keep Me' })]
    const { user, adapter } = await setup({ data: makeFavoritesData({ favorites }) })

    // when
    await user.click(screen.getByRole('button', { name: 'Delete Delete Me' }))

    // then
    expect(screen.queryByText('Delete Me')).not.toBeInTheDocument()
    expect(storedFavorites(adapter).map((favorite) => favorite.name)).toEqual(['Keep Me'])

    // when
    await user.click(await screen.findByRole('button', { name: 'Undo' }))

    // then
    expect(screen.getByText('Delete Me')).toBeInTheDocument()
    expect(storedFavorites(adapter).map((favorite) => favorite.name)).toEqual([
      'Delete Me',
      'Keep Me',
    ])
  })

  test('canceling clear saved drinks leaves favorites untouched', async () => {
    // given
    const favorites = [makeFavorite({ name: 'One' }), makeFavorite({ name: 'Two' })]
    const { user, adapter } = await setup({
      data: makeFavoritesData({ favorites }),
      fakeTime: false,
    })

    // when
    await openAppMenu(user)
    await user.click(await screen.findByRole('menuitem', { name: 'Clear saved drinks' }))

    // then
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText('Are you sure you want to clear all your saved drinks?'),
    ).toBeInTheDocument()

    // when
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    // then
    await waitFor(() =>
      expect(
        screen.queryByText('Are you sure you want to clear all your saved drinks?'),
      ).toBeNull(),
    )
    await waitFor(() => expect(document.querySelector('.v-dialog')).toBeNull())
    expect(storedFavorites(adapter)).toHaveLength(2)

    // when
    // Vuetify briefly locks an activator after its menu closes.
    await new Promise((resolve) => setTimeout(resolve, 60))
    await openAppMenu(user)

    // then
    expect(await screen.findByRole('menuitem', { name: 'Clear saved drinks' })).toBeInTheDocument()
  })

  test('confirming clear saved drinks empties and persists the list', async () => {
    // given
    const favorites = [makeFavorite({ name: 'One' }), makeFavorite({ name: 'Two' })]
    const { user, adapter } = await setup({
      data: makeFavoritesData({ favorites }),
      fakeTime: false,
    })

    // when
    await openAppMenu(user)
    await user.click(await screen.findByRole('menuitem', { name: 'Clear saved drinks' }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clear all' }),
    )

    // then
    expect(await screen.findByText('No saved drinks yet')).toBeInTheDocument()
    expect(storedFavorites(adapter)).toEqual([])
  })

  test('disables export and clear menu actions when there are no favorites', async () => {
    // given
    const { user } = await setup({
      data: makeFavoritesData({ favorites: [] }),
      fakeTime: false,
    })

    // when
    await openAppMenu(user)

    // then
    expect(await screen.findByRole('menuitem', { name: 'Export drinks' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('menuitem', { name: 'Clear saved drinks' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  test('registers favorite actions in the shared app menu', async () => {
    // given
    const { user } = await setup({ data: makeFavoritesData({ favorites: [makeFavorite()] }) })

    // when
    await openAppMenu(user)

    // then
    expect(
      await screen.findByRole('menuitem', { name: 'Import from web (official)' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Import from custom URL' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Import from file' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Export drinks' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Clear saved drinks' })).toBeInTheDocument()
  })
})

describe('FavoritesView imports', () => {
  test('imports new and updated drinks from the official feed, preserving serving details', async () => {
    // given
    const existing = makeFavorite({
      name: 'Existing Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
      count: 4,
      lastTime: 123,
      updated: 1,
    })
    const feed = makeFeed(
      [
        makeImported({ name: 'Existing Beer', abv: 6, vol: 12, units: 'ml', updated: 50 }),
        makeImported({ name: 'New Beer', abv: 7, vol: 12, units: 'oz', updated: 60 }),
      ],
      { updated: 100 },
    )
    const fetchMock = stubFetch(async () => feedResponse(feed))
    const { user, pinia, adapter } = await setup({
      data: makeFavoritesData({ favorites: [existing] }),
    })
    const domain = useDomainStore(pinia)

    // when
    await user.click(screen.getByRole('button', { name: 'Update list' }))

    // then
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Updates found!')).toBeInTheDocument()
    expect(within(dialog).getByText('1 new drink')).toBeInTheDocument()
    expect(within(dialog).getByText('1 updated drink')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(OFFICIAL_DRINKS_URL)

    // when
    await user.click(within(dialog).getByRole('button', { name: 'Import selected' }))

    // then
    await waitFor(() => expect(domain.favDrinks).toHaveLength(2))
    const updated = domain.favDrinks.find((favorite) => favorite.name === 'Existing Beer')
    expect(updated).toMatchObject({
      abv: 6,
      vol: 16,
      units: 'oz',
      count: 4,
      lastTime: 123,
      updated: 50,
    })
    const added = domain.favDrinks.find((favorite) => favorite.name === 'New Beer')
    expect(added).toMatchObject({ count: 0, lastTime: 0, abv: 7 })
    expect(domain.prefs.importNew).toBe(true)
    expect(domain.prefs.importUpdated).toBe(true)
    expect(await screen.findByText('You now have 2 saved drinks.')).toBeInTheDocument()
    expect(storedFavorites(adapter)).toHaveLength(2)
  })

  test('remembers unchecked import choices', async () => {
    // given
    const feed = makeFeed([
      makeImported({ name: 'Existing Beer', abv: 6 }),
      makeImported({ name: 'New Beer', abv: 7 }),
    ])
    stubFetch(async () => feedResponse(feed))
    const { user, pinia } = await setup({
      data: makeFavoritesData({
        favorites: [makeFavorite({ name: 'Existing Beer', abv: 5 })],
      }),
    })
    const domain = useDomainStore(pinia)

    // when
    await user.click(screen.getByRole('button', { name: 'Update list' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox', { name: '1 new drink' }))
    await user.click(within(dialog).getByRole('button', { name: 'Import selected' }))

    // then
    await waitFor(() => expect(domain.prefs.importNew).toBe(false))
    expect(domain.prefs.importUpdated).toBe(true)
    expect(domain.favDrinks.map((favorite) => favorite.name)).toEqual(['Existing Beer'])
  })

  test('reports when the feed has no updates', async () => {
    // given
    const feed = makeFeed([makeImported({ name: 'Existing Beer', abv: 5 })])
    stubFetch(async () => feedResponse(feed))
    const { user } = await setup({
      data: makeFavoritesData({
        favorites: [makeFavorite({ name: 'Existing Beer', abv: 5 })],
      }),
    })

    // when
    await user.click(screen.getByRole('button', { name: 'Update list' }))

    // then
    expect(
      await screen.findByText('No updates found. You have all the latest A.B.V. data.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Updates found!')).not.toBeInTheDocument()
  })

  test('reports a 404 response', async () => {
    // given
    stubFetch(async () => feedResponse('', 404))
    const { user } = await setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Update list' }))

    // then
    expect(await screen.findByText('Nothing found at this location (404)')).toBeInTheDocument()
  })

  test('reports a network or CORS failure', async () => {
    // given
    stubFetch(async () => {
      throw new TypeError('Failed to fetch')
    })
    const { user } = await setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Update list' }))

    // then
    expect(
      await screen.findByText('Update failed. Check your internet connection and try again.'),
    ).toBeInTheDocument()
  })

  test('reports invalid feed JSON', async () => {
    // given
    stubFetch(async () => feedResponse('{not json'))
    const { user } = await setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Update list' }))

    // then
    expect(await screen.findByText('No valid JSON found at this location')).toBeInTheDocument()
  })

  test('custom URL dialog validates, saves, and fetches the entered URL', async () => {
    // given
    const fetchMock = stubFetch(async () =>
      feedResponse(makeFeed([makeImported({ name: 'From URL' })])),
    )
    const { user, pinia } = await setup({
      data: makeFavoritesData({
        favorites: [],
        prefs: { customDrinkUrl: 'https://old.example/drinks.json' },
      }),
    })

    // when
    await openAppMenu(user)
    await user.click(await screen.findByRole('menuitem', { name: 'Import from custom URL' }))

    // then
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByRole('textbox', { name: 'URL' })
    expect(input).toHaveValue('https://old.example/drinks.json')

    // when
    await user.clear(input)
    await user.type(input, 'ftp://invalid')

    // then
    expect(
      await within(dialog).findByText('Enter a valid URL starting with http:// or https://'),
    ).toBeInTheDocument()

    // when
    await user.clear(input)
    await user.type(input, 'https://new.example/drinks.json')
    await user.click(within(dialog).getByRole('button', { name: 'Import' }))

    // then
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('https://new.example/drinks.json'))
    expect(useDomainStore(pinia).prefs.customDrinkUrl).toBe('https://new.example/drinks.json')
    expect(await screen.findByText('Updates found!')).toBeInTheDocument()
  })

  test('imports a valid JSON file and resets the file input', async () => {
    // given
    const feed = makeFeed([makeImported({ name: 'File Beer', abv: 4.5 })])
    const { user, pinia } = await setup({
      data: makeFavoritesData({ favorites: [] }),
    })
    const input = screen.getByLabelText('Import drinks file') as HTMLInputElement
    const file = new File([JSON.stringify(feed)], 'drinks.json', { type: 'application/json' })

    // when
    await user.upload(input, file)

    // then
    expect(await screen.findByText('Updates found!')).toBeInTheDocument()
    expect(input.value).toBe('')

    // when
    await user.click(screen.getByRole('button', { name: 'Import selected' }))

    // then
    await waitFor(() =>
      expect(
        useDomainStore(pinia).favDrinks.find((favorite) => favorite.name === 'File Beer'),
      ).toMatchObject({ abv: 4.5, units: 'oz' }),
    )
  })

  test('reports an invalid JSON file', async () => {
    // given
    const { user } = await setup({ data: makeFavoritesData({ favorites: [] }) })
    const input = screen.getByLabelText('Import drinks file')
    const file = new File(['not json'], 'drinks.json', { type: 'application/json' })

    // when
    await user.upload(input, file)

    // then
    expect(await screen.findByText('No valid JSON found at this location')).toBeInTheDocument()
  })

  test('exports favorites as a downloadable JSON feed', async () => {
    // given
    const favorites = [
      makeFavorite({ name: 'Export Me', abv: 5, vol: 16, units: 'oz', updated: 10 }),
      makeFavorite({ name: 'No Timestamp', abv: 6, vol: 330, units: 'ml', updated: undefined }),
    ]
    const { user } = await setup({
      data: makeFavoritesData({ favorites }),
      fakeTime: false,
    })
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:mock-download')
    const revokeObjectURL = vi.fn<(url: string) => void>()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    let downloadName = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadName = this.download
    })

    // when
    await openAppMenu(user)
    await user.click(await screen.findByRole('menuitem', { name: 'Export drinks' }))

    // then
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0]![0]
    const exported = JSON.parse(await blob.text())
    expect(downloadName).toBe('better-bac-drinks.json')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-download')
    expect(exported.version).toBe('1.0')
    expect(exported.data).toEqual([
      { name: 'Export Me', abv: 5, vol: 16, units: 'oz', updated: 10 },
      { name: 'No Timestamp', abv: 6, vol: 330, units: 'ml', updated: 0 },
    ])
  })
})

describe('FavoritesView first-time import prompt', () => {
  test('Not now consumes both flags and does not prompt again after remounting', async () => {
    // given
    const { user, pinia, unmount } = await setup({
      data: makeFavoritesData({ favorites: [], flags: {} }),
    })

    // then
    expect(
      await screen.findByText(
        'Do you want to download the A.B.V. values for hundreds of drinks from the internet?',
      ),
    ).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Not now' }))

    // then
    expect(
      await screen.findByText(/If you change your mind, you can download the A.B.V. data later/),
    ).toBeInTheDocument()
    const domain = useDomainStore(pinia)
    expect(domain.flags[SUGGEST_FLAG]).toBe(true)
    expect(domain.flags[REMIND_FLAG]).toBe(true)

    // when
    unmount()
    await renderApp(pinia)
    await nextTick()

    // then
    expect(
      screen.queryByText(
        'Do you want to download the A.B.V. values for hundreds of drinks from the internet?',
      ),
    ).not.toBeInTheDocument()
  })

  test('Yes runs the official import and shows the one-time reminder', async () => {
    // given
    const fetchMock = stubFetch(async () =>
      feedResponse(makeFeed([makeImported({ name: 'First Import' })])),
    )
    const { user, pinia } = await setup({
      data: makeFavoritesData({ favorites: [], flags: {} }),
    })

    // when
    await user.click(await screen.findByRole('button', { name: 'Yes!' }))

    // then
    expect(await screen.findByText('Updates found!')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(OFFICIAL_DRINKS_URL)

    // when
    await user.click(screen.getByRole('button', { name: 'Import selected' }))

    // then
    expect(
      await screen.findByText(/Remember, you can always check for and download new A.B.V. data/),
    ).toBeInTheDocument()
    const domain = useDomainStore(pinia)
    expect(domain.flags[SUGGEST_FLAG]).toBe(true)
    expect(domain.flags[REMIND_FLAG]).toBe(true)
    expect(domain.favDrinks.map((favorite) => favorite.name)).toContain('First Import')
  })
})
