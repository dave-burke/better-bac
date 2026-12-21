<script setup lang="ts">
import { useRouter } from 'vue-router'

import DrinkForm from '../components/DrinkForm.vue'
import type { DrinkDraft } from '../domain/types'
import { useDomainStore } from '../stores/domain'
import { useDrinkTemplateStore } from '../stores/drinkTemplate'

const router = useRouter()
const domain = useDomainStore()
const templateStore = useDrinkTemplateStore()
const template = templateStore.consumeTemplate()

function goBack() {
  if (router.options.history.state.back) {
    router.back()
    return
  }
  void router.push('/')
}

function onSubmit(draft: DrinkDraft) {
  domain.logDrink(draft)
  void router.push('/')
}
</script>

<template>
  <v-container class="py-4 pb-12" max-width="720">
    <h2 class="text-headline-small mb-4">Add a drink</h2>
    <DrinkForm
      :initial="template"
      :prefs="domain.prefs"
      submit-label="Add Drink"
      @submit="onSubmit"
      @cancel="goBack"
    />
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="Custom drink actions"
    class="custom-drink-bottom-navigation"
  >
    <v-btn value="back" @click="goBack">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.custom-drink-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
