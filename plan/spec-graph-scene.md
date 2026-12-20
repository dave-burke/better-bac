# Convert graph scene

## Intent

Build the BAC-over-time Graph screen so users can visualize their estimated BAC history across `12h`, `24h`, and `All` time windows with smooth curves, a BAC limit reference line, a dotted future projection to limit and zero, interactive point inspection, live 30-second updates, responsive mobile-first sizing, and automatic alignment with Vuetify's `system`, `light`, `dark`, and future `mojo` themes—replacing the legacy jQuery/Flot chart with a modern Vue 3 charting library.

## Context

- Legacy implementation lives in `mojo/src/app/assistants/graph-assistant.js`, `mojo/src/app/views/graph/graph-scene.html`, and `mojo/src/app/views/help-man-entry/entries/graph-scene.html`.
- Existing domain and store code in `app/src/`:
  - `domain/bac.ts` defines `BAC_DECREASE_PER_HOUR` (`0.015`), `calcBacDecrease`, and `roundBac`.
  - `domain/clock.ts` provides `Clock`, `clockMillis`, `systemClock`, and `systemTimeZone`.
  - `domain/formatting.ts` provides `Temporal`-based `formatTime`, `formatDate`, `formatDateTime`, and `formatBac`.
  - `stores/domain.ts` holds `state` (`bac`, `lastUpdate`, `drinks`) and `prefs` (`limit`, `theme`).
- Related specs:
  - `plan/spec-main-scene.md` establishes `MainView.vue`'s bottom-navigation **Graph** button (as a disabled placeholder wired by this spec) and the `useBacRefresh` composable.
  - `plan/spec-prefs-scene.md` establishes runtime Vuetify theme syncing (`system` / `light` / `dark`).
- `plan/decisions.md` constraints:
  - Vuetify 4 (Material Design 3, mobile-first) with shared top `v-app-bar` in `App.vue` and per-view `v-bottom-navigation` inside `v-main`.
  - Native `Temporal` API only—no `Date` or separate date library (`moment`, `date-fns`, `luxon`).
  - Keep BAC/domain logic as plain TypeScript modules independent of Vue and Vuetify.
  - Do not add absorption modeling; keep the graph framed as an estimate representing the app's simplified model.
  - Charting library selected for this spec: **Unovis** (`@unovis/vue` + `@unovis/ts`, Apache-2.0) — SVG rendering with native CSS-variable theming (`--v-theme-*`), first-class Vue 3 + TypeScript components, built-in `d3-shape` curve types (`CurveType.MonotoneX`, `Linear`, `Natural`, `Basis`, etc.) for curve experimentation, and numeric X-axis formatting compatible with `Temporal`.
- Owner-confirmed behavior updates for this screen:
  - Use **Unovis** with a toggleable **Smooth curve** option (`CurveType.MonotoneX` when enabled, preventing curve overshoot above peaks or below `0.00`, and `CurveType.Linear` straight lines when disabled).
  - Add a subtle dashed horizontal reference line at `prefs.limit` when `prefs.limit > 0`.
  - Add a toggleable dotted future projection line from `(now, state.bac)` through the projected limit crossing (when above `prefs.limit`) to projected `0.00` when `state.bac > 0`.
  - Reuse `useBacRefresh` so the graph catches up on mount and updates every 30 seconds while visible (matching the main scene).
  - Compute zero-crossing timestamps using the exact `0.015/hr` decay slope clamped to `<= nextDrink.time` (and `<= now`) so points never step backwards in time.
  - Interpolate a left-boundary point at `windowStart` for `12h` and `24h` windows when a prior drink is still decaying across the boundary, ensuring accurate left-edge entry and Y-axis scaling for the visible range.
- Per `app/AGENTS.md`, keep legacy references out of `app/` source, comments, tests, and docs, prefer named constants over magic numbers, and split components at logical joints.

## Scope

### In scope

