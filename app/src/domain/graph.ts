/**
 * Pure BAC-over-time plot series construction and axis formatting.
 *
 * Turns the drink timeline into chart-ready points, inserting exact-slope
 * zero crossings, clipping to the selected window, and projecting the current
 * decay into the future. No Vue, DOM, or Date dependencies.
 */

import { BAC_DECREASE_PER_HOUR } from './bac'
import { clockMillis, systemTimeZone, type Clock } from './clock'
import { formatDate, formatDateTime, formatTime } from './formatting'
import type { BacState, Drink, Prefs } from './types'

export const MS_PER_HOUR = 3_600_000
export const DRINK_RISE_MS = 1_000
export const GRAPH_RANGES = ['12h', '24h', 'all'] as const

export type GraphRange = (typeof GRAPH_RANGES)[number]

export type BacPointKind =
  | 'drink-before'
  | 'drink-after'
  | 'zero'
  | 'boundary'
  | 'current'
  | 'projected-limit'
  | 'projected-zero'

export interface BacChartPoint {
  time: number
  bac: number
  kind: BacPointKind
  label: string
  drink?: Drink
}

export interface BacSeriesOptions {
  /** Include the dotted future projection when BAC is non-zero. Default true. */
  includeProjection?: boolean
  /** Alias for includeProjection. */
  projection?: boolean
  /** Alias for includeProjection. */
  projectToZero?: boolean
}

export interface BacSeries {
  /** Recorded BAC points (including the current point), clipped to the range. */
  points: BacChartPoint[]
  /** Alias for points. */
  history: BacChartPoint[]
  /** Future projection points, beginning at the current point. */
  projectionPoints: BacChartPoint[]
  /** Visible X-axis bounds in epoch milliseconds. */
  domainStart: number
  domainEnd: number
  /** Whether the selected window contains drink activity or active decay. */
  hasDrinksInRange: boolean
}

const RANGE_WINDOW_MS: Record<Exclude<GraphRange, 'all'>, number> = {
  '12h': 12 * MS_PER_HOUR,
  '24h': 24 * MS_PER_HOUR,
}

const MIN_Y_MAX = 0.08
const Y_HEADROOM = 1.15
const MULTI_DAY_TICK_THRESHOLD_MS = 7 * 24 * MS_PER_HOUR

function makePoint(
  time: number,
  bac: number,
  kind: BacPointKind,
  label: string,
  drink?: Drink,
): BacChartPoint {
  return drink ? { time, bac, kind, label, drink } : { time, bac, kind, label }
}

