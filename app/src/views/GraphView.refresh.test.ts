import { render, screen, waitFor } from '@testing-library/vue'
import { createPinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { VApp } from 'vuetify/components'

import { REFRESH_INTERVAL_MS } from '../composables/useBacRefresh'
import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import { useDomainStore } from '../stores/domain'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'
import GraphView from './GraphView.vue'

const GraphViewHarness = defineComponent({
  setup: () => () => h(VApp, null, { default: () => h(GraphView) }),
})

function chart(): HTMLElement {
  return screen.getByLabelText('Estimated BAC over time chart')
}

afterEach(() => {
  vi.useRealTimers()
})

describe('GraphView live refresh', () => {
  test('updates the current BAC on the 30-second refresh interval', async () => {
    // given
    const now = TEST_NOW
    // Let chart animation-frame work run while still allowing manual
    // advancement of the refresh interval.
    vi.useFakeTimers({ now, shouldAdvanceTime: true })
    const pinia = createPinia()
    useDomainStore(pinia).hydrate(
      makeDomainData({
        now,
        drinks: [
          makeDrink({
            name: 'Beer',
            time: now - 3_600_000,
            bac: 0.02,
            origBac: 0.02,
            bacWhenAdded: 0,
          }),
        ],
        bac: 0.02,
      }),
    )
    const router = createAppRouter(createMemoryHistory())
    await router.push('/graph')
    await router.isReady()
    render(GraphViewHarness, {
      global: { plugins: [pinia, createAppVuetify(), router] },
    })
    await nextTick()
    await waitFor(() => expect(chart()).toBeInTheDocument())
    expect(chart()).toHaveAttribute('data-current-bac', '0.02')

    // when
    vi.advanceTimersByTime(REFRESH_INTERVAL_MS)
    await nextTick()

    // then
    await waitFor(() => expect(chart()).toHaveAttribute('data-current-bac', '0.0199'))
  })
})
