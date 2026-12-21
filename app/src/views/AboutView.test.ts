import { render, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { VApp } from 'vuetify/components'

import { createAppVuetify } from '../plugins/vuetify'
import { createAppRouter } from '../router'
import AboutView from './AboutView.vue'

const AboutViewHarness = defineComponent({
  setup: () => () => h(VApp, null, { default: () => h(AboutView) }),
})

async function setup({ history = ['/about'] }: { history?: string[] } = {}) {
  const user = userEvent.setup()
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory())

  for (const path of history) {
    await router.push(path)
  }
  await router.isReady()

  render(AboutViewHarness, {
    global: {
      plugins: [pinia, createAppVuetify(), router],
    },
  })

  return { user, router }
}

describe('AboutView', () => {
  test('renders the heading, version/author, disclaimer, credits, and open-source details', async () => {
    // given / when
    await setup()

    // then
    expect(screen.getByRole('heading', { name: 'About Better BAC' })).toBeInTheDocument()
    expect(screen.getByText('Version 2.0.0 by David Burke')).toBeInTheDocument()
    expect(
      screen.getByText(/never be considered proof that you are able to safely operate/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/Chelsea Riedy/i)).toBeInTheDocument()
    expect(screen.getByText(/always be free of charge/i)).toBeInTheDocument()
  })

  test('renders external links with HTTPS and safe target attributes', async () => {
    // given / when
    await setup()

    // then
    const ccLink = screen.getByRole('link', { name: /Creative Commons/i })
    const gplLink = screen.getByRole('link', { name: 'GPL version 3' })
    const repoLink = screen.getByRole('link', { name: 'GitHub' })

    expect(ccLink).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc-sa/3.0/us/')
    expect(gplLink).toHaveAttribute('href', 'https://www.gnu.org/licenses/gpl-3.0.html')
    expect(repoLink).toHaveAttribute('href', 'https://github.com/dave-burke/better-bac')

    for (const link of [ccLink, gplLink, repoLink]) {
      expect(link.getAttribute('href')).toMatch(/^https:\/\//)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })

  test('returns to the previous route when Back is clicked', async () => {
    // given
    const { user, router } = await setup({ history: ['/prefs', '/about'] })

    // when
    const navigation = screen.getByRole('navigation', { name: 'About actions' })
    await user.click(within(navigation).getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/prefs'))
  })

  test('falls back to home when opened directly with no history', async () => {
    // given
    const { user, router } = await setup({ history: ['/about'] })

    // when
    const navigation = screen.getByRole('navigation', { name: 'About actions' })
    await user.click(within(navigation).getByRole('button', { name: 'Back' }))

    // then
    await waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
  })
})
