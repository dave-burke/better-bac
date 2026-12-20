<script setup lang="ts">
import { ref } from 'vue'

import CurrentStatusCard from '../components/CurrentStatusCard.vue'
import DrinkHistoryList from '../components/DrinkHistoryList.vue'
import { useBacRefresh } from '../composables/useBacRefresh'
import type { Drink } from '../domain/types'
import { useDomainStore } from '../stores/domain'

const UNDO_TIMEOUT_MS = 6_000

const domain = useDomainStore()
const lastDeleted = ref<Drink | null>(null)
const undoVisible = ref(false)

useBacRefresh()

function deleteDrink(index: number) {
  const drink = domain.state.drinks[index]
  if (!drink) {
    return
  }

  lastDeleted.value = { ...drink }
  domain.removeDrinkAt(index)
  undoVisible.value = true
}

function undoDelete() {
  if (!lastDeleted.value) {
    return
  }

  domain.restoreDrink(lastDeleted.value)
  undoVisible.value = false
  lastDeleted.value = null
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="720">
    <CurrentStatusCard class="mb-4" />
    <DrinkHistoryList :drinks="domain.state.drinks" @delete="deleteDrink" />
  </v-container>

  <v-snackbar v-model="undoVisible" :timeout="UNDO_TIMEOUT_MS" location="bottom">
    <span v-if="lastDeleted">Deleted {{ lastDeleted.name }}.</span>
    <template #actions>
      <v-btn variant="text" @click="undoDelete">Undo</v-btn>
    </template>
  </v-snackbar>

  <v-bottom-navigation
    grow
    role="navigation"
    aria-label="Main actions"
    class="main-bottom-navigation"
  >
    <v-btn disabled value="add">
      <v-icon icon="mdi-plus" />
      <span>Add</span>
    </v-btn>
    <v-btn disabled value="graph">
      <v-icon icon="mdi-chart-line" />
      <span>Graph</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.main-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
