<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { formatTime } from '../domain/formatting'
import type { CalcMethod, Gender, Theme, UnitSystem } from '../domain/types'
import { convertPrefsUnits, validatePrefsField, type PrefsNumericField } from '../domain/validation'
import { bacAlarmsKey } from '../composables/useBacAlarms'
import {
  getNotificationPermission,
  isNotificationSupported,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '../services/notifications'
import { useDomainStore } from '../stores/domain'
import { usePersistenceStore } from '../stores/persistence'

const NUMERIC_FIELDS = [
  'height',
  'weight',
  'age',
  'limit',
  'historyMaxDays',
  'historyMaxLength',
] as const

type FieldRef = {
  $el: HTMLElement
}

const route = useRoute()
const router = useRouter()
const domain = useDomainStore()
const persistence = usePersistenceStore()
const bacAlarms = inject(bacAlarmsKey, null)

const notificationPermission = ref<NotificationPermissionState>(getNotificationPermission())
const alarmsSwitchValue = computed(
  () => domain.prefs.alarms && notificationPermission.value === 'granted',
)
const alarmsSwitchDisabled = computed(
  () => notificationPermission.value === 'unsupported' || notificationPermission.value === 'denied',
)

function refreshNotificationPermission() {
  notificationPermission.value = getNotificationPermission()
}

onMounted(() => {
  refreshNotificationPermission()
  document.addEventListener('visibilitychange', refreshNotificationPermission)
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', refreshNotificationPermission)
})

function formatAlarmTime(epochMilliseconds: number): string {
  return formatTime(Temporal.Instant.fromEpochMilliseconds(epochMilliseconds))
}

const nextAlarmDescription = computed(() => {
  const plan = bacAlarms?.plan.value
  if (!plan) {
    return ''
  }
  const parts: string[] = []
  if (plan.atLimitAt !== null) {
    parts.push(`limit at ${formatAlarmTime(plan.atLimitAt)}`)
  }
  if (plan.atZeroAt !== null) {
    parts.push(`zero at ${formatAlarmTime(plan.atZeroAt)}`)
  }
  return parts.length > 0 ? `Next: ${parts.join(', ')}.` : ''
})

const alarmStatus = computed(() => {
  const permission = notificationPermission.value
  if (permission === 'unsupported') {
    return 'Notifications are not supported in this browser.'
  }
  if (permission === 'denied') {
    return domain.prefs.alarms
      ? 'Alarms are on, but notifications are blocked in your browser settings.'
      : 'Notifications are blocked in your browser settings.'
  }
  if (permission === 'default') {
    return domain.prefs.alarms
      ? 'Alarms are on, but notifications require permission. Turn Alarms off and on to grant permission.'
      : 'Notifications are best-effort while the app is open. Enabling alarms will ask for permission.'
  }
  if (!domain.prefs.alarms) {
    return 'Alarms are off. Notifications are best-effort while the app is open.'
  }
  const next = nextAlarmDescription.value
  return `Alarms are on. Notifications are best-effort while the app is open.${next ? ` ${next}` : ''}`
})

// Weight is shown as a whole number; metric storage keeps one decimal so
// converting back to whole pounds stays stable.
function formatWeight(value: number): string {
  return String(Math.round(value))
}

const fields = reactive<Record<PrefsNumericField, string>>({
  height: String(domain.prefs.height),
  weight: formatWeight(domain.prefs.weight),
  age: String(domain.prefs.age),
  limit: String(domain.prefs.limit),
  historyMaxDays: String(domain.prefs.historyMaxDays),
  historyMaxLength: String(domain.prefs.historyMaxLength),
})

const heightField = ref<FieldRef | null>(null)
const weightField = ref<FieldRef | null>(null)
const ageField = ref<FieldRef | null>(null)
const limitField = ref<FieldRef | null>(null)
const historyMaxDaysField = ref<FieldRef | null>(null)
const historyMaxLengthField = ref<FieldRef | null>(null)
const fieldRefs = {
  height: heightField,
  weight: weightField,
  age: ageField,
  limit: limitField,
  historyMaxDays: historyMaxDaysField,
  historyMaxLength: historyMaxLengthField,
}

const errors = reactive<Record<PrefsNumericField, string>>({
  height: '',
  weight: '',
  age: '',
  limit: '',
  historyMaxDays: '',
  historyMaxLength: '',
})

const heightLabel = computed(() =>
  domain.prefs.units === 'metric' ? 'Height (in cm)' : 'Height (in inches)',
)
const weightLabel = computed(() =>
  domain.prefs.units === 'metric' ? 'Weight (in kg)' : 'Weight (in lbs)',
)

function updateNumericField(field: PrefsNumericField, raw: unknown) {
  const text = raw === null || raw === undefined ? '' : String(raw)
  fields[field] = text

  const result = validatePrefsField(field, text)
  errors[field] = result.valid ? '' : result.issue.message
  if (result.valid) {
    domain.setPrefs({ [field]: result.value })
  }
}

function setGender(value: unknown) {
  if (value === 'm' || value === 'f') {
    domain.setPrefs({ gender: value as Gender })
  }
}

function setCalc(value: unknown) {
  if (value === 'widmark' || value === 'watson') {
    domain.setPrefs({ calc: value as CalcMethod })
  }
}

function setAppearance(value: unknown) {
  if (value === 'system' || value === 'light' || value === 'dark' || value === 'mojo') {
    domain.setPrefs({ theme: value as Theme })
  }
}

async function setAlarms(value: unknown) {
  if (typeof value !== 'boolean') {
    return
  }

  if (!value) {
    domain.setPrefs({ alarms: false })
    bacAlarms?.reschedule()
    return
  }

  if (!isNotificationSupported()) {
    notificationPermission.value = 'unsupported'
    domain.setPrefs({ alarms: false })
    return
  }

  // Request permission directly from the toggle gesture; browsers reject
  // prompts that are not tied to user activation.
  let next = getNotificationPermission()
  if (next === 'default') {
    try {
      next = await requestNotificationPermission()
    } catch {
      next = getNotificationPermission()
    }
    notificationPermission.value = next
  }

  domain.setPrefs({ alarms: next === 'granted' })
  bacAlarms?.reschedule()
}

function setUnits(value: unknown) {
  if (value !== 'imperial' && value !== 'metric') {
    return
  }

  const targetUnits: UnitSystem = value
  if (targetUnits === domain.prefs.units) {
    return
  }

  const converted = convertPrefsUnits(domain.prefs, targetUnits)

  domain.setPrefs({
    units: targetUnits,
    height: converted.height,
    weight: converted.weight,
  })

  if (validatePrefsField('height', fields.height).valid) {
    fields.height = String(converted.height)
  }
  if (validatePrefsField('weight', fields.weight).valid) {
    fields.weight = formatWeight(converted.weight)
  }
}

function validateAllFields(): boolean {
  let valid = true
  for (const field of NUMERIC_FIELDS) {
    const result = validatePrefsField(field, fields[field])
    errors[field] = result.valid ? '' : result.issue.message
    if (!result.valid) {
      valid = false
    }
  }
  return valid
}

function navigateAway() {
  const completingSetup = persistence.needsProfileSetup
  if (completingSetup) {
    persistence.completeProfileSetup()
    void router.push('/')
    return
  }

  const back = router.options.history.state.back
  const target = typeof back === 'string' && back.length > 0 ? back : '/'
  void router.push(target === route.fullPath ? '/' : target)
}

function focusFirstInvalidField() {
  const field = NUMERIC_FIELDS.find((name) => errors[name])
  if (!field) {
    return
  }
  fieldRefs[field].value?.$el.querySelector('input')?.focus()
}

async function done() {
  if (!validateAllFields()) {
    await nextTick()
    focusFirstInvalidField()
    return
  }
  navigateAway()
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="720">
    <v-card class="mb-4">
      <v-card-title tag="h2">About you</v-card-title>
      <v-card-text>
        <div class="text-label-large mb-2">Gender</div>
        <v-btn-toggle
          :model-value="domain.prefs.gender"
          mandatory
          divided
          role="group"
          aria-label="Gender"
          @update:model-value="setGender"
        >
          <v-btn value="m" :aria-pressed="domain.prefs.gender === 'm'">Male</v-btn>
          <v-btn value="f" :aria-pressed="domain.prefs.gender === 'f'">Female</v-btn>
        </v-btn-toggle>

        <v-text-field
          ref="heightField"
          class="mt-4 mb-3"
          :model-value="fields.height"
          :label="heightLabel"
          inputmode="decimal"
          :error-messages="errors.height || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('height', $event)"
        />
        <v-text-field
          ref="weightField"
          class="mb-3"
          :model-value="fields.weight"
          :label="weightLabel"
          inputmode="decimal"
          :error-messages="errors.weight || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('weight', $event)"
        />
        <v-text-field
          ref="ageField"
          class="mb-3"
          :model-value="fields.age"
          label="Age"
          inputmode="numeric"
          :error-messages="errors.age || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('age', $event)"
        />
      </v-card-text>
    </v-card>

    <v-card class="mb-4">
      <v-card-title tag="h2">Advanced</v-card-title>
      <v-card-text>
        <div class="text-label-large mb-2">Appearance</div>
        <v-btn-toggle
          :model-value="domain.prefs.theme"
          mandatory
          divided
          role="group"
          aria-label="Appearance"
          @update:model-value="setAppearance"
        >
          <v-btn value="system" :aria-pressed="domain.prefs.theme === 'system'">System</v-btn>
          <v-btn value="light" :aria-pressed="domain.prefs.theme === 'light'">Light</v-btn>
          <v-btn value="dark" :aria-pressed="domain.prefs.theme === 'dark'">Dark</v-btn>
        </v-btn-toggle>

        <div class="text-label-large mt-4 mb-2">Units</div>
        <v-btn-toggle
          :model-value="domain.prefs.units"
          mandatory
          divided
          role="group"
          aria-label="Units"
          @update:model-value="setUnits"
        >
          <v-btn value="imperial" :aria-pressed="domain.prefs.units === 'imperial'">Imperial</v-btn>
          <v-btn value="metric" :aria-pressed="domain.prefs.units === 'metric'">Metric</v-btn>
        </v-btn-toggle>

        <v-text-field
          ref="limitField"
          class="mt-4 mb-3"
          :model-value="fields.limit"
          label="Limit"
          inputmode="decimal"
          :error-messages="errors.limit || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('limit', $event)"
        />

        <div class="text-label-large mb-2">Calc method</div>
        <v-btn-toggle
          :model-value="domain.prefs.calc"
          mandatory
          divided
          role="group"
          aria-label="Calc method"
          @update:model-value="setCalc"
        >
          <v-btn value="widmark" :aria-pressed="domain.prefs.calc === 'widmark'">Widmark</v-btn>
          <v-btn value="watson" :aria-pressed="domain.prefs.calc === 'watson'">Watson</v-btn>
        </v-btn-toggle>

        <v-text-field
          ref="historyMaxDaysField"
          class="mt-4 mb-3"
          :model-value="fields.historyMaxDays"
          label="Max history days"
          inputmode="numeric"
          :error-messages="errors.historyMaxDays || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('historyMaxDays', $event)"
        />
        <v-text-field
          ref="historyMaxLengthField"
          class="mb-3"
          :model-value="fields.historyMaxLength"
          label="Max history items"
          inputmode="numeric"
          :error-messages="errors.historyMaxLength || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('historyMaxLength', $event)"
        />

        <v-switch
          class="mt-2"
          :model-value="alarmsSwitchValue"
          :disabled="alarmsSwitchDisabled"
          label="Alarms"
          color="primary"
          hide-details
          @update:model-value="setAlarms"
        />
        <div class="text-body-small mt-1" role="status" aria-live="polite" aria-atomic="true">
          {{ alarmStatus }}
        </div>
      </v-card-text>
    </v-card>

    <v-btn color="primary" size="large" block @click="done">Done</v-btn>
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="Preferences actions"
    class="prefs-bottom-navigation"
  >
    <v-btn value="back" @click="navigateAway">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.prefs-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
