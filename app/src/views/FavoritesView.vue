<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import AbvGuidance from '../components/AbvGuidance.vue'
import ClearFavoritesDialog from '../components/ClearFavoritesDialog.vue'
import ImportCustomUrlDialog from '../components/ImportCustomUrlDialog.vue'
import ImportDrinksDialog from '../components/ImportDrinksDialog.vue'
import { useOverflowMenu, type OverflowMenuItem } from '../composables/useOverflowMenu'
import { clockMillis, systemClock } from '../domain/clock'
import {
  DRINKS_EXPORT_FILENAME,
  OFFICIAL_DRINKS_URL,
  analyzeFavoriteImport,
  filterFavorites,
  mergeFavoriteImport,
  parseDrinkFeed,
  serializeFavoritesExport,
  sortFavorites,
  type FavoriteImportAnalysis,
} from '../domain/favorites'
import { formatAbv, formatName } from '../domain/formatting'
import type { FavoriteDrink } from '../domain/types'
import { useDomainStore } from '../stores/domain'
import { useDrinkTemplateStore } from '../stores/drinkTemplate'

const UNDO_TIMEOUT_MS = 6_000
const NOTICE_TIMEOUT_MS = 6_000
const REMINDER_MESSAGE =
  'Remember, you can always check for and download new A.B.V. data by tapping the "Update list" button.'
const DECLINE_MESSAGE =
  'If you change your mind, you can download the A.B.V. data later by tapping the "Update list" button.'

type ImportSource = 'official' | 'custom' | 'file'

const router = useRouter()
const domain = useDomainStore()
const templateStore = useDrinkTemplateStore()

const searchQuery = ref('')
const importBusy = ref(false)
const importError = ref('')
const errorDialogVisible = ref(false)
const customUrlDialogVisible = ref(false)
const reviewDialogVisible = ref(false)
const clearDialogVisible = ref(false)
const firstTimeDialogVisible = ref(false)
const infoDialogVisible = ref(false)
const infoMessage = ref('')
const pendingAnalysis = ref<FavoriteImportAnalysis | null>(null)
const reminderPending = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const noticeVisible = ref(false)
const noticeMessage = ref('')
const deletedFavorite = ref<FavoriteDrink | null>(null)
const undoVisible = ref(false)

const sortedFavorites = computed(() => sortFavorites(domain.favDrinks))
const visibleFavorites = computed(() =>
  filterFavorites(sortedFavorites.value, searchQuery.value ?? ''),
)
const hasFavorites = computed(() => domain.favDrinks.length > 0)
const isSearching = computed(() => (searchQuery.value ?? '').trim() !== '')
const searchStatus = computed(() => {
  if (!isSearching.value) {
    return ''
  }
  if (visibleFavorites.value.length === 0) {
    return 'No saved drinks match your search.'
  }
  return `${visibleFavorites.value.length} of ${domain.favDrinks.length} saved drinks`
})

const menuItems = computed<OverflowMenuItem[]>(() => [
  {
    id: 'import-official',
    title: 'Import from web (official)',
    onSelect: () => void importFromOfficial(),
  },
  {
    id: 'import-custom-url',
    title: 'Import from custom URL',
    onSelect: () => {
      customUrlDialogVisible.value = true
    },
  },
  {
    id: 'import-file',
    title: 'Import from file',
    onSelect: openFilePicker,
  },
  {
    id: 'export-drinks',
    title: 'Export drinks',
    disabled: !hasFavorites.value,
    onSelect: exportDrinks,
  },
  {
    id: 'clear-favorites',
    title: 'Clear saved drinks',
    disabled: !hasFavorites.value,
    onSelect: () => {
      clearDialogVisible.value = true
    },
  },
])

useOverflowMenu(menuItems)

onMounted(() => {
  if (domain.consumeFirstLaunchFlag('favDrinks-suggestImport')) {
    firstTimeDialogVisible.value = true
  }
})

function showNotice(message: string) {
  noticeMessage.value = message
  noticeVisible.value = true
}

function showInfo(message: string) {
  infoMessage.value = message
  infoDialogVisible.value = true
}

function showImportError(message: string) {
  importError.value = message
  errorDialogVisible.value = true
}

function openCustomDrink() {
  templateStore.clearTemplate()
  void router.replace('/drinks/new')
}

function selectFavorite(favorite: FavoriteDrink) {
  templateStore.setTemplate({
    name: favorite.name,
    abv: favorite.abv,
    vol: favorite.vol,
    units: favorite.units,
  })
  void router.replace('/drinks/new')
}

function goBack() {
  if (router.options.history.state.back) {
    router.back()
    return
  }
  void router.push('/')
}

function deleteFavorite(favorite: FavoriteDrink) {
  deletedFavorite.value = { ...favorite }
  domain.removeFavoriteByName(favorite.name)
  undoVisible.value = true
}

function undoDelete() {
  if (!deletedFavorite.value) {
    return
  }

  domain.restoreFavorite(deletedFavorite.value)
  undoVisible.value = false
  deletedFavorite.value = null
}

