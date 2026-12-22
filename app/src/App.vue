<script setup lang="ts">
import { computed, nextTick, provide, ref, shallowRef, watch, type ComputedRef } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'

import ClearDrinksDialog from './components/ClearDrinksDialog.vue'
import PersistenceGate from './components/PersistenceGate.vue'
import { bacAlarmsKey, useBacAlarms } from './composables/useBacAlarms'
import { overflowMenuRegistryKey, type OverflowMenuItem } from './composables/useOverflowMenu'
import { usePwaUpdate } from './composables/usePwaUpdate'
import { useThemeSync } from './composables/useThemeSync'
import { WELCOME_SEEN_FLAG } from './domain/flags'
import { useDomainStore } from './stores/domain'
import { usePersistenceStore } from './stores/persistence'

// Informational routes remain reachable before the disclaimer is acknowledged.
const INFORMATIONAL_ROUTES = new Set(['welcome', 'about', 'help', 'manual-entry'])

const route = useRoute()
const router = useRouter()
const domain = useDomainStore()
const persistence = usePersistenceStore()
const clearDialogVisible = ref(false)

useThemeSync()
const { needRefresh, applyUpdate, dismissUpdate } = usePwaUpdate()

const isReady = computed(() => persistence.startupState === 'ready')
const bacAlarms = useBacAlarms({ enabled: () => isReady.value })
const { activeAlert: alarmAlert, dismissAlert } = bacAlarms
provide(bacAlarmsKey, bacAlarms)

const isMainRoute = computed(() => route.name === 'home')
const isPrefsRoute = computed(() => route.name === 'prefs')
const isWelcomeRoute = computed(() => route.name === 'welcome')
const isHelpRoute = computed(() => route.name === 'help')
const isAboutRoute = computed(() => route.name === 'about')
const hasDrinks = computed(() => domain.state.drinks.length > 0)
const welcomeSeen = computed(() => domain.hasFlag(WELCOME_SEEN_FLAG))
const prefsDisabled = computed(
  () => isPrefsRoute.value || isWelcomeRoute.value || !welcomeSeen.value,
)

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
  [
    () => persistence.startupState,
    () => persistence.needsProfileSetup,
    () => route.name,
    () => welcomeSeen.value,
  ],
  ([startupState, needsProfileSetup, routeName, hasSeenWelcome]) => {
    if (startupState !== 'ready' || typeof routeName !== 'string') {
      return
    }

    // Onboarding order: disclaimer first, then profile setup, then the app.
    if (!hasSeenWelcome) {
      if (!INFORMATIONAL_ROUTES.has(routeName)) {
        void router.replace({ name: 'welcome' })
      }
      return
    }

    if (needsProfileSetup && routeName === 'home') {
      void router.replace({ name: 'prefs' })
    }
  },
  { immediate: true },
)

function clearDrinks() {
  domain.clearDrinks()
  clearDialogVisible.value = false
}

function focusMainContent(preventScroll = false) {
  const main = document.getElementById('main-content')
  if (!main) {
    return
  }
  main.focus({ preventScroll })
  if (!preventScroll && typeof main.scrollIntoView === 'function') {
    main.scrollIntoView({ block: 'start' })
  }
}

watch(
  () => route.fullPath,
  async () => {
    await nextTick()
    focusMainContent(true)
  },
)

function handleAlarmSnackbar(visible: boolean) {
  if (!visible) {
    dismissAlert()
  }
}
</script>

<template>
  <v-app>
    <a class="skip-link" href="#main-content" @click.prevent="focusMainContent()">
      Skip to main content
    </a>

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
              :disabled="prefsDisabled"
              :aria-disabled="prefsDisabled"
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

    <v-main id="main-content" tabindex="-1">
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

    <v-snackbar
      v-model="needRefresh"
      :timeout="-1"
      location="bottom"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      A new version of Better BAC is available
      <template #actions>
        <v-btn variant="text" @click="applyUpdate">Reload</v-btn>
        <v-btn variant="text" @click="dismissUpdate">Dismiss</v-btn>
      </template>
    </v-snackbar>
  </v-app>

  <div class="system-bar-backdrop" aria-hidden="true" />
</template>

<style>
.skip-link {
  position: fixed;
  top: -100px;
  left: 8px;
  z-index: 10000;
  padding: 8px 16px;
  border-radius: 4px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-weight: 600;
  text-decoration: none;
}

.skip-link:focus-visible {
  top: 8px;
}

:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.v-btn-toggle .v-btn,
.v-bottom-navigation .v-btn {
  min-height: 44px;
}

.system-bar-backdrop {
  display: none;
}

@media (display-mode: standalone) {
  .v-bottom-navigation {
    height: calc(56px + env(safe-area-inset-bottom, 0px)) !important;
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }

  /*
   * Edge-to-edge installs draw the app behind a transparent system
   * navigation bar. Paint that safe area with the same color as the status
   * bar so the bottom bar follows the active theme. When the system bar is
   * opaque the inset is zero and this has no effect.
   */
  .system-bar-backdrop {
    position: fixed;
    z-index: 1010;
    right: 0;
    bottom: 0;
    left: 0;
    display: block;
    height: env(safe-area-inset-bottom, 0px);
    background: var(--app-theme-color, rgb(var(--v-theme-primary)));
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
