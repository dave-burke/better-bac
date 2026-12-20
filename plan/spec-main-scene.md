# Convert main scene

## Intent

Replace the placeholder `HomeView.vue` with Better BAC's primary status and drink-history screen, and establish the shared app shell (`v-app-bar` + per-view `v-bottom-navigation`). Users can see their current estimated BAC, time to limit, time to zero, and drink history with live 30-second decay updates, per-drink deletion, and clear-all—fully usable and testable with seeded state before the add-drink and secondary scenes are built.

## Context

- Legacy implementation: `mojo/src/app/assistants/main-assistant.js`, `mojo/src/app/views/main/` (`main-scene.html`, `drink-list-container.html`, `drink-list-entry.html`, `divider.html`), `mojo/src/app/assistants/stage-assistant.js` (startup `cleanHistory`), and `mojo/src/app/views/help-man-entry/entries/main-scene.html`.
- Core BAC logic, formatters, history helpers, and Pinia persistence are already implemented in `app/src/domain/` (`bac.ts`, `engine.ts`, `formatting.ts`, `history.ts`) and `app/src/stores/` (`domain.ts`, `persistence.ts`).
- `plan/decisions.md` constraints:
  - Use Vuetify 4 (Material Design 3) with a mobile-first responsive layout; use custom CSS only for app-specific layout and BAC presentation.
  - Shared top `v-app-bar` in `App.vue`; independent `v-bottom-navigation` owned by each view.
  - Keep results clearly framed as estimates (`Current Status (Estimated)`), not measurements.
  - Omit the legacy "Review this app" app-catalog menu item.
  - Use native `Temporal` API (`Temporal.Instant.fromEpochMilliseconds` at the timestamp boundary) and user-centric Vitest + Vue Testing Library tests.
- Per `app/AGENTS.md`, split components at logical joints (status card, drink history list, clear-all dialog, refresh lifecycle composable) rather than scattering shallow fragments or building one monolithic view, and keep legacy references out of `app/`.

## Scope

### In scope

- Replace `HomeView.vue` at `/` with `MainView.vue` (updating `app/src/router/index.ts` and `app/src/App.test.ts`).
- **Shared app bar in `App.vue`** (rendered only when persistence startup state is `ready`):
  - Title ("Better BAC").
  - Overflow menu (`⋮`) containing:
    - **Preferences** (disabled placeholder)
    - **Clear all drinks** (shown on the main route; disabled when the drink list is empty)
    - **Help** (disabled placeholder)
    - **About** (disabled placeholder)
- **Main view bottom action bar (`v-bottom-navigation`)** owned by `MainView.vue`:
  - **Add** (disabled placeholder)
  - **Graph** (disabled placeholder)
- **Current Status (Estimated)** card displaying:
  - Estimated **B.A.C.** (`formatBac(state.bac)`), with clear visual emphasis and a limit indicator when at or above `prefs.limit`.
  - **Time to limit** (`timeToLimit(state, prefs)`).
  - **Time to zero** (`timeToZero(state)`).
- **Drinks you've had** section displaying:
  - History dividers from `divideHistory(drink)` (`In your system`, `Being processed`, `Out of your system`) before the first drink and whenever consecutive drinks change state, preserving newest-first order.
  - Each drink entry showing:
    - Drink name (`formatName`)
    - Volume / ABV / BAC added (`formatVol` / `formatAbv` / `formatBac(origBac)`)
    - Timestamp (`formatDateTime(Temporal.Instant.fromEpochMilliseconds(drink.time))`)
    - BAC change when added (`BAC change when added: <formatBacDelta>`)
    - Time left in system (`formatTimeToProcess(drinks, drink)`), omitted when empty (for drinks out of the system).
  - Empty state when no drinks have been recorded.
- **Per-drink action menu (`⋮`):**
  - Single trailing overflow icon button on each drink row (`v-menu`, accessible label `Actions for <drink name>`); row body itself is non-interactive to avoid accidental mis-taps on mobile.
  - Menu items: **Add again** (disabled placeholder), **Edit** (disabled placeholder), divider, and **Delete**.
  - **Delete** calls `domain.removeDrinkAt(index)` (recalculating BAC, time estimates, and dividers immediately and persisting) and shows an **Undo** snackbar that restores the deleted drink and recalculates if tapped.
- **Clear all drinks:** confirmation dialog ("Are you sure you want to clear all your drink history?") that calls `domain.clearDrinks()` only on confirmation.
- **30-second refresh and lifecycle:**
  - On mount: catch up elapsed decay via `domain.refreshBac()` (skipped when already sober: `state.bac === 0` and no drink has `bac > 0`) and prune expired/excess history via `domain.cleanDrinkHistory()`.
  - Active 30-second interval (`REFRESH_INTERVAL_MS = 30_000`) refreshing while the document is visible (also skipped when already sober to avoid needless `localStorage` writes).
  - Pause the interval on `visibilitychange` when `hidden` (after one final refresh if active) and resume with an immediate refresh when `visible` again—no background polling while hidden.
  - Clean up the interval and event listener on unmount.
- Unit and component tests covering seeded state, formatting, dividers, per-drink menu + delete + undo, clear-all, disabled nav placeholders, startup history cleanup, and 30-second / visibility refresh behavior using Vitest fake timers.

### Out of scope

