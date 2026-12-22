import {
  createRouter,
  createWebHashHistory,
  type RouteLocationRaw,
  type Router,
  type RouterHistory,
} from 'vue-router'
import AboutView from '@/views/AboutView.vue'
import CustomDrinkView from '@/views/CustomDrinkView.vue'
import EditDrinkView from '@/views/EditDrinkView.vue'
import FavoritesView from '@/views/FavoritesView.vue'
import GraphView from '@/views/GraphView.vue'
import MainView from '@/views/MainView.vue'
import ManualEntryView from '@/views/ManualEntryView.vue'
import ManualTocView from '@/views/ManualTocView.vue'
import NotFoundView from '@/views/NotFoundView.vue'
import PrefsView from '@/views/PrefsView.vue'
import WelcomeView from '@/views/WelcomeView.vue'

export const routes = [
  {
    path: '/',
    name: 'home',
    component: MainView,
  },
  {
    path: '/welcome',
    name: 'welcome',
    component: WelcomeView,
  },
  {
    path: '/drinks/new',
    name: 'drink-new',
    component: CustomDrinkView,
  },
  {
    path: '/favorites',
    name: 'favorites',
    component: FavoritesView,
  },
  {
    path: '/drinks/:index(\\d+)/edit',
    name: 'drink-edit',
    component: EditDrinkView,
  },
  {
    path: '/graph',
    name: 'graph',
    component: GraphView,
  },
  {
    path: '/prefs',
    name: 'prefs',
    component: PrefsView,
  },
  {
    path: '/help',
    name: 'help',
    component: ManualTocView,
  },
  {
    path: '/help/:slug',
    name: 'manual-entry',
    component: ManualEntryView,
  },
  {
    path: '/about',
    name: 'about',
    component: AboutView,
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
  },
]

const fallbackBackLookup = new WeakMap<Router, () => string | null>()

// Tracks push/replace/go transitions so Back navigation also works with
// createMemoryHistory(), which does not populate history.state.back.
function withTrackedHistory(history: RouterHistory): {
  history: RouterHistory
  getBack: () => string | null
} {
  const stack: string[] = []
  let index = -1

  const tracked: RouterHistory = {
    get base() {
      return history.base
    },
    get location() {
      return history.location
    },
    get state() {
      return history.state
    },
    push(to, data) {
      history.push(to, data)
      stack.splice(index + 1)
      stack.push(to)
      index = stack.length - 1
    },
    replace(to, data) {
      history.replace(to, data)
      if (index >= 0) {
        stack[index] = to
      } else {
        stack.push(to)
        index = 0
      }
    },
    go(delta, triggerListeners) {
      history.go(delta, triggerListeners)
      if (stack.length > 0) {
        index = Math.max(0, Math.min(stack.length - 1, index + delta))
      }
    },
    listen: (callback) => history.listen(callback),
    createHref: (location) => history.createHref(location),
    destroy: () => history.destroy(),
  }

  return {
    history: tracked,
    getBack: () => (index > 0 ? (stack[index - 1] ?? null) : null),
  }
}

/**
 * Navigates back to the previous in-app history entry when available, or falls
 * back to the given route (defaulting to `/`).
 */
export function navigateBack(
  router: Router,
  fallback: RouteLocationRaw = '/',
  options: { replaceFallback?: boolean } = {},
) {
  const historyState = router.options.history.state
  const back =
    'back' in historyState
      ? typeof historyState.back === 'string' && historyState.back.length > 0
        ? historyState.back
        : null
      : (fallbackBackLookup.get(router)?.() ?? null)

  if (back && back !== router.currentRoute.value.fullPath) {
    router.back()
    return
  }

  if (options.replaceFallback) {
    void router.replace(fallback)
  } else {
    void router.push(fallback)
  }
}

export function createAppRouter(
  history: RouterHistory = createWebHashHistory(import.meta.env.BASE_URL),
) {
  const tracked = withTrackedHistory(history)
  const router = createRouter({
    history: tracked.history,
    routes,
  })
  fallbackBackLookup.set(router, tracked.getBack)
  return router
}

const router = createAppRouter()

export default router
