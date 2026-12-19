import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createPinia } from 'pinia'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from './App.vue'
import { createAppVuetify } from './plugins/vuetify'
import { createAppRouter } from './router'

async function setup(initialRoute = '/') {
  const user = userEvent.setup()
  const router = createAppRouter(createMemoryHistory())
  await router.push(initialRoute)
  await router.isReady()

  render(App, {
    global: {
      plugins: [createPinia(), createAppVuetify(), router],
    },
  })

  const harness = {
    user,
    router,
  }

  return harness
}

describe('App', () => {
  test('renders the placeholder home view at the root route', async () => {
    // given
    const route = '/'

    // when
    await setup(route)

    // then
    expect(screen.getByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
    expect(screen.getByText(/application shell/i)).toBeInTheDocument()
  })

  test('renders the not-found view for an unknown route', async () => {
    // given
    const route = '/does-not-exist'

    // when
    await setup(route)

    // then
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByText(/does not exist/i)).toBeInTheDocument()
  })

  test('navigates from the not-found view back to home', async () => {
    // given
    const { user } = await setup('/does-not-exist')

    // when
    await user.click(screen.getByRole('link', { name: 'Back to home' }))

    // then
    expect(await screen.findByRole('heading', { name: 'Better BAC' })).toBeInTheDocument()
  })
})
