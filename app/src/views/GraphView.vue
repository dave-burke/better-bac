<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CurveType } from '@unovis/ts/types/curve'

import BacChart from '../components/BacChart.vue'
import { useBacRefresh } from '../composables/useBacRefresh'
import { systemClock, systemTimeZone } from '../domain/clock'
import { bacYMax, buildBacSeries, type GraphRange } from '../domain/graph'
import { useDomainStore } from '../stores/domain'

const domain = useDomainStore()
const route = useRoute()
const router = useRouter()

const range = ref<GraphRange>('12h')
const smoothCurve = ref(true)
const projectToZero = ref(true)
const timeZone = systemTimeZone()

useBacRefresh()

const series = computed(() =>
  buildBacSeries(domain.state, domain.prefs, range.value, systemClock, {
    includeProjection: projectToZero.value,
  }),
)

const hasDrinks = computed(() => domain.state.drinks.length > 0)
const showChart = computed(() => hasDrinks.value && series.value.hasDrinksInRange)
const curveType = computed(() => (smoothCurve.value ? CurveType.MonotoneX : CurveType.Linear))

const peakBac = computed(() => {
  let peak = 0
  for (const point of series.value.points) {
    peak = Math.max(peak, point.bac)
  }
  for (const point of series.value.projectionPoints) {
    peak = Math.max(peak, point.bac)
  }
  return peak
})

const yMax = computed(() => bacYMax(peakBac.value, domain.prefs.limit))

function setRange(value: unknown) {
  if (value === '12h' || value === '24h' || value === 'all') {
    range.value = value
  }
}

function goBack() {
  const back = router.options.history.state.back
  const target = typeof back === 'string' && back.length > 0 ? back : '/'
  void router.push(target === route.fullPath ? '/' : target)
}
</script>

<template>
  <v-container class="py-4 pb-8" max-width="960">
    <v-card>
      <v-card-title tag="h2">BAC over time</v-card-title>
      <v-card-text>
        <p class="text-body-2 text-medium-emphasis mb-4">
          Estimated BAC over time — simplified linear-decay model
        </p>

        <div v-if="showChart" class="mb-4">
          <BacChart
            :history="series.points"
            :projection-points="series.projectionPoints"
            :limit="domain.prefs.limit"
            :domain-start="series.domainStart"
            :domain-end="series.domainEnd"
            :y-max="yMax"
            :curve-type="curveType"
            :time-zone="timeZone"
          />
        </div>

        <v-alert
          v-else-if="!hasDrinks"
          type="info"
          variant="tonal"
          class="mb-4"
          data-testid="graph-empty-all"
        >
          <div class="font-weight-medium">No drinks recorded yet</div>
          <div>Add a drink to see your estimated BAC over time.</div>
        </v-alert>

        <v-alert v-else type="info" variant="tonal" class="mb-4" data-testid="graph-empty-range">
          <div class="font-weight-medium">No drinks in this time window</div>
          <div>Try 24 Hours or All to see more history.</div>
        </v-alert>

        <div class="d-flex flex-column ga-3">
          <v-btn-toggle
            :model-value="range"
            mandatory
            divided
            aria-label="Graph time range"
            @update:model-value="setRange"
          >
            <v-btn value="12h">12 Hours</v-btn>
            <v-btn value="24h">24 Hours</v-btn>
            <v-btn value="all">All</v-btn>
          </v-btn-toggle>

          <div class="d-flex flex-wrap ga-4">
            <v-switch
              v-model="smoothCurve"
              label="Smooth curve"
              color="primary"
              density="compact"
              hide-details
            />
            <v-switch
              v-if="domain.state.bac > 0"
              v-model="projectToZero"
              label="Project to zero"
              color="primary"
              density="compact"
              hide-details
            />
          </div>
        </div>
      </v-card-text>
    </v-card>
  </v-container>

  <v-bottom-navigation
    grow
    role="navigation"
    aria-label="Graph actions"
    class="graph-bottom-navigation"
  >
    <v-btn value="back" @click="goBack">
      <v-icon icon="mdi-arrow-left" />
      <span>Back</span>
    </v-btn>
  </v-bottom-navigation>
</template>

<style scoped>
.graph-bottom-navigation {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
