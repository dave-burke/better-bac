<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import CurrentStatusCard from '../components/CurrentStatusCard.vue'
import DrinkHistoryList from '../components/DrinkHistoryList.vue'
import { useBacRefresh } from '../composables/useBacRefresh'
import type { Drink } from '../domain/types'
import { useDomainStore } from '../stores/domain'
import { useDrinkTemplateStore } from '../stores/drinkTemplate'

const UNDO_TIMEOUT_MS = 6_000

const router = useRouter()
const domain = useDomainStore()
const templateStore = useDrinkTemplateStore()
const lastDeleted = ref<Drink | null>(null)
const undoVisible = ref(false)

useBacRefresh()

function addDrink() {
  templateStore.clearTemplate()
  void router.push('/favorites')
}

function addAgain(drink: Drink) {
  templateStore.setTemplate({
    name: drink.name,
    abv: drink.abv,
    vol: drink.vol,
    units: drink.units,
  })
  void router.push('/drinks/new')
}

function editDrink(index: number) {
  void router.push({ name: 'drink-edit', params: { index } })
}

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
    <DrinkHistoryList
      :drinks="domain.state.drinks"
      @delete="deleteDrink"
      @add-again="addAgain"
      @edit="editDrink"
    />
  </v-container>

  <v-snackbar
    v-model="undoVisible"
    :timeout="UNDO_TIMEOUT_MS"
    location="bottom"
    role="status"
    aria-live="polite"
    aria-atomic="true"
  >
    <span v-if="lastDeleted">Deleted {{ lastDeleted.name }}.</span>
    <template #actions>
      <v-btn variant="text" @click="undoDelete">Undo</v-btn>
    </template>
  </v-snackbar>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="Main actions"
    class="main-bottom-navigation"
  >
    <v-btn value="add" @click="addDrink">
      <v-icon icon="mdi-plus" />
      <span>Add</span>
    </v-btn>
    <v-btn value="graph" @click="router.push({ name: 'graph' })">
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