function onUndoVisibility(visible: boolean) {
  undoVisible.value = visible
  if (!visible) {
    deletedFavorite.value = null
  }
}

function confirmClearFavorites() {
  domain.clearFavorites()
  searchQuery.value = ''
  clearDialogVisible.value = false
}

function openFilePicker() {
  fileInput.value?.click()
}

async function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) {
    return
  }

  try {
    const text = await file.text()
    handleFeedText(text, 'file')
  } catch {
    showImportError('The selected file could not be read.')
  } finally {
    // Allow the same file to be selected again later.
    input.value = ''
  }
}

function exportDrinks() {
  const json = serializeFavoritesExport(domain.favDrinks, clockMillis(systemClock))
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')

  anchor.href = url
  anchor.download = DRINKS_EXPORT_FILENAME
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

async function importFromOfficial() {
  await runImport(OFFICIAL_DRINKS_URL, 'official')
}

async function runImport(url: string, source: ImportSource) {
  if (importBusy.value) {
    return
  }

  importBusy.value = true
  try {
    const response = await fetch(url)
    if (response.status === 404) {
      reminderPending.value = false
      showImportError('Nothing found at this location (404)')
      return
    }
    if (!response.ok) {
      reminderPending.value = false
      showImportError(`Update failed (HTTP ${response.status})`)
      return
    }

    handleFeedText(await response.text(), source)
  } catch {
    reminderPending.value = false
    showImportError('Update failed. Check your internet connection and try again.')
  } finally {
    importBusy.value = false
  }
}

function handleFeedText(text: string, source: ImportSource) {
  let analysis: FavoriteImportAnalysis
  try {
    const feed = parseDrinkFeed(text)
    analysis = analyzeFavoriteImport(domain.favDrinks, feed.drinks)
  } catch (error) {
    reminderPending.value = false
    showImportError(error instanceof Error ? error.message : 'No valid JSON found at this location')
    return
  }

  if (analysis.newDrinks.length === 0 && analysis.updatedDrinks.length === 0) {
    reminderPending.value = false
    showNotice('No updates found. You have all the latest A.B.V. data.')
    return
  }

  pendingAnalysis.value = analysis
  reviewDialogVisible.value = true

  if (source !== 'official') {
    reminderPending.value = false
  }
}

function onReviewVisibility(visible: boolean) {
  reviewDialogVisible.value = visible
  if (visible) {
    return
  }

  pendingAnalysis.value = null
  if (!reminderPending.value) {
    return
  }

  reminderPending.value = false
  if (domain.consumeFirstLaunchFlag('favDrinks-remindImport')) {
    showInfo(REMINDER_MESSAGE)
  }
}

function submitImport(selection: { importNew: boolean; importUpdated: boolean }) {
  const analysis = pendingAnalysis.value
  if (!analysis) {
    return
  }

  const merged = mergeFavoriteImport(
    domain.favDrinks,
    selection.importNew ? analysis.newDrinks : [],
    selection.importUpdated ? analysis.updatedDrinks : [],
  )

  domain.applyFavoriteImport(merged, selection)
  showNotice(`You now have ${domain.favDrinks.length} saved drinks.`)
}

function importCustomUrl(url: string) {
  domain.setPrefs({ customDrinkUrl: url })
  customUrlDialogVisible.value = false
  void runImport(url, 'custom')
}

function acceptFirstTimeImport() {
  firstTimeDialogVisible.value = false
  reminderPending.value = true
  void importFromOfficial()
}

function declineFirstTimeImport() {
  firstTimeDialogVisible.value = false
  domain.consumeFirstLaunchFlag('favDrinks-remindImport')
  showInfo(DECLINE_MESSAGE)
}
</script>

<template>
  <v-container class="py-4 pb-12" max-width="720">
    <h2 class="text-headline-small mb-4">Favorite drinks</h2>

    <v-progress-linear
      v-if="importBusy"
      indeterminate
      color="primary"
      class="mb-4"
      aria-label="Loading drinks"
    />

    <v-text-field
      v-model="searchQuery"
      label="Search drinks"
      prepend-inner-icon="mdi-magnify"
      clearable
      hide-details
      class="mb-4"
      @click:clear="searchQuery = ''"
    />

    <v-card v-if="!hasFavorites" variant="tonal">
      <v-card-title tag="h3">No saved drinks yet</v-card-title>
      <v-card-text>
        <p>
          Tap <strong>Update list</strong> to download A.B.V. values for hundreds of drinks, or
          <strong>Custom drink</strong> to enter one yourself.
        </p>
        <AbvGuidance class="mt-4" />
      </v-card-text>
    </v-card>

    <v-card v-else-if="visibleFavorites.length === 0" variant="tonal">
      <v-card-title tag="h3">No drinks found</v-card-title>
      <v-card-text>
        <p>No saved drinks match your search.</p>
        <div class="d-flex flex-wrap ga-3 mt-4">
          <v-btn variant="tonal" @click="searchQuery = ''">Clear search</v-btn>
          <v-btn variant="tonal" @click="openCustomDrink">Add custom drink</v-btn>
        </div>
        <AbvGuidance class="mt-4" />
      </v-card-text>
    </v-card>

    <v-list v-else class="favorites-list" role="list" aria-label="Saved drinks">
      <v-list-item
        v-for="drink in visibleFavorites"
        :key="drink.name"
        class="favorite-row"
        role="listitem"
        link
        @click="selectFavorite(drink)"
      >
        <v-list-item-title>{{ formatName(drink.name) }}</v-list-item-title>
        <v-list-item-subtitle>{{ formatAbv(drink.abv) }}</v-list-item-subtitle>
        <template #append>
          <v-btn
            icon="mdi-delete"
            variant="text"
            class="favorite-delete"
            :aria-label="`Delete ${drink.name}`"
            @click.stop="deleteFavorite(drink)"
          />
        </template>
      </v-list-item>
    </v-list>

    <p
      class="text-body-medium mt-3"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="search-status"
    >
      {{ searchStatus }}
    </p>

    <input
      ref="fileInput"
      type="file"
      accept=".json,application/json"
      aria-label="Import drinks file"
      class="d-none"
      @change="onFileSelected"
    />
  </v-container>

  <v-bottom-navigation
    tag="nav"
    grow
    role="navigation"
    aria-label="Favorite drink actions"
    class="favorites-bottom-navigation"
  >
    <v-btn value="custom" @click="openCustomDrink">
      <v-icon icon="mdi-plus" />
      <span>Custom drink</span>
    </v-btn>
    <v-btn value="update" :disabled="importBusy" @click="importFromOfficial">
      <v-icon icon="mdi-refresh" />
      <span>Update list</span>
    </v-btn>
    <v-btn value="back" @click="goBack">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>

  <v-snackbar
    v-if="noticeVisible"
    v-model="noticeVisible"
    :timeout="NOTICE_TIMEOUT_MS"
    location="bottom"
    role="status"
  >
    {{ noticeMessage }}
  </v-snackbar>

  <v-snackbar
    v-if="undoVisible"
    :model-value="true"
    :timeout="UNDO_TIMEOUT_MS"
    location="bottom"
    role="status"
    aria-live="polite"
    aria-atomic="true"
    @update:model-value="onUndoVisibility"
  >
    <span v-if="deletedFavorite">Deleted {{ deletedFavorite.name }}.</span>
    <template #actions>
      <v-btn variant="text" @click="undoDelete">Undo</v-btn>
    </template>
  </v-snackbar>

  <ImportDrinksDialog
    v-if="pendingAnalysis"
    :model-value="reviewDialogVisible"
    :new-drinks="pendingAnalysis.newDrinks"
    :updated-drinks="pendingAnalysis.updatedDrinks"
    :import-new="domain.prefs.importNew"
    :import-updated="domain.prefs.importUpdated"
    @update:model-value="onReviewVisibility"
    @import="submitImport"
  />

  <ImportCustomUrlDialog
    v-if="customUrlDialogVisible"
    v-model="customUrlDialogVisible"
    :initial-url="domain.prefs.customDrinkUrl"
    @import="importCustomUrl"
  />

  <ClearFavoritesDialog
    v-if="clearDialogVisible"
    v-model="clearDialogVisible"
    @confirm="confirmClearFavorites"
  />

  <v-dialog
    v-if="firstTimeDialogVisible"
    v-model="firstTimeDialogVisible"
    max-width="480"
    persistent
    aria-labelledby="first-time-import-title"
  >
    <v-card>
      <v-card-title id="first-time-import-title" tag="h2">Download A.B.V. data?</v-card-title>
      <v-card-text>
        Do you want to download the A.B.V. values for hundreds of drinks from the internet?
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="declineFirstTimeImport">Not now</v-btn>
        <v-btn color="primary" variant="flat" @click="acceptFirstTimeImport">Yes!</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog
    v-if="infoDialogVisible"
    v-model="infoDialogVisible"
    max-width="480"
    aria-labelledby="favorites-info-title"
  >
    <v-card>
      <v-card-title id="favorites-info-title" tag="h2">A.B.V. data</v-card-title>
      <v-card-text>{{ infoMessage }}</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="infoDialogVisible = false">OK</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog
    v-if="errorDialogVisible"
    v-model="errorDialogVisible"
    max-width="480"
    role="alertdialog"
    aria-labelledby="import-error-title"
    aria-describedby="import-error-description"
  >
    <v-card>
      <v-card-title id="import-error-title" tag="h2">Import failed</v-card-title>
      <v-card-text id="import-error-description">{{ importError }}</v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="errorDialogVisible = false">OK</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.favorite-row {
  content-visibility: auto;
  contain-intrinsic-size: 64px;
}

.favorite-delete {
  min-width: 44px;
  min-height: 44px;
}

.favorites-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
