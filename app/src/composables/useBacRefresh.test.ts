import { render } from '@testing-library/vue'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'
import { useDomainStore } from '../stores/domain'
import { REFRESH_INTERVAL_MS, useBacRefresh } from './useBacRefresh'

const RefreshHarness = defineComponent({
  setup() {
    useBacRefresh()
    return () => h('div', 'Refresh harness')
  },
})

let visibility: DocumentVisibilityState
let visibilitySpy: ReturnType<typeof vi.spyOn>

function setup({
  bac = 0,
  drinks = [],
}: { bac?: number; drinks?: ReturnType<typeof makeDrink>[] } = {}) {
  const pinia = createPinia()
  const domain = useDomainStore(pinia)
  domain.hydrate(makeDomainData({ bac, drinks, lastUpdate: TEST_NOW }))
  const refreshSpy = vi.spyOn(domain, 'refreshBac')
  const cleanSpy = vi.spyOn(domain, 'cleanDrinkHistory')

  const view = render(RefreshHarness, {
    global: {
      plugins: [pinia],
    },
  })

  return { domain, refreshSpy, cleanSpy, ...view }
}

beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
  visibility = 'visible'
  visibilitySpy = vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  visibilitySpy.mockRestore()
  vi.useRealTimers()
})

describe('useBacRefresh', () => {
  test('catches up BAC and cleans history on mount when drinks are active', () => {
    // given / when
    const { refreshSpy, cleanSpy } = setup({
      bac: 0.02,
      drinks: [makeDrink({ name: 'Beer', bac: 0.02, origBac: 0.02 })],
    })

    // then
    expect(refreshSpy).toHaveBeenCalledTimes(1)
    expect(cleanSpy).toHaveBeenCalledTimes(1)
  })

  test('skips the startup refresh when already sober', () => {
    // given / when
    const { refreshSpy, cleanSpy } = setup({
      drinks: [makeDrink({ name: 'History', bac: 0, origBac: 0.02 })],
    })

    // then
    expect(refreshSpy).not.toHaveBeenCalled()
    expect(cleanSpy).toHaveBeenCalledTimes(1)
  })

  test('refreshes every 30 seconds while visible', () => {
    // given
    const { refreshSpy } = setup({
      bac: 0.02,
      drinks: [makeDrink({ name: 'Beer', bac: 0.02, origBac: 0.02 })],
    })
    refreshSpy.mockClear()

    // when
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS - 1)

    // then
    expect(refreshSpy).not.toHaveBeenCalled()

    // when
    vi.advanceTimersByTime(1)

    // then
    expect(refreshSpy).toHaveBeenCalledTimes(1)
  })

  test('does not run idle refreshes while already sober', () => {
    // given
    const { refreshSpy } = setup()
    refreshSpy.mockClear()

    // when
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS * 3)

    // then
    expect(refreshSpy).not.toHaveBeenCalled()
  })

  test('pauses while hidden, catches up when visible, and cleans up on unmount', () => {
    // given
    const { refreshSpy, unmount } = setup({
      bac: 0.02,
      drinks: [makeDrink({ name: 'Beer', bac: 0.02, origBac: 0.02 })],
    })
    refreshSpy.mockClear()

    // when
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))

    // then
    expect(refreshSpy).toHaveBeenCalledTimes(1)

    // when
    refreshSpy.mockClear()
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS * 3)

    // then
    expect(refreshSpy).not.toHaveBeenCalled()

    // when
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))

    // then
    expect(refreshSpy).toHaveBeenCalledTimes(1)

    // when
    refreshSpy.mockClear()
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS)

    // then
    expect(refreshSpy).toHaveBeenCalledTimes(1)

    // when
    unmount()
    refreshSpy.mockClear()
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS * 2)

    // then
    expect(refreshSpy).not.toHaveBeenCalled()
  })
})
