<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'

import { usePersistenceStore } from '../stores/persistence'

// Keeps persistence recovery and warning UI out of the application shell.
const persistence = usePersistenceStore()

async function focusStateHeading() {
  if (persistence.startupState === 'ready') {
    return
  }
  await nextTick()
  document.querySelector<HTMLElement>('[data-startup-heading]')?.focus()
}

onMounted(focusStateHeading)
watch(() => persistence.startupState, focusStateHeading, { flush: 'post' })
</script>

<template>
  <v-container
    v-if="persistence.startupState === 'corrupt'"
    class="py-8"
    role="alertdialog"
    aria-labelledby="recovery-title"
    aria-describedby="recovery-description"
  >
    <v-card>
      <v-card-title
        id="recovery-title"
        tag="h1"
        class="text-headline-small"
        tabindex="-1"
        data-startup-heading
      >
        Saved data needs attention
      </v-card-title>
      <v-card-text id="recovery-description">
        <p class="mb-4">
          The saved data for Better BAC could not be read. You can replace it with fresh defaults,
          or stop and leave it untouched.
        </p>
        <p class="text-error font-weight-medium">
          Overwriting permanently erases all existing saved data.
        </p>
      </v-card-text>
      <v-card-actions>
        <v-btn color="error" @click="persistence.confirmOverwriteWithDefaults()">
          Overwrite with defaults
        </v-btn>
        <v-btn @click="persistence.haltStartup()">Stop</v-btn>
      </v-card-actions>
    </v-card>
  </v-container>

  <v-container v-else-if="persistence.startupState === 'halted'" class="py-8">
    <h1 class="text-headline-medium mb-4" tabindex="-1" data-startup-heading>Startup stopped</h1>
    <p>Your saved data was left untouched. Reload to try again.</p>
  </v-container>

  <v-container
    v-else-if="persistence.startupState === 'newer-version'"
    class="py-8"
    role="alert"
    aria-labelledby="newer-title"
    aria-describedby="newer-description"
  >
    <v-card>
      <v-card-title
        id="newer-title"
        tag="h1"
        class="text-headline-small"
        tabindex="-1"
        data-startup-heading
      >
        Newer saved data detected
      </v-card-title>
      <v-card-text id="newer-description">
        <p>
          This saved data uses schema version {{ persistence.storedVersion }}, but this app supports
          up to version {{ persistence.supportedVersion }}. Your saved data was left untouched.
        </p>
      </v-card-text>
    </v-card>
  </v-container>

  <template v-else>
    <v-alert
      v-if="persistence.warning"
      type="warning"
      class="ma-4"
      closable
      @click:close="persistence.dismissWarning()"
    >
      {{ persistence.warning.message }}
    </v-alert>
    <slot />
  </template>
</template>
