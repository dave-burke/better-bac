<script setup lang="ts">
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisArea from '@unovis/vue/components/area'
import VisAxis from '@unovis/vue/components/axis'
import VisCrosshair from '@unovis/vue/components/crosshair'
import VisLine from '@unovis/vue/components/line'
import VisScatter from '@unovis/vue/components/scatter'
import VisTooltip from '@unovis/vue/components/tooltip'
import { CurveType } from '@unovis/ts/types/curve'

import { systemTimeZone } from '../domain/clock'
import { formatBac, formatDateTime, formatTime } from '../domain/formatting'
import { formatGraphTick, MS_PER_HOUR, type BacChartPoint } from '../domain/graph'

const PRIMARY_COLOR = 'rgb(var(--v-theme-primary))'
const AREA_COLOR = 'rgba(var(--v-theme-primary), 0.12)'
const LIMIT_COLOR = 'rgb(var(--v-theme-error))'
const PROJECTION_COLOR = 'rgba(var(--v-theme-primary), 0.75)'
const LIMIT_DASH = [6, 4]
const PROJECTION_DASH = [2, 5]
const AXIS_TICK_COUNT = 5
const Y_AXIS_TICK_COUNT = 4
const MIN_CHART_HEIGHT = 220
const MAX_CHART_HEIGHT = 380
const CHART_HEIGHT_RATIO = 0.42
const FALLBACK_VIEWPORT_HEIGHT = 640
const SHORT_VIEWPORT_HEIGHT = 480
const SHORT_CHART_HEIGHT = 200

const props = withDefaults(
  defineProps<{
    history: BacChartPoint[]
    projectionPoints?: BacChartPoint[]
    limit?: number
    domainStart: number
    domainEnd: number
    yMax: number
    timeZone?: string
    describedBy?: string
  }>(),
  {
    projectionPoints: () => [],
    limit: 0,
    timeZone: () => systemTimeZone(),
    describedBy: undefined,
  },
)

const x = (point: BacChartPoint) => point.time
const y = (point: BacChartPoint) => point.bac

const display = useDisplay()
const chartHeight = computed(() => {
  const viewportHeight = display.height.value || FALLBACK_VIEWPORT_HEIGHT
  if (viewportHeight <= SHORT_VIEWPORT_HEIGHT) {
    return SHORT_CHART_HEIGHT
  }
  return Math.round(
    Math.min(MAX_CHART_HEIGHT, Math.max(MIN_CHART_HEIGHT, viewportHeight * CHART_HEIGHT_RATIO)),
  )
})
const xAxisTickCount = computed(() => (display.xs.value ? 3 : AXIS_TICK_COUNT))

const spanMs = computed(() => Math.max(props.domainEnd - props.domainStart, 1))
const currentBacLabel = computed(() => {
  const current = props.history[props.history.length - 1]
  return current ? formatBac(current.bac) : '0'
})

const limitData = computed<BacChartPoint[]>(() => {
  if (props.limit <= 0) {
    return []
  }
  return [
    { time: props.domainStart, bac: props.limit, kind: 'boundary', label: 'Limit' },
    { time: props.domainEnd, bac: props.limit, kind: 'boundary', label: 'Limit' },
  ]
})

const interactivePoints = computed<BacChartPoint[]>(() => [
  ...props.history,
  ...props.projectionPoints.slice(1),
])

const scatterPoints = computed<BacChartPoint[]>(() => [
  ...props.history.filter(
    (point) =>
      point.kind === 'drink-before' || point.kind === 'drink-after' || point.kind === 'current',
  ),
  ...props.projectionPoints.filter(
    (point) => point.kind === 'projected-limit' || point.kind === 'projected-zero',
  ),
])

const chartThemeStyles = {
  '--vis-axis-grid-color': 'rgba(var(--v-theme-on-surface), 0.12)',
  '--vis-axis-tick-color': 'rgba(var(--v-theme-on-surface), 0.24)',
  '--vis-axis-domain-color': 'rgba(var(--v-theme-on-surface), 0.24)',
  '--vis-axis-tick-label-color': 'rgba(var(--v-theme-on-surface), 0.72)',
  '--vis-axis-label-color': 'rgba(var(--v-theme-on-surface), 0.72)',
  '--vis-crosshair-line-stroke-color': 'rgba(var(--v-theme-on-surface), 0.45)',
  '--vis-crosshair-circle-stroke-color': 'rgb(var(--v-theme-surface))',
  '--vis-tooltip-background-color': 'rgb(var(--v-theme-surface))',
  '--vis-tooltip-text-color': 'rgb(var(--v-theme-on-surface))',
  '--vis-tooltip-border-color': 'rgba(var(--v-border-color), var(--v-border-opacity))',
}

