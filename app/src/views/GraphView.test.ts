import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { VApp } from 'vuetify/components'

import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import { useDomainStore } from '../stores/domain'
import { makeDomainData, makeDrink } from '../test/fixtures'
import GraphView from './GraphView.vue'

const GraphViewHarness = defineComponent({
  setup: () => () => h(VApp, null, { default: () => h(GraphView) }),
})

async function setup({
  data = makeDomainData(),
}: {
  data?: ReturnType<typeof makeDomainData>
} = {}) {
  const user = userEvent.setup()
  const pinia = createPinia()
  useDomainStore(pinia).hydrate(data)

  const router = createAppRouter(createMemoryHistory())
  await router.push('/graph')
  await router.isReady()

  const view = render(GraphViewHarness, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, pinia, router, ...view }
}

function chart(): HTMLElement {
  return screen.getByLabelText('Estimated BAC over time chart')
}

describe('GraphView', () => {
  test('defaults to 12 Hours and switches ranges', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [
        makeDrink({ name: 'Recent', time: now - 2 * 3_600_000, bac: 0, origBac: 0.02 }),
        makeDrink({
          name: 'Older',
          time: now - 18 * 3_600_000,
          bac: 0,
          origBac: 0.02,
          bacWhenAdded: 0,
        }),
      ],
      bac: 0,
    })
    const { user } = await setup({ data })

    // then
    const twelveHours = screen.getByRole('button', { name: '12 Hours' })
    const twentyFourHours = screen.getByRole('button', { name: '24 Hours' })
    const all = screen.getByRole('button', { name: 'All' })
    expect(twelveHours).toHaveClass('v-btn--active')
    expect(twentyFourHours).not.toHaveClass('v-btn--active')
    expect(all).not.toHaveClass('v-btn--active')
    await waitFor(() => expect(chart()).toHaveAttribute('data-domain-start'))

    const twelveHourStart = Number(chart().getAttribute('data-domain-start'))

    // when
    await user.click(twentyFourHours)

    // then
    expect(twentyFourHours).toHaveClass('v-btn--active')
    expect(twelveHours).not.toHaveClass('v-btn--active')
    await waitFor(() =>
      expect(Number(chart().getAttribute('data-domain-start'))).toBeLessThan(twelveHourStart),
    )

    // when
    await user.click(all)

    // then
    expect(all).toHaveClass('v-btn--active')
  })

  test('shows the empty state when no drinks have ever been recorded', async () => {
    // given / when
    await setup({ data: makeDomainData() })

    // then
    expect(screen.getByText('No drinks recorded yet')).toBeInTheDocument()
    expect(screen.queryByLabelText('Estimated BAC over time chart')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Project to zero' })).not.toBeInTheDocument()
  })

  test('shows a range-specific empty state and reveals the chart in All', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [
        makeDrink({
          name: 'Old beer',
          time: now - 20 * 3_600_000,
          bac: 0,
          origBac: 0.02,
          bacWhenAdded: 0,
        }),
      ],
      bac: 0,
    })
    const { user } = await setup({ data })

    // then
    expect(screen.getByText('No drinks in this time window')).toBeInTheDocument()
    expect(screen.queryByLabelText('Estimated BAC over time chart')).not.toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'All' }))

    // then
    await waitFor(() => expect(chart()).toBeInTheDocument())
    expect(screen.queryByText('No drinks in this time window')).not.toBeInTheDocument()
  })

  test('toggles smooth curves and the future projection', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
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
      prefs: { limit: 0.03 },
    })
    const { user } = await setup({ data })
    await waitFor(() => expect(chart()).toBeInTheDocument())

    // then
    expect(chart()).toHaveAttribute('data-curve-type', 'monotoneX')
    expect(Number(chart().getAttribute('data-projection-count'))).toBeGreaterThan(0)

    // when
    await user.click(screen.getByRole('checkbox', { name: 'Smooth curve' }))

    // then
    await waitFor(() => expect(chart()).toHaveAttribute('data-curve-type', 'linear'))

    // when
    await user.click(screen.getByRole('checkbox', { name: 'Project to zero' }))

    // then
    await waitFor(() => expect(chart()).toHaveAttribute('data-projection-count', '0'))
  })

  test('hides the projection toggle while sober', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
      now,
      drinks: [
        makeDrink({
          name: 'Old beer',
          time: now - 3 * 3_600_000,
          bac: 0,
          origBac: 0.02,
          bacWhenAdded: 0,
        }),
      ],
      bac: 0,
    })

    // when
    await setup({ data })

    // then
    expect(screen.getByRole('checkbox', { name: 'Smooth curve' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Project to zero' })).not.toBeInTheDocument()
  })

  test('renders with a non-default theme without errors', async () => {
    // given
    const now = Temporal.Now.instant().epochMilliseconds
    const data = makeDomainData({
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
      prefs: { theme: 'dark' },
    })

    // when
    const { pinia } = await setup({ data })

    // then
    await waitFor(() => expect(chart()).toBeInTheDocument())
    expect(
      screen.getByText('Estimated BAC over time — simplified linear-decay model'),
    ).toBeInTheDocument()

    // when
    useDomainStore(pinia).setPrefs({ theme: 'light' })
    await nextTick()

    // then
    expect(chart()).toBeInTheDocument()
  })

  test('exposes navigation labels for the bottom action', async () => {
    // given / when
    await setup()

    // then
    const navigation = screen.getByRole('navigation', { name: 'Graph actions' })
    expect(within(navigation).getByRole('button', { name: 'Back' })).toBeInTheDocument()
  })
})
