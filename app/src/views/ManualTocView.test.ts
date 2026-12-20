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
import ManualTocView from './ManualTocView.vue'

const ManualTocHarness = defineComponent({
  setup: () => () => h(VApp, null, { default: () => h(ManualTocView) }),
})

async function setup({ history = ['/help'] }: { history?: string[] } = {}) {
  const user = userEvent.setup()
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory())

  for (const path of history) {
    await router.push(path)
  }
  await router.isReady()

  render(ManualTocHarness, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, router }
}

describe('ManualTocView', () => {
  test('lists all nine manual topics in order without changelog, email, or review links', async () => {
    // given / when
    await setup()

    // then
    expect(screen.getByRole('heading', { name: 'User Manual' })).toBeInTheDocument()

    const topicLinks = screen.getAllByRole('link')
    expect(topicLinks.map((link) => link.textContent?.trim())).toEqual(
      MANUAL_TOPICS.map((topic) => topic.title),
    )
    expect(topicLinks).toHaveLength(9)
    expect(screen.queryByText(/changelog/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/email/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/review this app/i)).not.toBeInTheDocument()
  })

  test('navigates to the selected topic when clicked', async () => {
    // given
    const { user, router } = await setup()

    // when
    await user.click(screen.getByRole('link', { name: 'How is my BAC calculated?' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/help/calculations'))
  })

  test('returns to the previous route when Back is clicked', async () => {
    // given
    const { user, router } = await setup({ history: ['/prefs', '/help'] })

    // when
    const navigation = screen.getByRole('navigation', { name: 'User manual actions' })
    await user.click(within(navigation).getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/prefs'))
  })

  test('falls back to home when opened directly with no history', async () => {
    // given
    const { user, router } = await setup({ history: ['/help'] })

    // when
    const navigation = screen.getByRole('navigation', { name: 'User manual actions' })
    await user.click(within(navigation).getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
  })
})
