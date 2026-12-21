<script setup lang="ts">
import { computed } from 'vue'

import { formatBac } from '../domain/formatting'
import { timeToLimit, timeToZero } from '../domain/history'
import { useDomainStore } from '../stores/domain'

const domain = useDomainStore()

const atOrAboveLimit = computed(() => domain.state.bac >= domain.prefs.limit)
</script>

<template>
  <v-card>
    <v-card-title tag="h2" class="text-wrap">Current Status (Estimated)</v-card-title>
    <v-card-text>
      <div class="d-flex flex-wrap align-center justify-space-between ga-3 mb-4">
        <div>
          <div class="text-label-large">B.A.C.</div>
          <div
            class="text-display-small font-weight-bold"
            :class="{ 'text-error': atOrAboveLimit }"
          >
            {{ formatBac(domain.state.bac) }}
          </div>
        </div>
        <v-chip v-if="atOrAboveLimit" color="error" variant="tonal" class="flex-shrink-0">
          At or above your limit
        </v-chip>
      </div>

      <v-row>
        <v-col cols="6">
          <div class="text-label-large">Time to limit</div>
          <div class="text-headline-small">{{ timeToLimit(domain.state, domain.prefs) }}</div>
        </v-col>
        <v-col cols="6">
          <div class="text-label-large">Time to zero</div>
          <div class="text-headline-small">{{ timeToZero(domain.state) }}</div>
        </v-col>
      </v-row>
    </v-card-text>
  </v-card>
</template>