/** Time in ms for BAC to fall to zero at the exact domain decay slope. */
function msToZero(bac: number): number {
  return (bac / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR
}

/**
 * Zero-crossing time from a point, clamped so the series never steps backwards
 * and never passes the next known event.
 */
function clampedZeroTime(from: BacChartPoint, boundary: number): number {
  const raw = from.time + msToZero(from.bac)
  return Math.max(from.time, Math.min(raw, boundary))
}

function drinkLabel(drink: Drink): string {
  return drink.name
}

function pushZeroCrossing(points: BacChartPoint[], boundary: number): void {
  const last = points[points.length - 1]
  if (!last || last.bac <= 0) {
    return
  }
  const zeroTime = clampedZeroTime(last, boundary)
  points.push(makePoint(zeroTime, 0, 'zero', 'Sober'))
}

function buildFullHistory(drinks: readonly Drink[], state: BacState, now: number): BacChartPoint[] {
  const points: BacChartPoint[] = []
  // State stores drinks newest-first. Reverse for chronological order, then
  // stable-sort so equal-timestamp drinks keep the engine's recalculation order.
  const chronological = drinks
    .filter((drink) => drink.time <= now)
    .slice()
    .reverse()
    .sort((a, b) => a.time - b.time)

  for (const drink of chronological) {
    if (drink.bacWhenAdded === 0) {
      pushZeroCrossing(points, drink.time)
    }

    // Same-timestamp drinks must not step back in X. Keep the rise visible for
    // historical drinks, but never place a point in the future.
    const lastTime = points.length > 0 ? points[points.length - 1]!.time : drink.time
    const preDrinkTime = Math.max(drink.time, lastTime)
    const postDrinkTime = Math.min(preDrinkTime + DRINK_RISE_MS, now)

    points.push(
      makePoint(preDrinkTime, drink.bacWhenAdded, 'drink-before', drinkLabel(drink), drink),
    )
    points.push(
      makePoint(
        postDrinkTime,
        drink.bacWhenAdded + drink.origBac,
        'drink-after',
        drinkLabel(drink),
        drink,
      ),
    )
  }

  if (state.bac === 0) {
    pushZeroCrossing(points, now)
  }

  points.push(makePoint(now, state.bac, 'current', 'Current'))
  return points
}

/**
 * Clip points to a window, interpolating a left-edge point when a decay (or
 * other segment) crosses windowStart. Returns the clipped points and the
 * interpolated boundary point, if any.
 */
function clipToWindow(
  points: readonly BacChartPoint[],
  windowStart: number,
  now: number,
): { points: BacChartPoint[]; boundary: BacChartPoint | null } {
  let firstInside = -1
  for (let i = 0; i < points.length; i++) {
    if (points[i]!.time >= windowStart && points[i]!.time <= now) {
      firstInside = i
      break
    }
  }

  if (firstInside === -1) {
    return { points: [], boundary: null }
  }

  const first = points[firstInside]!
  if (first.time === windowStart || firstInside === 0) {
    return {
      points: points.filter((point) => point.time >= windowStart && point.time <= now),
      boundary: null,
    }
  }

  const previous = points[firstInside - 1]!
  if (previous.time >= windowStart) {
    return {
      points: points.filter((point) => point.time >= windowStart && point.time <= now),
      boundary: null,
    }
  }

  // Only interpolate when the segment entering the window carries BAC. A flat
  // zero lead-in is not useful at the left edge.
  if (previous.bac <= 0 && first.bac <= 0) {
    return {
      points: points.filter((point) => point.time >= windowStart && point.time <= now),
      boundary: null,
    }
  }

  const span = first.time - previous.time
  const ratio = span === 0 ? 0 : (windowStart - previous.time) / span
  const bac = previous.bac + (first.bac - previous.bac) * ratio
  const boundary = makePoint(windowStart, bac, 'boundary', 'Estimated')
  const clipped = points.filter((point) => point.time > windowStart && point.time <= now)
  return { points: [boundary, ...clipped], boundary }
}

function buildProjection(
  state: BacState,
  prefs: Prefs,
  now: number,
  enabled: boolean,
): BacChartPoint[] {
  if (!enabled || state.bac <= 0) {
    return []
  }

  const projection: BacChartPoint[] = [makePoint(now, state.bac, 'current', 'Current')]

  if (prefs.limit > 0 && state.bac > prefs.limit) {
    const limitTime = now + msToZero(state.bac - prefs.limit)
    projection.push(makePoint(limitTime, prefs.limit, 'projected-limit', 'Projected limit'))
  }

  const zeroTime = now + msToZero(state.bac)
  projection.push(makePoint(zeroTime, 0, 'projected-zero', 'Projected sober'))
  return projection
}

function includesProjection(options: BacSeriesOptions | undefined): boolean {
  if (!options) {
    return true
  }
  if (options.includeProjection !== undefined) {
    return options.includeProjection
  }
  if (options.projection !== undefined) {
    return options.projection
  }
  if (options.projectToZero !== undefined) {
    return options.projectToZero
  }
  return true
}

/**
 * Build chronological history and optional future projection for the graph.
 * History is clipped to [now - window, now] for 12h/24h ranges.
 */
export function buildBacSeries(
  state: BacState,
  prefs: Prefs,
  range: GraphRange,
  clock: Clock,
  options?: BacSeriesOptions,
): BacSeries {
  const now = clockMillis(clock)
  const fullHistory = buildFullHistory(state.drinks, state, now)
  const projectionEnabled = includesProjection(options)
  const projectionPoints = buildProjection(state, prefs, now, projectionEnabled)

  let points: BacChartPoint[]
  let domainStart: number
  let boundary: BacChartPoint | null = null

  if (range === 'all') {
    points = fullHistory
    // Keep a minimum visible span so a single fresh drink does not collapse
    // the X axis onto one instant.
    domainStart = Math.min(points[0]?.time ?? now, now - MS_PER_HOUR)
  } else {
    const windowStart = now - RANGE_WINDOW_MS[range]
    const clipped = clipToWindow(fullHistory, windowStart, now)
    points = clipped.points
    boundary = clipped.boundary
    domainStart = windowStart
  }

  const domainEnd =
    projectionPoints.length > 0 ? projectionPoints[projectionPoints.length - 1]!.time : now

  const hasDrinksInRange = hasDrinkActivityInRange(state, range, now, boundary)

  return {
    points,
    history: points,
    projectionPoints,
    domainStart,
    domainEnd,
    hasDrinksInRange,
  }
}

function hasDrinkActivityInRange(
  state: BacState,
  range: GraphRange,
  now: number,
  boundary: BacChartPoint | null,
): boolean {
  if (state.drinks.length === 0) {
    return false
  }
  if (range === 'all') {
    return true
  }

  const windowStart = now - RANGE_WINDOW_MS[range]
  const drinkInWindow = state.drinks.some((drink) => drink.time >= windowStart && drink.time <= now)
  if (drinkInWindow || state.bac > 0) {
    return true
  }

  // A drink may predate the window while its exact-slope decay reaches zero
  // inside the window. The interpolated boundary captures that case.
  return boundary !== null && boundary.bac > 0
}

/**
 * Format an X-axis tick using local wall-clock time for intraday spans and
 * date/time or date labels for longer spans.
 */
export function formatGraphTick(
  epochMs: number,
  spanMs: number,
  timeZone: string = systemTimeZone(),
): string {
  const instant = Temporal.Instant.fromEpochMilliseconds(epochMs)
  if (spanMs <= 24 * MS_PER_HOUR) {
    return formatTime(instant, timeZone)
  }
  if (spanMs <= MULTI_DAY_TICK_THRESHOLD_MS) {
    return formatDateTime(instant, timeZone)
  }
  return formatDate(instant, timeZone)
}

/**
 * Clean Y-axis upper bound with headroom above the visible peak and limit.
 */
export function bacYMax(peakBac: number, limit?: number): number
export function bacYMax(points: readonly BacChartPoint[], limit?: number): number
export function bacYMax(peakOrPoints: number | readonly BacChartPoint[], limit = 0): number {
  const peak =
    typeof peakOrPoints === 'number'
      ? peakOrPoints
      : peakOrPoints.reduce((max, point) => Math.max(max, point.bac), 0)
  const target = Math.max(peak, limit, MIN_Y_MAX)
  const padded = target * Y_HEADROOM
  const step = padded <= 0.1 ? 0.01 : padded <= 0.3 ? 0.02 : 0.05
  return Math.ceil(padded / step) * step
}

/** Alias used by chart callers that describe the helper by its axis role. */
export const yAxisUpperBound = bacYMax

/** Alias used by callers that prefer a shorter domain-specific name. */
export const graphYMax = bacYMax