- Add `@unovis/vue` and `@unovis/ts` dependencies to `app/package.json`.
- `/graph` route and view (`GraphView.vue`), rendered inside the shared `v-app-bar` shell and owning its own `v-bottom-navigation` (**Back** action returning to previous route or `/`).
- Enable `MainView.vue`'s bottom-navigation **Graph** button to navigate to `/graph`.
- **Pure domain plot-series builder (`app/src/domain/graph.ts`):**
  - `GraphRange = '12h' | '24h' | 'all'`.
  - `buildBacSeries(state, prefs, range, clock, options?)` generating chronological history points from `state.drinks` (oldest to newest) plus optional future projection points:
    - Inserts zero-crossing points whenever BAC reaches `0` before a drink with `bacWhenAdded === 0` or before `now` when `state.bac === 0`, calculated from `BAC_DECREASE_PER_HOUR` and clamped so timestamps never step backwards in time.
    - Emits each drink's pre-drink `(time, bacWhenAdded)` and post-drink `(time + DRINK_RISE_MS, bacWhenAdded + origBac)` points (preserving drink metadata for tooltips and keeping X strictly non-decreasing if multiple drinks share a timestamp).
    - Appends the current point `(now, state.bac)`.
    - For `12h` and `24h`, clips to `[now - windowMs, now]` and linearly interpolates a left-boundary point at `windowStart` if a prior drink is still decaying into the window, ensuring accurate left-edge entry and Y-axis scaling for the visible range.
    - When `state.bac > 0` and projection is enabled, generates `projectionPoints` from `(now, state.bac)` to projected `0.00` (`now + (state.bac / BAC_DECREASE_PER_HOUR) * MS_PER_HOUR`), inserting an intermediate projected limit-crossing point at `(limitTime, prefs.limit)` when `prefs.limit > 0 && state.bac > prefs.limit`, and extends `domainEnd` to the projected zero timestamp.
  - Pure `Temporal`-based axis tick formatter (`formatGraphTick`) formatting local wall-clock time (`formatTime`) for intraday spans (`<= 24h`) and date/time (`formatDate` / `formatDateTime`) for multi-day spans—no timezone-offset hacks or `Date` usage.
  - Pure Y-axis upper bound helper providing clean headroom above the visible peak BAC (and `prefs.limit` when relevant) with a sensible minimum scale.
- **BAC chart component (`BacChart.vue`):**
  - Renders the BAC-over-time line and subtle area fill using Unovis (`VisXYContainer`, `VisLine`, `VisArea`, `VisScatter`, `VisAxis`, `VisCrosshair`, `VisTooltip`) inside a responsive container.
  - Accepts a `curveType` prop (`CurveType.MonotoneX` for smooth non-overshooting curves or `CurveType.Linear` for straight lines; also easy to test other `CurveType` values during development).
  - Displays a subtle dashed horizontal reference line at `prefs.limit` when `prefs.limit > 0` (using theme semantic warning/error styling).
  - Displays the dotted future projection line (straight linear decay from `now` through the limit crossing to `0.00`) when `projectionPoints` are present, visually distinct from recorded history.
  - Interactive hover/touch crosshair and tooltip displaying formatted local time, estimated BAC (`formatBac`), and point context (drink name, "Current", "Projected limit", or "Projected sober").
  - Styled via Vuetify CSS custom properties (`--v-theme-primary`, `--v-theme-on-surface`, `--v-theme-surface`, `--v-theme-error`/`--v-theme-warning`) so `system`, `light`, `dark`, and future `mojo` themes apply automatically without chart re-initialization.
- **Controls and empty states in `GraphView.vue`:**
  - Mandatory segmented `v-btn-toggle` for **12 Hours** (`12h`, default), **24 Hours** (`24h`), and **All** (`all`).
  - Compact **Smooth curve** toggle (defaulting on, switching between `CurveType.MonotoneX` and `CurveType.Linear` straight lines).
  - Compact **Project to zero** toggle (visible/enabled when `state.bac > 0`, defaulting on) to show or hide the dotted future projection line.
  - Clear estimate note ("Estimated BAC over time — simplified linear-decay model") so results are not presented as measurements.
  - Helpful empty states:
    - When no drinks exist at all ("No drinks recorded yet").
    - When drinks exist in history but none (and no active decay) fall inside the selected `12h` or `24h` window, with a prompt to switch to `24 Hours` or `All`.
