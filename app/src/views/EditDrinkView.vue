<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

import DrinkForm, { type DrinkFormValues } from '../components/DrinkForm.vue'
import type { DrinkDraft } from '../domain/types'
import { navigateBack } from '../router'
import { useDomainStore } from '../stores/domain'

const route = useRoute()
const router = useRouter()
const domain = useDomainStore()

// The list index identifies the drink, captured once for the life of the form.
const index = Number(route.params.index)
const drink = domain.state.drinks[index]
const initial: DrinkFormValues | null = drink
  ? {
      name: drink.name,
      abv: drink.abv,
      vol: drink.vol,
      units: drink.units,
      time: drink.time,
    }
  : null

if (!initial) {
  void router.replace('/')
}

function goBack() {
  navigateBack(router)
}

function onSubmit(draft: DrinkDraft) {
  domain.updateDrinkAt(index, draft)
  goBack()
}
</script>

<template>
  <template v-if="initial">
    <v-container class="py-4 pb-12" max-width="720">
      <h2 class="text-headline-small mb-4">Edit drink</h2>
      <DrinkForm
        :initial="initial"
        :prefs="domain.prefs"
        submit-label="Save"
        @submit="onSubmit"
        @cancel="goBack"
      />
    </v-container>

    <v-bottom-navigation
      tag="nav"
      grow
      role="navigation"
      aria-label="Edit drink actions"
      class="edit-drink-bottom-navigation"
    >
      <v-btn value="back" @click="goBack">
        <v-icon icon="mdi-arrow-left" />
        <span>Back</span>
      </v-btn>
    </v-bottom-navigation>
  </template>
</template>

<style scoped>
.edit-drink-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
