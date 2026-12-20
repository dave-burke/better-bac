<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { CalcMethod, Gender, Theme, UnitSystem } from '../domain/types'
import { convertPrefsUnits, validatePrefsField, type PrefsNumericField } from '../domain/validation'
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

const route = useRoute()
const router = useRouter()
const domain = useDomainStore()
const persistence = usePersistenceStore()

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

function setAlarms(value: unknown) {
  if (typeof value === 'boolean') {
    domain.setPrefs({ alarms: value })
  }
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

function done() {
  if (!validateAllFields()) {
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
          aria-label="Gender"
          @update:model-value="setGender"
        >
          <v-btn value="m">Male</v-btn>
          <v-btn value="f">Female</v-btn>
        </v-btn-toggle>

        <v-text-field
          class="mt-4 mb-3"
          :model-value="fields.height"
          :label="heightLabel"
          inputmode="decimal"
          :error-messages="errors.height || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('height', $event)"
        />
        <v-text-field
          class="mb-3"
          :model-value="fields.weight"
          :label="weightLabel"
          inputmode="decimal"
          :error-messages="errors.weight || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('weight', $event)"
        />
        <v-text-field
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
          divided
          aria-label="Appearance"
          @update:model-value="setAppearance"
        >
          <v-btn value="system">System</v-btn>
          <v-btn value="light">Light</v-btn>
          <v-btn value="dark">Dark</v-btn>
        </v-btn-toggle>

        <div class="text-label-large mt-4 mb-2">Units</div>
        <v-btn-toggle
          :model-value="domain.prefs.units"
          mandatory
          divided
          aria-label="Units"
          @update:model-value="setUnits"
        >
          <v-btn value="imperial">Imperial</v-btn>
          <v-btn value="metric">Metric</v-btn>
        </v-btn-toggle>

        <v-text-field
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
          aria-label="Calc method"
          @update:model-value="setCalc"
        >
          <v-btn value="widmark">Widmark</v-btn>
          <v-btn value="watson">Watson</v-btn>
        </v-btn-toggle>

        <v-text-field
          class="mt-4 mb-3"
          :model-value="fields.historyMaxDays"
          label="Max history days"
          inputmode="numeric"
          :error-messages="errors.historyMaxDays || undefined"
          hide-details="auto"
          @update:model-value="updateNumericField('historyMaxDays', $event)"
        />
        <v-text-field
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
          :model-value="domain.prefs.alarms"
          label="Alarms"
          color="primary"
          hide-details
          @update:model-value="setAlarms"
        />
      </v-card-text>
    </v-card>

    <v-btn color="primary" size="large" block @click="done">Done</v-btn>
  </v-container>

  <v-bottom-navigation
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
