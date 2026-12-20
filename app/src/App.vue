<script setup lang="ts">
import { computed, provide, ref, shallowRef, watch, type ComputedRef } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'

import ClearDrinksDialog from './components/ClearDrinksDialog.vue'
import PersistenceGate from './components/PersistenceGate.vue'
import { bacAlarmsKey, useBacAlarms } from './composables/useBacAlarms'
import { overflowMenuRegistryKey, type OverflowMenuItem } from './composables/useOverflowMenu'
import { useThemeSync } from './composables/useThemeSync'
import { useDomainStore } from './stores/domain'
import { usePersistenceStore } from './stores/persistence'

const route = useRoute()
const router = useRouter()
const domain = useDomainStore()
const persistence = usePersistenceStore()
const clearDialogVisible = ref(false)

useThemeSync()

const isReady = computed(() => persistence.startupState === 'ready')
const bacAlarms = useBacAlarms({ enabled: () => isReady.value })
const { activeAlert: alarmAlert, dismissAlert } = bacAlarms
provide(bacAlarmsKey, bacAlarms)

const isMainRoute = computed(() => route.name === 'home')
const isPrefsRoute = computed(() => route.name === 'prefs')
const isHelpRoute = computed(() => route.name === 'help')
const isAboutRoute = computed(() => route.name === 'about')
const hasDrinks = computed(() => domain.state.drinks.length > 0)

// Views register their own actions here so dialog state stays with the view
// while the shared app bar renders the menu.
const overflowSources = shallowRef<ComputedRef<OverflowMenuItem[]>[]>([])
const overflowItems = computed(() => overflowSources.value.flatMap((source) => source.value))

provide(overflowMenuRegistryKey, {
  register(items: ComputedRef<OverflowMenuItem[]>) {
    overflowSources.value = [...overflowSources.value, items]
    return () => {
      overflowSources.value = overflowSources.value.filter((source) => source !== items)
    }
  },
})

watch(
  [() => persistence.startupState, () => persistence.needsProfileSetup, () => route.name],
  ([startupState, needsProfileSetup, routeName]) => {
    if (startupState === 'ready' && needsProfileSetup && routeName === 'home') {
      void router.replace({ name: 'prefs' })
    }
  },
  { immediate: true },
)

function clearDrinks() {
  domain.clearDrinks()
  clearDialogVisible.value = false
}

function handleAlarmSnackbar(visible: boolean) {
  if (!visible) {
    dismissAlert()
  }
}
</script>

<template>
  <v-app>
    <v-app-bar v-if="isReady">
      <v-app-bar-title tag="h1">Better BAC</v-app-bar-title>

      <template #append>
        <v-menu>
          <template #activator="{ props: activatorProps }">
            <v-btn v-bind="activatorProps" icon="mdi-dots-vertical" aria-label="More options" />
          </template>

          <v-list role="menu" aria-label="App menu">
            <v-list-item
              role="menuitem"
              title="Preferences"
              :disabled="isPrefsRoute"
              :aria-disabled="isPrefsRoute"
              @click="router.push({ name: 'prefs' })"
            />
            <v-list-item
              v-if="isMainRoute"
              role="menuitem"
              title="Clear all drinks"
              :disabled="!hasDrinks"
              :aria-disabled="!hasDrinks"
              @click="clearDialogVisible = true"
            />
            <v-list-item
              v-for="item in overflowItems"
              :key="item.id"
              role="menuitem"
              :title="item.title"
              :disabled="item.disabled ?? false"
              :aria-disabled="item.disabled ?? false"
              @click="item.onSelect"
            />
            <v-list-item
              role="menuitem"
              title="Help"
              :disabled="isHelpRoute"
              :aria-disabled="isHelpRoute"
              @click="router.push({ name: 'help' })"
            />
            <v-list-item
              role="menuitem"
              title="About"
              :disabled="isAboutRoute"
              :aria-disabled="isAboutRoute"
              @click="router.push({ name: 'about' })"
            />
          </v-list>
        </v-menu>
      </template>
    </v-app-bar>

    <v-main>
      <PersistenceGate>
        <RouterView />
      </PersistenceGate>
    </v-main>

    <ClearDrinksDialog v-if="isReady" v-model="clearDialogVisible" @confirm="clearDrinks" />

    <v-snackbar
      :model-value="alarmAlert !== null"
      :timeout="10000"
      location="top"
      role="status"
      @update:model-value="handleAlarmSnackbar"
    >
      {{ alarmAlert?.body }}
      <template #actions>
        <v-btn variant="text" @click="dismissAlert">Dismiss</v-btn>
      </template>
    </v-snackbar>
  </v-app>
</template>
