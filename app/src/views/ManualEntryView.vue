<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { findManualTopic } from '../manual/topics'
import { navigateBack } from '../router'

const route = useRoute()
const router = useRouter()

const topic = computed(() => findManualTopic(route.params.slug))

function goBack() {
  navigateBack(router, { name: 'help' }, { replaceFallback: true })
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="720">
    <v-card v-if="topic">
      <v-card-title tag="h2" class="text-wrap">{{ topic.title }}</v-card-title>
      <v-card-text class="manual-prose">
        <component :is="topic.component" />
      </v-card-text>
    </v-card>

    <v-card v-else>
      <v-card-title tag="h2" class="text-wrap">Manual topic not found</v-card-title>
      <v-card-text>
        <p class="mb-4">The User Manual topic you requested does not exist.</p>
        <v-btn :to="{ name: 'help' }" variant="tonal">Back to User Manual</v-btn>
      </v-card-text>
    </v-card>
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="Manual topic actions"
    class="manual-bottom-navigation"
  >
    <v-btn value="back" @click="goBack">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.manual-prose {
  line-height: 1.6;
}

.manual-prose :deep(p),
.manual-prose :deep(ul),
.manual-prose :deep(ol) {
  margin-bottom: 0.875rem;
}

.manual-prose :deep(p:last-child),
.manual-prose :deep(ul:last-child),
.manual-prose :deep(ol:last-child) {
  margin-bottom: 0;
}

.manual-prose :deep(h3) {
  margin-top: 1.25rem;
  margin-bottom: 0.5rem;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.35;
}

.manual-prose :deep(h3:first-child) {
  margin-top: 0;
}

.manual-prose :deep(ul),
.manual-prose :deep(ol) {
  padding-left: 1.5rem;
}

.manual-prose :deep(li + li) {
  margin-top: 0.375rem;
}

.manual-prose :deep(a) {
  color: rgb(var(--v-theme-primary));
  text-decoration: underline;
}

.manual-prose :deep(code) {
  font-size: 0.9em;
}

.manual-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
