<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { ImportedDrink } from '../domain/favorites'

const props = defineProps<{
  modelValue: boolean
  newDrinks: ImportedDrink[]
  updatedDrinks: ImportedDrink[]
  importNew: boolean
  importUpdated: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  import: [selection: { importNew: boolean; importUpdated: boolean }]
}>()

const includeNew = ref(props.importNew)
const includeUpdated = ref(props.importUpdated)

const newCount = computed(() => props.newDrinks.length)
const updatedCount = computed(() => props.updatedDrinks.length)
const canImport = computed(
  () =>
    (newCount.value > 0 && includeNew.value) || (updatedCount.value > 0 && includeUpdated.value),
)

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      includeNew.value = props.importNew
      includeUpdated.value = props.importUpdated
    }
  },
  { immediate: true },
)

function cancel() {
  emit('update:modelValue', false)
}

function submit() {
  if (!canImport.value) {
    return
  }

  emit('import', { importNew: includeNew.value, importUpdated: includeUpdated.value })
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="480"
    aria-labelledby="import-drinks-title"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title id="import-drinks-title" tag="h2">Updates found!</v-card-title>
      <v-card-text>
        <v-checkbox
          v-model="includeNew"
          :label="`${newCount} new ${newCount === 1 ? 'drink' : 'drinks'}`"
          :disabled="newCount === 0"
          hide-details
        />
        <v-checkbox
          v-model="includeUpdated"
          :label="`${updatedCount} updated ${updatedCount === 1 ? 'drink' : 'drinks'}`"
          :disabled="updatedCount === 0"
          hide-details
        />
        <p class="text-body-medium mt-2">Existing serving volumes and units are preserved.</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="cancel">Cancel</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!canImport" @click="submit">
          Import selected
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
