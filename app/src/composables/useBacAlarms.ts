/**
 * App-wide BAC alarm scheduler. Watches structural drink/preference changes
 * (not decay refreshes), schedules best-effort in-session timers, and exposes
 * the current plan plus an in-app alert for the visible app.
 */

import { computed, onBeforeUnmount, onMounted, ref, watch, type InjectionKey, type Ref } from 'vue'

import {
  buildAlarmNotification,
  computeAlarmPlan,
  type AlarmKind,
  type AlarmNotificationContent,
  type AlarmPlan,
} from '../domain/alarms'
import { clockMillis, systemClock, type Clock } from '../domain/clock'
import { browserNotifier, type AlarmNotifier } from '../services/notifications'
import { useDomainStore } from '../stores/domain'

const ALARM_KINDS: readonly AlarmKind[] = ['atLimit', 'atZero']

export interface ActiveAlarmAlert extends AlarmNotificationContent {
  kind: AlarmKind
}

export interface BacAlarmsController {
  plan: Readonly<Ref<AlarmPlan>>
  activeAlert: Readonly<Ref<ActiveAlarmAlert | null>>
  dismissAlert(): void
  reschedule(): void
}

export interface BacAlarmsOptions {
  clock?: Clock
  notifier?: AlarmNotifier
  enabled?: () => boolean
}

export const bacAlarmsKey: InjectionKey<BacAlarmsController> = Symbol('bacAlarms')

interface AlarmEntry {
  targetAt: number
  fired: boolean
  timerId: number | null
}

const EMPTY_PLAN: AlarmPlan = { atLimitAt: null, atZeroAt: null }

export function useBacAlarms(options: BacAlarmsOptions = {}): BacAlarmsController {
  const domain = useDomainStore()
  const clock = options.clock ?? systemClock
  const notifier = options.notifier ?? browserNotifier
  const isEnabled = options.enabled ?? (() => true)

  const plan = ref<AlarmPlan>({ ...EMPTY_PLAN })
  const activeAlert = ref<ActiveAlarmAlert | null>(null)
  const entries: Record<AlarmKind, AlarmEntry | null> = {
    atLimit: null,
    atZero: null,
  }

  let started = false

  // Decay refreshes update only drink.bac/lastUpdate. Excluding those fields
  // keeps the 30-second refresh from re-arming or cancelling active alarms.
  const drinkSignature = computed(() =>
    domain.state.drinks
      .map((drink) =>
        [drink.name, drink.abv, drink.vol, drink.units, drink.origBac, drink.time].join(':'),
      )
      .join('|'),
  )
  const prefsSignature = computed(() =>
    JSON.stringify([
      domain.prefs.alarms,
      domain.prefs.limit,
      domain.prefs.gender,
      domain.prefs.height,
      domain.prefs.weight,
      domain.prefs.age,
      domain.prefs.units,
      domain.prefs.calc,
    ]),
  )

  function clearTimer(kind: AlarmKind) {
    const entry = entries[kind]
    if (entry?.timerId !== null && entry?.timerId !== undefined) {
      window.clearTimeout(entry.timerId)
      entry.timerId = null
    }
  }

  function clearEntry(kind: AlarmKind) {
    clearTimer(kind)
    entries[kind] = null
  }

  function clearAllEntries() {
    for (const kind of ALARM_KINDS) {
      clearEntry(kind)
    }
  }

  function fire(kind: AlarmKind) {
    const entry = entries[kind]
    if (!entry || entry.fired) {
      return
    }
    entry.fired = true
    entry.timerId = null

    const content = buildAlarmNotification(kind, domain.prefs)
    plan.value =
      kind === 'atLimit' ? { ...plan.value, atLimitAt: null } : { ...plan.value, atZeroAt: null }
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      activeAlert.value = { kind, ...content }
    }
    void notifier.show(content).catch(() => {
      // Notification delivery is best-effort; the in-app alert still applies.
    })
  }

  function schedule(kind: AlarmKind, entry: AlarmEntry) {
    if (entry.fired || entry.timerId !== null) {
      return
    }
    const delay = entry.targetAt - clockMillis(clock)
    if (delay <= 0) {
      fire(kind)
      return
    }
    entry.timerId = window.setTimeout(() => {
      entry.timerId = null
      const remaining = entry.targetAt - clockMillis(clock)
      if (remaining > 0) {
        schedule(kind, entry)
        return
      }
      fire(kind)
    }, delay)
  }

  function updateEntry(kind: AlarmKind, targetAt: number | null) {
    if (targetAt === null) {
      clearEntry(kind)
      return
    }

    const existing = entries[kind]
    if (existing && existing.targetAt === targetAt) {
      schedule(kind, existing)
      return
    }

    clearEntry(kind)
    const entry: AlarmEntry = { targetAt, fired: false, timerId: null }
    entries[kind] = entry
    schedule(kind, entry)
  }

  function reconcile() {
    if (!started) {
      return
    }

    const canSchedule = isEnabled() && domain.prefs.alarms && notifier.permission() === 'granted'
    const nextPlan = canSchedule
      ? computeAlarmPlan(domain.state, domain.prefs, clock)
      : { ...EMPTY_PLAN }

    updateEntry('atLimit', nextPlan.atLimitAt)
    updateEntry('atZero', nextPlan.atZeroAt)
    plan.value = {
      atLimitAt: entries.atLimit?.fired ? null : nextPlan.atLimitAt,
      atZeroAt: entries.atZero?.fired ? null : nextPlan.atZeroAt,
    }
  }

  function handleVisibilityChange() {
    if (typeof document === 'undefined' || document.visibilityState !== 'visible') {
      return
    }
    const now = clockMillis(clock)
    for (const kind of ALARM_KINDS) {
      const entry = entries[kind]
      if (entry && !entry.fired && entry.targetAt <= now) {
        fire(kind)
      }
    }
  }

  function start() {
    if (started) {
      return
    }
    started = true
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }
    reconcile()
  }

  function stop() {
    started = false
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
    clearAllEntries()
    plan.value = { ...EMPTY_PLAN }
  }

  onMounted(() => {
    if (isEnabled()) {
      start()
    }
  })

  watch(
    () => isEnabled(),
    (enabled) => {
      if (enabled) {
        start()
      } else {
        stop()
      }
    },
  )

  watch([drinkSignature, prefsSignature], () => reconcile(), { flush: 'post' })

  onBeforeUnmount(stop)

  return {
    plan,
    activeAlert,
    dismissAlert() {
      activeAlert.value = null
    },
    reschedule: reconcile,
  }
}