- Implementing the destination views for `Add`, `Graph`, `Preferences`, `Help`, and `About` (each scene's spec will enable and wire its own entry point).
- Wiring **Add again** and **Edit** in the drink action menu (handled in the custom drink scene spec).
- Alarms and web notifications (handled in the later alarms/notifications spec).
- Theme preference synchronization (`prefs.theme`) and the hidden `mojo` easter egg theme.
- First-launch disclaimer and fresh-defaults redirect to preferences (handled in the prefs and first-time scene specs).

## Dependencies

- Core BAC domain logic (`app/src/domain/`).
- Data model and persistence (`app/src/stores/domain.ts`, `app/src/stores/persistence.ts`, `app/src/components/PersistenceGate.vue`).
- Tech stack and UXP decisions in `plan/decisions.md`.

## Implementation plan

- [ ] Add a `restoreDrink(drink: Drink, clock?: Clock)` action to `useDomainStore` (re-inserting a deleted `Drink` with its original `origBac` and recalculating) to support Undo on single-drink delete.
- [ ] Add `useBacRefresh` composable (using a named `REFRESH_INTERVAL_MS = 30_000` constant) to handle initial catch-up + `cleanDrinkHistory()`, the 30-second refresh interval, `visibilitychange` pause/resume, and cleanup on unmount, skipping `refreshBac()` when already sober (`bac === 0` and no drink has `bac > 0`).
- [ ] Build the shared app bar and clear-all confirmation dialog (`ClearDrinksDialog.vue`) in `App.vue` (inside the ready persistence gate), with disabled placeholders for Preferences, Help, and About, and **Clear all drinks** available on the main route.
- [ ] Build the status summary component (`CurrentStatusCard.vue`) displaying estimated B.A.C., time to limit, and time to zero from the domain store.
- [ ] Build the drink history list component (`DrinkHistoryList.vue`) rendering history dividers (`divideHistory`), formatted drink entries, empty state, and the per-drink `⋮` action menu (**Add again** disabled, **Edit** disabled, **Delete**).
- [ ] Build `MainView.vue` composing the status card, drink list, Undo snackbar, `v-bottom-navigation` (disabled **Add** and **Graph** placeholders), and `useBacRefresh`; replace `HomeView.vue` in `app/src/router/index.ts` and update `app/src/App.test.ts`.
- [ ] Add Vitest + Vue Testing Library tests with seeded state covering:
  - Empty state rendering, disabled "Clear all drinks", and disabled navigation placeholders (app bar menu and bottom navigation).
  - Current status display (estimated BAC, time to limit, time to zero, and at/above-limit state).
  - Seeded drinks spanning `In your system`, `Being processed`, and `Out of your system` with correct dividers, formatted fields, BAC delta, and hidden time-left line for processed drinks.
  - Per-drink `⋮` menu: disabled **Add again** / **Edit**, deleting a drink recalculates status/dividers and persists, and clicking **Undo** restores the drink and BAC.
  - Clear-all confirmation dialog (cancel preserves drinks; confirm clears drinks and resets BAC to `0`).
  - 30-second interval decay updates, skipping refreshes when sober, pausing when hidden, catching up when visible again, and cleanup on unmount (via Vitest fake timers).
  - Startup `cleanDrinkHistory()` pruning expired/excess history items while preserving drinks still in the system.
- [ ] Manually verify in a browser on desktop and mobile viewports using seeded `localStorage` data.

## Acceptance criteria

- [ ] Opening `/` displays the shared `v-app-bar` (with overflow menu), **Current Status (Estimated)** card (B.A.C., Time to limit, Time to zero), **Drinks you've had** list (with empty state when no drinks exist), and `v-bottom-navigation` with disabled **Add** and **Graph** actions.
- [ ] With seeded drinks across active, processing, and completed states, all drink details match domain formatting (`vol / abv / origBac`, date/time, `BAC change when added`, and `Time left in your system` omitted when processed) under the expected `In your system`, `Being processed`, and `Out of your system` dividers.
- [ ] Opening a drink's `⋮` menu shows disabled **Add again** and **Edit** items plus **Delete**; deleting removes the drink, recalculates BAC, time estimates, and dividers immediately, persists the change, and offers an **Undo** snackbar that restores the drink if tapped.
- [ ] Selecting **Clear all drinks** asks for confirmation; canceling leaves drinks untouched, and confirming clears all drinks, resets BAC to `0`, and persists across reloads.
- [ ] While active and visible with non-zero BAC or unprocessed drinks, BAC decays automatically every 30 seconds; hiding the tab pauses the interval and returning to the tab catches up immediately; when already sober, no idle refreshes write to storage.
- [ ] On mount, expired or excess `"Out of your system"` history items are pruned according to `prefs.historyMaxDays` and `prefs.historyMaxLength`, while active drinks are preserved.
- [ ] The view is responsive and usable on both mobile and desktop viewports without the bottom navigation obscuring list content, and passes unit tests, type-check, lint, format check, and build.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/responsive viewport):
  - Fresh load with empty storage: confirm `0` BAC, `0h0m` times, empty drink state, disabled "Clear all drinks" and disabled nav placeholders, and no premature write to `localStorage`.
  - Seed `better-bac:data` in `localStorage` via devtools with recent, partially processed, and old drinks, then reload: confirm status values, history dividers, drink formatting, startup pruning of old history, and that the bottom navigation does not overlap the last drink item.
  - Wait 30+ seconds (or adjust timestamps/reload) to verify live decay updates; switch tabs away and back to confirm catch-up.
  - Delete a single drink via its `⋮` menu, confirm BAC and dividers recalculate, test **Undo** to confirm restoration, then delete again and verify it survives reload.
  - Trigger **Clear all drinks**, cancel once to verify nothing changes, then confirm and verify state clears and survives reload.
