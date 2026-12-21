<script setup lang="ts">
defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: []
}>()

function cancel() {
  emit('update:modelValue', false)
}

function confirm() {
  emit('confirm')
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="420"
    aria-labelledby="clear-favorites-title"
    aria-describedby="clear-favorites-description"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title id="clear-favorites-title" tag="h2">Clear saved drinks</v-card-title>
      <v-card-text id="clear-favorites-description">
        Are you sure you want to clear all your saved drinks?
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="cancel">Cancel</v-btn>
        <v-btn color="error" variant="flat" @click="confirm">Clear all</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