function formatXTick(tick: number | Date): string {
  return formatGraphTick(Number(tick), spanMs.value, props.timeZone)
}

function formatYTick(tick: number | Date): string {
  return formatBac(Number(tick))
}

function scatterSize(point: BacChartPoint): number {
  if (point.kind === 'current') {
    return 11
  }
  if (point.kind === 'projected-limit' || point.kind === 'projected-zero') {
    return 9
  }
  return 7
}

function pointContext(point: BacChartPoint): string {
  switch (point.kind) {
    case 'drink-before':
    case 'drink-after':
      return point.label
    case 'current':
      return 'Current'
    case 'projected-limit':
      return 'Projected limit'
    case 'projected-zero':
      return 'Projected sober'
    case 'zero':
      return 'Sober'
    default:
      return 'Estimated'
  }
}

function tooltipTemplate(point: BacChartPoint | undefined): HTMLElement {
  const root = document.createElement('div')
  root.className = 'bac-chart-tooltip'
  if (!point) {
    return root
  }

  const instant = Temporal.Instant.fromEpochMilliseconds(point.time)
  const time = document.createElement('div')
  time.className = 'bac-chart-tooltip__time'
  time.textContent =
    spanMs.value <= 24 * MS_PER_HOUR
      ? formatTime(instant, props.timeZone)
      : formatDateTime(instant, props.timeZone)

  const bac = document.createElement('div')
  bac.className = 'bac-chart-tooltip__bac'
  bac.textContent = `Estimated BAC: ${formatBac(point.bac)}`

  const context = document.createElement('div')
  context.className = 'bac-chart-tooltip__context'
  context.textContent = pointContext(point)

  root.append(time, bac, context)
  return root
}
</script>

<template>
  <VisXYContainer
    class="bac-chart"
    :height="chartHeight"
    :x-domain="[domainStart, domainEnd]"
    :y-domain="[0, yMax]"
    :style="chartThemeStyles"
    :duration="0"
    :data-current-bac="currentBacLabel"
    :data-domain-start="domainStart"
    :data-domain-end="domainEnd"
    :data-projection-count="projectionPoints.length"
    aria-label="Estimated BAC over time chart"
    :aria-describedby="describedBy"
  >
    <VisArea :data="history" :x="x" :y="y" :curve-type="CurveType.Linear" :color="AREA_COLOR" />
    <VisLine
      :data="history"
      :x="x"
      :y="y"
      :curve-type="CurveType.Linear"
      :color="PRIMARY_COLOR"
      :line-width="2"
    />

    <VisLine
      v-if="limit > 0"
      :data="limitData"
      :x="x"
      :y="y"
      :curve-type="CurveType.Linear"
      :color="LIMIT_COLOR"
      :line-width="1"
      :line-dash-array="LIMIT_DASH"
      :exclude-from-domain-calculation="true"
    />

    <VisLine
      v-if="projectionPoints.length > 0"
      :data="projectionPoints"
      :x="x"
      :y="y"
      :curve-type="CurveType.Linear"
      :color="PROJECTION_COLOR"
      :line-width="2"
      :line-dash-array="PROJECTION_DASH"
      :exclude-from-domain-calculation="true"
    />

    <VisScatter
      :data="scatterPoints"
      :x="x"
      :y="y"
      :size="scatterSize"
      :color="PRIMARY_COLOR"
      :exclude-from-domain-calculation="true"
    />

    <VisAxis
      type="x"
      :tick-format="formatXTick"
      :num-ticks="xAxisTickCount"
      :grid-line="false"
      :tick-text-hide-overlapping="true"
    />
    <VisAxis type="y" :tick-format="formatYTick" :num-ticks="Y_AXIS_TICK_COUNT" />

    <VisCrosshair
      :data="interactivePoints"
      :x="x"
      :y="y"
      :color="PRIMARY_COLOR"
      :template="tooltipTemplate"
    />
    <VisTooltip />
  </VisXYContainer>
</template>

<style scoped>
.bac-chart {
  width: 100%;
  min-height: 200px;
}

.bac-chart :deep(.bac-chart-tooltip) {
  font-size: 0.8125rem;
  line-height: 1.35;
}

.bac-chart :deep(.bac-chart-tooltip__time) {
  font-weight: 600;
}

.bac-chart :deep(.bac-chart-tooltip__context) {
  opacity: 0.8;
}
</style>
