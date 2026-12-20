import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { VApp } from 'vuetify/components'

import { MANUAL_TOPICS } from '../manual/topics'
import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import ManualEntryView from './ManualEntryView.vue'

const ManualEntryHarness = defineComponent({
  setup: () => () => h(VApp, null, { default: () => h(ManualEntryView) }),
})

async function setup({ history = ['/help/main-screen'] }: { history?: string[] } = {}) {
  const user = userEvent.setup()
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory())

  for (const path of history) {
    await router.push(path)
  }
  await router.isReady()

  const view = render(ManualEntryHarness, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, router, ...view }
}

describe('ManualEntryView', () => {
  test.each(MANUAL_TOPICS)(
    'renders the "$title" topic with safe external link attributes',
    async (topic) => {
      // given / when
      const { container } = await setup({ history: [`/help/${topic.slug}`] })

      // then
      expect(screen.getByRole('heading', { name: topic.title })).toBeInTheDocument()
      expect((container.textContent ?? '').trim().length).toBeGreaterThan(topic.title.length + 20)

      const externalLinks = screen
        .queryAllByRole('link')
        .filter((link) => /^https?:\/\//.test(link.getAttribute('href') ?? ''))

      for (const link of externalLinks) {
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      }
    },
  )

  test('renders the 6 oz / 25% ABV Margarita example in the ABV guide', async () => {
    // given / when
    await setup({ history: ['/help/abv-howto'] })

    // then
    expect(screen.getByText(/6 oz total/i)).toBeInTheDocument()
    expect(screen.getByText(/1\.5 \/ 6 = 0\.25 = 25%/i)).toBeInTheDocument()
  })

  test('links to the better-bac repository and domain BAC implementation', async () => {
    // given / when
    await setup({ history: ['/help/source-code'] })

    // then
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/dave-burke/better-bac',
    )
    expect(screen.getByRole('link', { name: 'app/src/domain/bac.ts' })).toHaveAttribute(
      'href',
      'https://github.com/dave-burke/better-bac/blob/master/app/src/domain/bac.ts',
    )
  })

  test('navigates between topics via in-manual cross-links', async () => {
    // given
    const { user, router } = await setup({ history: ['/help', '/help/preferences'] })

    // when
    await user.click(screen.getByRole('link', { name: 'How is my BAC calculated?' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/help/calculations'))
    expect(
      await screen.findByRole('heading', { name: 'How is my BAC calculated?' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'the code' })).toHaveAttribute(
      'href',
      'https://github.com/dave-burke/better-bac/blob/master/app/src/domain/bac.ts',
    )
  })

  test('shows a fallback with a link back to the TOC for an unknown slug', async () => {
    // given
    const { user, router } = await setup({ history: ['/help/does-not-exist'] })

    // then
    expect(screen.getByRole('heading', { name: 'Manual topic not found' })).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('link', { name: 'Back to User Manual' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/help'))
  })

  test('returns to the previous route when Back is clicked', async () => {
    // given
    const { user, router } = await setup({ history: ['/help', '/help/when-to-add'] })

    // when
    const navigation = screen.getByRole('navigation', { name: 'Manual topic actions' })
    await user.click(within(navigation).getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/help'))
  })

  test('falls back to the User Manual TOC when opened directly with no history', async () => {
    // given
    const { user, router } = await setup({ history: ['/help/when-to-add'] })

    // when
    const navigation = screen.getByRole('navigation', { name: 'Manual topic actions' })
    await user.click(within(navigation).getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/help'))
  })
})