- **Live freshness:** Uses `useBacRefresh` on `/graph` so navigating directly to or reloading `/graph` catches up elapsed decay immediately and updates every 30 seconds while visible (pausing when hidden, skipping writes when sober).
- Unit tests for `app/src/domain/graph.ts` (with injected `Clock`) and Vitest + Vue Testing Library component tests for `GraphView.vue` and main-to-graph navigation.

### Out of scope

- Absorption-curve pharmacology modeling or changing the underlying BAC math (per `plan/decisions.md`).
- Persisting the curve or projection toggles in `Prefs` (both are transient view state).
- Pinch-to-zoom, pan, or exporting chart images.
- The hidden `mojo` theme definition (CSS-variable styling here ensures automatic compatibility when `mojo` is added later).

## Dependencies

- Core BAC domain logic (`app/src/domain/`) and Pinia domain store (`app/src/stores/domain.ts`).
- Main scene (`plan/spec-main-scene.md`) — provides `MainView.vue`'s bottom-navigation **Graph** placeholder and `useBacRefresh`.
- Prefs scene (`plan/spec-prefs-scene.md`) — provides runtime theme switching (`system` / `light` / `dark`) to verify theme responsiveness.

## Implementation plan

- [ ] Install `@unovis/vue` and `@unovis/ts` in `app/` and verify Vite build and TypeScript resolution.
- [ ] Implement pure graph series logic in `app/src/domain/graph.ts`:
  - `buildBacSeries(state, prefs, range, clock, options?)` handling drink ordering, exact-slope clamped zero-crossing points, same-timestamp safety, current point, `12h`/`24h` left-boundary interpolation, and optional future projection points (`current` -> `projected-limit` -> `projected-zero`).
  - `formatGraphTick(epochMs, spanMs, timeZone)` using `Temporal.Instant` and `domain/formatting.ts`.
  - Y-axis upper bound helper ensuring clean headroom above the visible peak BAC and limit line.
- [ ] Build `BacChart.vue` wrapping Unovis (`VisXYContainer`, `VisLine`, `VisArea`, `VisScatter`, `VisAxis`, `VisCrosshair`, `VisTooltip`):
  - Bind Unovis CSS custom properties to Vuetify `--v-theme-*` tokens for automatic `light`/`dark`/`system`/`mojo` theming.
  - Accept a `curveType` prop (`CurveType.MonotoneX` vs `CurveType.Linear`).
  - Render the dashed `prefs.limit` horizontal reference line when `prefs.limit > 0`.
  - Render the dotted linear projection line (and limit/zero markers) when `projectionPoints` are present.
  - Wire touch/hover tooltips showing formatted timestamp, BAC, and point label (drink name, current, projected limit, projected sober).
- [ ] Build `GraphView.vue`:
  - Responsive `v-card` layout hosting `BacChart` (or empty state), estimate caption, mandatory `v-btn-toggle` (`12 Hours` / `24 Hours` / `All`, defaulting to `12h`), compact **Smooth curve** toggle (defaulting on), and compact **Project to zero** toggle when `state.bac > 0`.
  - Invoke `useBacRefresh` for mount catch-up and active 30-second refresh.
  - Own `v-bottom-navigation` with **Back** action.
- [ ] Register `/graph` (`name: 'graph'`) in `app/src/router/index.ts` and enable `MainView.vue`'s bottom-navigation **Graph** button to navigate to `/graph`.
- [ ] Add unit tests in `app/src/domain/graph.test.ts` covering:
  - Empty drink list.
  - Single active drink, multiple overlapping drinks, and drinks separated by a full sober-up (zero-crossing insertion and clamping).
  - Sober state (`state.bac === 0`) inserting the final zero-crossing point before `now` and producing no projection points.
  - Same-timestamp drinks staying monotonically non-decreasing in X.
  - `12h`, `24h`, and `all` window filtering, including left-edge linear interpolation when an earlier drink is still decaying across `windowStart`, and `hasDrinksInRange === false` when all activity predates the window.
  - Future projection points: exact projected zero time when `0 < state.bac <= prefs.limit`, intermediate projected limit-crossing point when `state.bac > prefs.limit`, omission when `prefs.limit === 0` or projection is disabled, and `domainEnd` extension.
  - `formatGraphTick` across intraday and multi-day spans using explicit time zones.
