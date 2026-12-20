import { render } from '@testing-library/vue'
import { createPinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { calcTimeTo } from '../domain/bac'
import { MS_PER_MINUTE } from '../domain/alarms'
import type { Clock } from '../domain/clock'
import type { AlarmNotificationContent } from '../domain/alarms'
import type { AlarmNotifier, NotificationDelivery } from '../services/notifications'
import { useDomainStore } from '../stores/domain'
import { makeDomainData, makeDrink, TEST_NOW } from '../test/fixtures'
import { useBacAlarms, type BacAlarmsController } from './useBacAlarms'

interface FakeNotifier extends AlarmNotifier {
  shown: AlarmNotificationContent[]
  setPermission(permission: NotificationPermission): void
}

function createNotifier(permission: NotificationPermission = 'granted'): FakeNotifier {
  let current = permission
  const shown: AlarmNotificationContent[] = []
  return {
    shown,
    isSupported: () => true,
    permission: () => current,
    requestPermission: async () => current,
    async show(content): Promise<NotificationDelivery> {
      shown.push(content)
      return 'service-worker'
    },
    setPermission(next) {
      current = next
    },
  }
}

let visibility: DocumentVisibilityState = 'visible'

function mountAlarms({
  now = TEST_NOW,
  clock,
  notifier = createNotifier(),
  prefs = { alarms: true, limit: 0.005 },
  bac = 0.02,
  drinks = [],
}: {
  now?: number
  clock?: Clock
  notifier?: FakeNotifier
  prefs?: { alarms?: boolean; limit?: number }
  bac?: number
  drinks?: ReturnType<typeof makeDrink>[]
} = {}) {
  const pinia = createPinia()
  const domain = useDomainStore(pinia)
  domain.hydrate(makeDomainData({ now, bac, drinks, prefs }))
  let controller!: BacAlarmsController

  const Harness = defineComponent({
    setup() {
      controller = useBacAlarms({
        clock: clock ?? (() => Temporal.Now.instant()),
        notifier,
      })
      return () => h('div')
    },
  })

  render(Harness, { global: { plugins: [pinia] } })
  return { controller, domain, notifier }
}

beforeEach(() => {
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  })
  vi.useFakeTimers()
  vi.setSystemTime(TEST_NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useBacAlarms', () => {
  test('schedules at-limit and at-zero notifications when a drink is added', async () => {
    // given
    const { domain, notifier } = mountAlarms({ bac: 0, drinks: [] })

    // when
    domain.addDrink({ name: 'Beer', abv: 5, vol: 16, units: 'oz' })
    await nextTick()

    // then
    const limitMinutes = calcTimeTo(domain.state.bac, 0.005, true)
    const zeroMinutes = calcTimeTo(domain.state.bac, 0, true)
    expect(limitMinutes).toBeGreaterThan(5)
    expect(zeroMinutes).toBeGreaterThan(limitMinutes)

    await vi.advanceTimersByTimeAsync(limitMinutes * MS_PER_MINUTE)
    expect(notifier.shown).toHaveLength(1)
    expect(notifier.shown[0]).toMatchObject({
      body: 'Your estimated BAC has reached 0.005',
      tag: 'better-bac-at-limit',
    })

    await vi.advanceTimersByTimeAsync((zeroMinutes - limitMinutes) * MS_PER_MINUTE)
    expect(notifier.shown).toHaveLength(2)
    expect(notifier.shown[1]).toMatchObject({
      body: 'Your estimated BAC has reached zero',
      tag: 'better-bac-at-zero',
    })
  })

  test('does not cancel an approaching alarm on decay refreshes', async () => {
    // given: eight minutes to the limit, eighty minutes to zero
    const { domain, notifier } = mountAlarms({
      prefs: { alarms: true, limit: 0.018 },
    })
    const initialTimers = vi.getTimerCount()
    expect(initialTimers).toBeGreaterThan(0)

    // when: refreshes continue after the remaining time drops below the lead window
    await vi.advanceTimersByTimeAsync(3 * MS_PER_MINUTE)
    domain.refreshBac()
    await nextTick()
    domain.refreshBac()
    await nextTick()

    // then
    expect(vi.getTimerCount()).toBe(initialTimers)
    expect(notifier.shown).toHaveLength(0)

    // when: the original target arrives
    await vi.advanceTimersByTimeAsync(5 * MS_PER_MINUTE)

    // then
    expect(notifier.shown).toHaveLength(1)
    expect(notifier.shown[0]?.tag).toBe('better-bac-at-limit')
  })

  test('cancels timers when the last drink is removed or drinks are cleared', async () => {
    // given
    const drink = makeDrink({ name: 'Beer', bac: 0.02, origBac: 0.02, time: TEST_NOW })
    const { domain, controller } = mountAlarms({ drinks: [drink] })
    expect(vi.getTimerCount()).toBe(2)

    // when
    domain.removeDrinkAt(0)
    await nextTick()

    // then
    expect(vi.getTimerCount()).toBe(0)
    expect(controller.plan.value).toEqual({ atLimitAt: null, atZeroAt: null })

    // given
    domain.addDrink({ name: 'Wine', abv: 12, vol: 5, units: 'oz' })
    await nextTick()
    expect(vi.getTimerCount()).toBe(2)

    // when
    domain.clearDrinks()
    await nextTick()

    // then
    expect(vi.getTimerCount()).toBe(0)
  })

  test('reschedules on limit changes and clears when alarms are turned off', async () => {
    // given
    const { domain, notifier } = mountAlarms()
    const originalLimitTarget = TEST_NOW + 60 * MS_PER_MINUTE
    expect(vi.getTimerCount()).toBe(2)

    // when
    domain.setPrefs({ limit: 0.01 })
    await nextTick()

    // then: old timers are replaced by the new plan
    expect(vi.getTimerCount()).toBe(2)
    await vi.advanceTimersByTimeAsync(40 * MS_PER_MINUTE)
    expect(notifier.shown[0]?.body).toBe('Your estimated BAC has reached 0.01')
    expect(notifier.shown[0]?.tag).toBe('better-bac-at-limit')

    // when
    domain.setPrefs({ alarms: false })
    await nextTick()

    // then
    expect(vi.getTimerCount()).toBe(0)

    // and the old target no longer fires
    await vi.advanceTimersByTimeAsync(originalLimitTarget - (TEST_NOW + 40 * MS_PER_MINUTE))
    expect(notifier.shown).toHaveLength(1)
  })

  test('does not schedule without notification permission', async () => {
    // given
    const notifier = createNotifier('default')
    const { controller } = mountAlarms({ notifier })

    // then
    expect(vi.getTimerCount()).toBe(0)
    expect(controller.plan.value).toEqual({ atLimitAt: null, atZeroAt: null })

    // when permission is granted and a refresh is requested
    notifier.setPermission('granted')
    controller.reschedule()

    // then
    expect(vi.getTimerCount()).toBe(2)
  })

  test('catches up once when a hidden alarm target passes before its timer runs', async () => {
    // given
    let currentNow = TEST_NOW
    const clock: Clock = () => Temporal.Instant.fromEpochMilliseconds(currentNow)
    const { controller, notifier } = mountAlarms({
      clock,
      prefs: { alarms: true, limit: 0.018 },
    })
    visibility = 'hidden'

    // when: time passes while hidden, then the user returns to the app
    currentNow += 8 * MS_PER_MINUTE + 1
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()

    // then
    expect(notifier.shown).toHaveLength(1)
    expect(notifier.shown[0]?.tag).toBe('better-bac-at-limit')
    expect(controller.activeAlert.value?.body).toBe('Your estimated BAC has reached 0.018')

    // when: the original timer callback eventually runs
    await vi.advanceTimersByTimeAsync(8 * MS_PER_MINUTE)

    // then: no duplicate delivery
    expect(notifier.shown).toHaveLength(1)

    // when
    controller.dismissAlert()

    // then
    expect(controller.activeAlert.value).toBeNull()
  })
})
