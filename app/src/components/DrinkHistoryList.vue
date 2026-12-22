<script setup lang="ts">
import { computed, useId } from 'vue'

import { formatAbv, formatBac, formatDateTime, formatName, formatVol } from '../domain/formatting'
import { divideHistory, formatBacDelta, formatTimeToProcess } from '../domain/history'
import type { Drink, HistoryStatus } from '../domain/types'

const props = defineProps<{
  drinks: Drink[]
}>()

const emit = defineEmits<{
  delete: [index: number]
  addAgain: [drink: Drink]
  edit: [index: number]
}>()

const GROUP_ORDER: HistoryStatus[] = ['In your system', 'Out of your system']

const id = useId()
const hasDrinks = computed(() => props.drinks.length > 0)

/** Non-empty history groups. Entries keep their index in `drinks` for editing and deletion. */
const groups = computed(() => {
  const entries = props.drinks.map((drink, index) => ({ drink, index }))
  return GROUP_ORDER.map((status, groupIndex) => ({
    status,
    headingId: `${id}-group-${groupIndex}`,
    entries: entries.filter(({ drink }) => divideHistory(drink) === status),
  })).filter((group) => group.entries.length > 0)
})

function drinkDateTime(drink: Drink): string {
  return formatDateTime(Temporal.Instant.fromEpochMilliseconds(drink.time))
}

function timeLeftInSystem(drink: Drink): string {
  return formatTimeToProcess(props.drinks, drink)
}
</script>

<template>
  <v-card>
    <v-card-title tag="h2" class="text-wrap">Drinks you've had</v-card-title>

    <v-card-text v-if="!hasDrinks" class="text-medium-emphasis">
      No drinks recorded yet.
    </v-card-text>

    <div v-else class="mb-4">
      <section v-for="group in groups" :key="group.status">
        <h3 :id="group.headingId" class="group-divider text-label-large font-weight-bold py-2">
          {{ group.status }}
        </h3>

        <v-list class="py-0" role="list" :aria-labelledby="group.headingId">
          <v-list-item
            v-for="{ drink, index } in group.entries"
            :key="`${drink.time}-${index}`"
            class="drink-row"
            role="listitem"
          >
            <div :class="{ 'text-medium-emphasis': drink.bac === 0 }">
              <div class="d-flex flex-wrap justify-space-between align-start ga-2">
                <div class="text-title-medium font-weight-medium drink-name">
                  {{ formatName(drink.name) }}
                </div>
                <div class="text-body-small text-medium-emphasis text-no-wrap flex-shrink-0">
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
            </div>

            <template #append>
              <v-menu>
                <template #activator="{ props: activatorProps }">
                  <v-btn
                    v-bind="activatorProps"
                    icon="mdi-dots-vertical"
                    variant="text"
                    size="small"
                    class="drink-actions"
                    :aria-label="`Actions for ${drink.name}`"
                  />
                </template>

                <v-list role="menu" aria-label="Drink actions">
                  <v-list-item role="menuitem" title="Add again" @click="emit('addAgain', drink)" />
                  <v-list-item role="menuitem" title="Edit" @click="emit('edit', index)" />
                  <v-divider role="separator" />
                  <v-list-item role="menuitem" title="Delete" @click="emit('delete', index)" />
                </v-list>
              </v-menu>
            </template>
          </v-list-item>
        </v-list>
      </section>
    </div>
  </v-card>
</template>

<style scoped>
.group-divider {
  display: flex;
  align-items: center;
  gap: 8px;
  color: rgb(var(--v-theme-link));
  text-transform: uppercase;
}

.group-divider::before,
.group-divider::after {
  content: '';
  height: 4px;
  background: rgb(var(--v-theme-primary));
}

.group-divider::before {
  width: 12px;
}

.group-divider::after {
  flex: 1;
}

.drink-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.drink-actions {
  min-width: 44px;
  min-height: 44px;
}
</style>
