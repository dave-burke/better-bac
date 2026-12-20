import { createRouter, createWebHashHistory, type RouterHistory } from 'vue-router'
import MainView from '@/views/MainView.vue'
import NotFoundView from '@/views/NotFoundView.vue'

export const routes = [
  {
    path: '/',
    name: 'home',
    component: MainView,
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
