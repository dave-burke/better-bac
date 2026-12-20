import { createRouter, createWebHashHistory, type RouterHistory } from 'vue-router'
import CustomDrinkView from '@/views/CustomDrinkView.vue'
import FavoritesView from '@/views/FavoritesView.vue'
import GraphView from '@/views/GraphView.vue'
import MainView from '@/views/MainView.vue'
import NotFoundView from '@/views/NotFoundView.vue'
import PrefsView from '@/views/PrefsView.vue'

export const routes = [
  {
    path: '/',
    name: 'home',
    component: MainView,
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
  // Reserved for the in-place drink editing flow.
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
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
  },
]

export function createAppRouter(
  history: RouterHistory = createWebHashHistory(import.meta.env.BASE_URL),
) {
  return createRouter({
    history,
    routes,
  })
}

const router = createAppRouter()

export default router
