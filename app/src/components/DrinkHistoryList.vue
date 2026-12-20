<script setup lang="ts">
import { computed } from 'vue'

import { formatAbv, formatBac, formatDateTime, formatName, formatVol } from '../domain/formatting'
import { divideHistory, formatBacDelta, formatTimeToProcess } from '../domain/history'
import type { Drink } from '../domain/types'

const props = defineProps<{
  drinks: Drink[]
}>()

const emit = defineEmits<{
  delete: [index: number]
  addAgain: [drink: Drink]
}>()

const hasDrinks = computed(() => props.drinks.length > 0)

function showDivider(index: number): boolean {
  if (index === 0) {
    return true
  }
  return divideHistory(props.drinks[index]) !== divideHistory(props.drinks[index - 1])
}

function drinkDateTime(drink: Drink): string {
  return formatDateTime(Temporal.Instant.fromEpochMilliseconds(drink.time))
}

function timeLeftInSystem(drink: Drink): string {
  return formatTimeToProcess(props.drinks, drink)
}
</script>

<template>
  <v-card>
    <v-card-title>Drinks you've had</v-card-title>

    <v-card-text v-if="!hasDrinks" class="text-medium-emphasis">
      No drinks recorded yet.
    </v-card-text>

    <v-list v-else class="py-0">
      <template v-for="(drink, index) in drinks" :key="`${drink.time}-${index}`">
        <v-list-subheader v-if="showDivider(index)" class="text-label-large font-weight-medium">
          {{ divideHistory(drink) }}
        </v-list-subheader>

        <v-list-item class="drink-row">
          <div class="d-flex justify-space-between align-start ga-3">
            <div class="text-title-medium font-weight-medium">
              {{ formatName(drink.name) }}
            </div>
            <div class="text-body-small text-medium-emphasis text-no-wrap">
              {{ drinkDateTime(drink) }}
            </div>
          </div>
          <div class="text-body-medium">
            {{ formatVol(drink.vol, drink) }} / {{ formatAbv(drink.abv) }} /
            {{ formatBac(drink.origBac) }}
          </div>
          <div class="text-body-small">BAC change when added: {{ formatBacDelta(drink) }}</div>
          <div v-if="timeLeftInSystem(drink)" class="text-body-small">
            {{ timeLeftInSystem(drink) }}
          </div>

          <template #append>
            <v-menu>
              <template #activator="{ props: activatorProps }">
                <v-btn
                  v-bind="activatorProps"
                  icon="mdi-dots-vertical"
                  variant="text"
                  size="small"
                  :aria-label="`Actions for ${drink.name}`"
                />
              </template>

              <v-list role="menu" aria-label="Drink actions">
                <v-list-item role="menuitem" title="Add again" @click="emit('addAgain', drink)" />
                <v-list-item role="menuitem" title="Edit" disabled aria-disabled="true" />
                <v-divider role="separator" />
                <v-list-item role="menuitem" title="Delete" @click="emit('delete', index)" />
              </v-list>
            </v-menu>
          </template>
        </v-list-item>
      </template>
    </v-list>
  </v-card>
</template>
