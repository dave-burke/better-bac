<script setup lang="ts">
import { ref, watch } from 'vue'

import { validateImportUrl } from '../domain/favorites'

const props = defineProps<{
  modelValue: boolean
  initialUrl: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  import: [url: string]
}>()

const url = ref(props.initialUrl)
const errorMessage = ref('')

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      url.value = props.initialUrl
      errorMessage.value = ''
    }
  },
  { immediate: true },
)

function validate() {
  errorMessage.value = validateImportUrl(url.value)
    ? ''
    : 'Enter a valid URL starting with http:// or https://'
}

function cancel() {
  emit('update:modelValue', false)
}

function submit() {
  validate()
  if (errorMessage.value) {
    return
  }

  emit('import', url.value.trim())
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="480"
    aria-labelledby="import-custom-url-title"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title id="import-custom-url-title" tag="h2">Import from custom URL</v-card-title>
      <v-card-text>
        <v-text-field
          v-model="url"
          label="URL"
          placeholder="https://example.com/drinks.json"
          autocomplete="off"
          :error-messages="errorMessage || undefined"
          hide-details="auto"
          @update:model-value="validate"
          @keyup.enter="submit"
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="cancel">Cancel</v-btn>
        <v-btn color="primary" variant="flat" @click="submit">Import</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
