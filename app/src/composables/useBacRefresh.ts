import { onBeforeUnmount, onMounted } from 'vue'

import { useDomainStore } from '../stores/domain'

export const REFRESH_INTERVAL_MS = 30_000

/**
 * Keeps BAC estimates current while the main view is visible. Startup catch-up
 * and visibility resumes are immediate; steady-state refreshes run every 30s.
 */
export function useBacRefresh() {
  const domain = useDomainStore()
  let intervalId: number | null = null

  function shouldRefresh(): boolean {
    return domain.state.bac !== 0 || domain.state.drinks.some((drink) => drink.bac > 0)
  }

  function refreshIfActive() {
    if (shouldRefresh()) {
      domain.refreshBac()
    }
  }

  function stopInterval() {
    if (intervalId !== null) {
      window.clearInterval(intervalId)
      intervalId = null
    }
  }

  function startInterval() {
    if (intervalId !== null || document.visibilityState === 'hidden') {
      return
    }
    intervalId = window.setInterval(refreshIfActive, REFRESH_INTERVAL_MS)
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      if (intervalId !== null) {
        refreshIfActive()
        stopInterval()
      }
      return
    }

    refreshIfActive()
    startInterval()
  }

  onMounted(() => {
    refreshIfActive()
    domain.cleanDrinkHistory()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    startInterval()
  })

  onBeforeUnmount(() => {
    stopInterval()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })
}