- [ ] Add Vitest + Vue Testing Library component tests covering:
  - Navigating from `/` to `/graph` via the bottom-navigation **Graph** button and returning via **Back**.
  - Default `12 Hours` selection and switching between `12 Hours`, `24 Hours`, and `All`.
  - Empty state when no drinks exist, and range-specific empty state when drinks exist only outside `12h`/`24h` (with chart appearing when switching to `All`).
  - Toggling **Smooth curve** between `CurveType.MonotoneX` and `CurveType.Linear`, and toggling **Project to zero** when `state.bac > 0` (and hiding/disabling it when sober).
  - Rendering chart data with seeded drinks, updating after 30-second refresh via fake timers, and responding to theme state without errors.
- [ ] Visually compare **Smooth curve** (`monotoneX`) vs straight (`linear`) — and experiment with any other `CurveType` options if desired — in Firefox desktop and mobile viewports with seeded multi-drink scenarios.

## Acceptance criteria

- [ ] Tapping **Graph** in `MainView.vue`'s bottom navigation opens `/graph`, and tapping **Back** in `GraphView.vue`'s bottom navigation returns to `/`.
- [ ] `/graph` defaults to **12 Hours** and lets the user switch cleanly between **12 Hours**, **24 Hours**, and **All**, updating the plotted range and X-axis tick formatting immediately.
- [ ] The chart supports toggling **Smooth curve** between non-overshooting `monotoneX` curves (never dipping below `0.00` or distorting peaks) and straight `linear` lines, plots accurate zero-crossing points and current BAC, interpolates decaying BAC cleanly across the `12h`/`24h` left boundary, and shows a subtle dashed `prefs.limit` reference line when `prefs.limit > 0`.
- [ ] When `state.bac > 0`, a toggleable dotted future projection line extends from `(now, state.bac)` through the projected limit crossing (if above `prefs.limit`) to projected `0.00`; toggling it off keeps `now` at the right edge.
- [ ] Hovering or tapping points on the chart displays the local time, estimated BAC, and point context (drink name, current, projected limit, or projected sober).
- [ ] While active and visible with non-zero BAC or unprocessed drinks, the graph updates automatically every 30 seconds and catches up on mount and tab return (pausing while hidden and skipping writes when sober).
- [ ] Empty drink history and empty selected windows display clear empty states rather than a broken or empty coordinate grid.
- [ ] Switching between `Light`, `Dark`, and `System` themes updates the chart's line, fill, projection, limit line, axes, gridlines, and tooltip colors cleanly with readable contrast.
- [ ] The graph is responsive across mobile portrait, mobile landscape, and desktop viewports without bottom navigation overlapping controls, and passes unit tests, type-check, lint, format check, and build.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/Android responsive viewports, portrait and landscape):
  - Open `/graph` with empty storage: confirm empty state and **Back** navigation.
  - Seed `better-bac:data` with drinks spanning recent (<12h), 12–24h ago, and >24h ago (including a sober gap, a drink still decaying across the 12h boundary, and active BAC above `prefs.limit`): verify `12 Hours`, `24 Hours`, and `All` ranges, smooth curves without negative dips, dashed `prefs.limit` reference line, dotted future projection crossing the limit line to `0.00` (and toggling it off/on), and hover/tap tooltips.
  - Toggle **Smooth curve** on and off with multi-drink sawtooth data and confirm both `monotoneX` and `linear` modes look natural and legible on mobile screens.
  - Toggle **Appearance** between `Light` and `Dark` in `/prefs` and return to `/graph`: confirm colors, gridlines, labels, projection, limit line, and tooltips remain crisp and legible in both themes.
  - Wait 30+ seconds with an active BAC to confirm the live current point and projection update cleanly.
