<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import { calcBacIncrease, calcTimeTo, roundBac } from '../domain/bac'
import { systemClock, systemTimeZone, type Clock } from '../domain/clock'
import { mlToOz, ozToMl } from '../domain/conversions'
import { resolvePastDateTime, resolvePastTime } from '../domain/drinkTime'
import type { DrinkDraft, DrinkUnits, Prefs } from '../domain/types'
import { toNumber, validateDrink } from '../domain/validation'

export interface DrinkFormValues {
  name: string
  abv: number
  vol: number
  units: DrinkUnits
  /** Present when editing a logged drink; adds the date field. */
  time?: number
}

type ValidatableForm = {
  validate: () => Promise<{ valid: boolean }>
}

type FieldRef = {
  $el: HTMLElement
  validate: () => Promise<unknown>
}

const props = withDefaults(
  defineProps<{
    initial?: DrinkFormValues | null
    prefs: Prefs
    submitLabel: string
    clock?: Clock
    timeZone?: string
  }>(),
  {
    initial: null,
    clock: systemClock,
    timeZone: systemTimeZone,
  },
)

const emit = defineEmits<{
  submit: [draft: DrinkDraft]
  cancel: []
}>()

const formRef = ref<ValidatableForm | null>(null)
const nameField = ref<FieldRef | null>(null)
const abvField = ref<FieldRef | null>(null)
const volumeField = ref<FieldRef | null>(null)
const dateField = ref<FieldRef | null>(null)
const timeField = ref<FieldRef | null>(null)

const name = ref(props.initial?.name ?? '')
const abv = ref(props.initial ? String(props.initial.abv) : '')
const vol = ref(props.initial ? String(props.initial.vol) : '')
const units = ref<DrinkUnits>(
  props.initial?.units ?? (props.prefs.units === 'metric' ? 'ml' : 'oz'),
)
const originalTime = props.initial?.time
const isEditing = originalTime !== undefined
const startsAt = (
  originalTime === undefined ? props.clock() : Temporal.Instant.fromEpochMilliseconds(originalTime)
).toZonedDateTimeISO(props.timeZone)
const dateText = ref(startsAt.toPlainDate().toString())
const timeText = ref(startsAt.toPlainTime().toString({ smallestUnit: 'minute' }))
/** Set once the user changes the date or time. */
const timeEdited = ref(false)

function today(): Temporal.PlainDate {
  return props.clock().toZonedDateTimeISO(props.timeZone).toPlainDate()
}

function parseDate(): Temporal.PlainDate | null {
  try {
    return Temporal.PlainDate.from(dateText.value)
  } catch {
    return null
  }
}

function parseTime(): Temporal.PlainTime | null {
  try {
    return Temporal.PlainTime.from(timeText.value)
  } catch {
    return null
  }
}

function focusField(field: FieldRef | null, select = false) {
  const input = field?.$el.querySelector('input')
  if (!input) {
    return
  }
  input.focus()
  if (select) {
    input.select()
  }
}

function focusFirstInvalidField(invalidNames: string[]) {
  const fields = [
    { name: 'name', ref: nameField },
    { name: 'abv', ref: abvField },
    { name: 'vol', ref: volumeField },
    { name: 'date', ref: dateField },
    { name: 'time', ref: timeField },
  ] as const
  const invalid = fields.find(({ name }) => invalidNames.includes(name))
  focusField(invalid?.ref.value ?? nameField.value)
}

onMounted(() => {
  nextTick(() => {
    if (props.initial) {
      focusField(volumeField.value, true)
    } else {
      focusField(nameField.value)
    }
  })
})

watch(units, (nextUnits, previousUnits) => {
  if (nextUnits === previousUnits || (nextUnits !== 'oz' && nextUnits !== 'ml')) {
    return
  }

  const currentVolume = toNumber(vol.value)
  if (vol.value.trim() === '' || !Number.isFinite(currentVolume) || currentVolume <= 0) {
    vol.value = ''
    return
  }

  vol.value = String(nextUnits === 'ml' ? ozToMl(currentVolume) : mlToOz(currentVolume))
})

function candidate() {
  return {
    name: name.value,
    abv: abv.value,
    vol: vol.value,
    units: units.value,
  }
}

function fieldRule(field: string) {
  return () => {
    const result = validateDrink(candidate())
    return result.issues.find((issue) => issue.field === field)?.message ?? true
  }
}

function dateRule() {
  const date = parseDate()
  if (!date) {
    return 'Drink date was invalid'
  }
  if (timeEdited.value && Temporal.PlainDate.compare(date, today()) > 0) {
    return 'Drink date is in the future'
  }
  return true
}

