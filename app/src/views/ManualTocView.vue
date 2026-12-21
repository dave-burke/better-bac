<script setup lang="ts">
import { useRouter } from 'vue-router'

import { MANUAL_TOPICS } from '../manual/topics'
import { navigateBack } from '../router'

const router = useRouter()

function goBack() {
  navigateBack(router, '/')
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="720">
    <v-card>
      <v-card-title tag="h2">User Manual</v-card-title>
      <v-list class="py-0" role="navigation" aria-label="User Manual topics">
        <v-list-item
          v-for="topic in MANUAL_TOPICS"
          :key="topic.slug"
          :to="{ name: 'manual-entry', params: { slug: topic.slug } }"
          :title="topic.title"
          append-icon="mdi-chevron-right"
        />
      </v-list>
    </v-card>
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="User manual actions"
    class="manual-bottom-navigation"
  >
    <v-btn value="back" @click="goBack">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.manual-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