function timeRule() {
  const time = parseTime()
  if (!time) {
    return 'Drink time was invalid'
  }
  // A future date is reported on the date field instead.
  const date = isEditing && timeEdited.value && dateRule() === true ? parseDate() : null
  if (date && resolvePastDateTime(date, time, props.clock, props.timeZone) === null) {
    return 'Drink time is in the future'
  }
  return true
}

const nameRules = [fieldRule('name')]
const abvRules = [fieldRule('abv')]
const volumeRules = [fieldRule('vol')]
const dateRules = [dateRule]
const timeRules = [timeRule]

// Fields only revalidate on their own input, but the time error depends on the date.
watch(dateText, () => timeField.value?.validate())

const showYesterdayHint = computed(() => {
  if (isEditing || !timeEdited.value) {
    return false
  }
  const time = parseTime()
  return time !== null && resolvePastTime(time, props.clock, props.timeZone).isYesterday
})

const previewText = computed(() => {
  if (abv.value.trim() === '' || vol.value.trim() === '') {
    return ''
  }

  const abvValue = toNumber(abv.value)
  const volValue = toNumber(vol.value)
  if (!Number.isFinite(abvValue) || !Number.isFinite(volValue)) {
    return ''
  }
  if (abvValue <= 0 || abvValue > 100 || volValue <= 0) {
    return ''
  }

  const bacDelta = roundBac(
    calcBacIncrease(props.prefs, { abv: abvValue, vol: volValue, units: units.value }),
  )
  const timeDelta = calcTimeTo(bacDelta, 0)
  return `As of the time selected above, this drink will add ${bacDelta} to your BAC, and ${timeDelta} to the time it takes your BAC to reach zero.`
})

function submittedTime(): number | null {
  if (!timeEdited.value) {
    return originalTime ?? props.clock().epochMilliseconds
  }
  const time = parseTime()
  if (!time) {
    return null
  }
  if (!isEditing) {
    return resolvePastTime(time, props.clock, props.timeZone).time
  }
  const date = parseDate()
  return date ? resolvePastDateTime(date, time, props.clock, props.timeZone) : null
}

async function onSubmit() {
  const validation = await formRef.value?.validate()
  const time = submittedTime()
  const result = validateDrink({ ...candidate(), time: time ?? undefined })
  if (time === null || !validation?.valid || !result.valid || !result.drink) {
    const invalidNames = result.issues.map((issue) => issue.field)
    if (isEditing && dateRule() !== true) {
      invalidNames.push('date')
    }
    if (timeRule() !== true) {
      invalidNames.push('time')
    }
    await nextTick()
    focusFirstInvalidField(invalidNames)
    return
  }

  emit('submit', result.drink)
}
</script>

<template>
  <v-form ref="formRef" @submit.prevent="onSubmit">
    <v-text-field
      ref="nameField"
      v-model="name"
      label="Name"
      autocomplete="off"
      :rules="nameRules"
    />

    <v-text-field
      ref="abvField"
      v-model="abv"
      label="A.B.V."
      suffix="%"
      inputmode="decimal"
      :rules="abvRules"
    />

    <div class="d-flex flex-wrap align-start ga-3">
      <v-text-field
        ref="volumeField"
        v-model="vol"
        label="Volume"
        inputmode="decimal"
        class="flex-grow-1 volume-field"
        :rules="volumeRules"
      />

      <v-btn-toggle
        v-model="units"
        mandatory
        variant="outlined"
        class="mt-2 flex-shrink-0"
        role="group"
        aria-label="Volume units"
      >
        <v-btn value="oz" type="button" :aria-pressed="units === 'oz'">oz</v-btn>
        <v-btn value="ml" type="button" :aria-pressed="units === 'ml'">ml</v-btn>
      </v-btn-toggle>
    </div>

    <v-text-field
      v-if="isEditing"
      ref="dateField"
      v-model="dateText"
      label="Date"
      type="date"
      :max="today().toString()"
      :rules="dateRules"
      @update:model-value="timeEdited = true"
    />

    <v-text-field
      ref="timeField"
      v-model="timeText"
      label="Time"
      type="time"
      :rules="timeRules"
      :hint="showYesterdayHint ? 'Yesterday' : ''"
      :persistent-hint="showYesterdayHint"
      @update:model-value="timeEdited = true"
    />

    <p class="text-body-medium mt-2" role="status" aria-live="polite" aria-atomic="true">
      {{ previewText }}
    </p>

    <div class="d-flex ga-3 mt-6">
      <v-btn type="submit" color="primary">{{ submitLabel }}</v-btn>
      <v-btn type="button" variant="text" @click="emit('cancel')">Cancel</v-btn>
    </div>
  </v-form>
</template>

<style scoped>
.volume-field {
  min-width: 0;
}
</style>
