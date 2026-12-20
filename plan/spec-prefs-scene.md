# Convert prefs scene

## Intent

Build the Preferences screen so users can configure their personal profile, units, BAC limit, calculation method, history limits, alarms toggle, and app appearance. Changes save automatically when valid, convert height and weight cleanly between imperial and metric units, recalculate already-logged drinks when profile or formula settings change, sync the Vuetify theme at runtime, and prompt first-time users with empty storage to set up their profile before relying on default values.

## Context

- Legacy implementation lives in `mojo/src/app/assistants/prefs-assistant.js`, `mojo/src/app/views/prefs/prefs-scene.html`, `mojo/src/javascript/validator.js`, `mojo/src/app/assistants/stage-assistant.js` (first-launch push when prefs were defaulted), and `mojo/src/app/views/help-man-entry/entries/prefs-scene.html`.
- Existing domain and persistence code in `app/src/`:
  - `domain/types.ts` and `domain/defaults.ts` already define all `Prefs` fields (including `theme: 'system' | 'light' | 'dark' | 'mojo'`).
  - `domain/conversions.ts` provides `inToCm`, `cmToIn`, `lbsToKg`, and `kgToLbs`.
  - `domain/validation.ts` provides `normalizePrefs` (used by persistence and currently tested against `legacy-parity.json`).
  - `domain/engine.ts` provides `recalculate`, `updateStatus`, and `cleanHistory`, and `domain/bac.ts` provides `calcBacIncrease`.
  - `stores/domain.ts` and `stores/persistence.ts` handle in-memory state and automatic `localStorage` persistence; `plugins/vuetify.ts` initializes Vuetify 4 with `defaultTheme: 'system'`.
- `plan/spec-main-scene.md` establishes the shared `v-app-bar` in `App.vue` with a disabled **Preferences** menu placeholder and explicitly defers theme synchronization (`prefs.theme`) and the fresh-defaults redirect to this spec.
- `plan/decisions.md` constraints:
  - Vuetify 4 (Material Design 3, mobile-first) with shared top `v-app-bar` in `App.vue` and per-view `v-bottom-navigation` inside `v-main`.
  - Support `system`, `light`, and `dark` appearance modes synced with Vuetify at runtime; defer the hidden `mojo` easter egg theme until core screens are built.
  - User-centric Vitest + Vue Testing Library tests.
  - Owner-confirmed behavior updates for this screen:
    - Auto-save valid changes immediately with inline validation instead of error dialogs or silent resetting/clamping of typed inputs.
    - Recompute `origBac` for already-logged drinks and recalculate current BAC whenever profile fields or calculation method change.
    - Include the `System` / `Light` / `Dark` appearance selector and reactive Vuetify theme sync.
    - Redirect fresh launches (empty storage or post-corrupt reset) to `/prefs` once so users configure their profile.
- Per `app/AGENTS.md`, keep legacy references out of `app/` source, comments, tests, and docs, keep pure domain logic independent of Vue/Vuetify, prefer named constants over magic numbers, and keep components cohesive rather than fragmenting a single responsibility.

## Scope

### In scope

- `/prefs` route and view (`PrefsView.vue`), rendered inside the shared `v-app-bar` shell and owning its own `v-bottom-navigation` (**Back** action), plus a **Done** button at the bottom of the form.
- Enable the **Preferences** item in `App.vue`'s overflow menu to navigate to `/prefs` (disabled when already on `/prefs`).
- **About you** section:
  - **Gender:** `Male` (`m`) / `Female` (`f`) via mandatory `v-btn-toggle`.
  - **Height:** `v-text-field` (`inputmode="decimal"`), label `"Height (in inches)"` when imperial or `"Height (in cm)"` when metric; valid range `1` to `300`.
  - **Weight:** `v-text-field` (`inputmode="decimal"`), label `"Weight (in lbs)"` when imperial or `"Weight (in kg)"` when metric; valid range `1` to `1000`.
  - **Age:** `v-text-field` (`inputmode="numeric"`), label `"Age"`; valid range integer `1` to `120`.
- **Advanced** section:
  - **Appearance:** `System` (`system`) / `Light` (`light`) / `Dark` (`dark`) via `v-btn-toggle` (preserving `'mojo'` untouched if already stored, without exposing it as a visible option).
  - **Units:** `Imperial` (`imperial`) / `Metric` (`metric`) via mandatory `v-btn-toggle`. Toggling updates Height/Weight labels immediately, converts valid numeric Height and Weight in place via `inToCm`/`cmToIn` and `lbsToKg`/`kgToLbs` (clamping converted values only if conversion exceeds bounds so stored prefs stay valid), and avoids writing `NaN` into blank/invalid fields while keeping persisted `units`, `height`, and `weight` unit-consistent.
  - **Limit:** `v-text-field` (`inputmode="decimal"`), label `"Limit"`; valid range `0` to `1`.
  - **Calc method:** `Widmark` (`widmark`) / `Watson` (`watson`) via mandatory `v-btn-toggle`.
  - **Max history days:** `v-text-field` (`inputmode="numeric"`), label `"Max history days"`; valid range integer `1` to `31`.
  - **Max history items:** `v-text-field` (`inputmode="numeric"`), label `"Max history items"`; valid range integer `0` to `100`.
  - **Alarms:** `v-switch`, label `"Alarms"`, persisting `prefs.alarms` (`boolean`).
- **Auto-save & inline validation:**
  - Strict pure domain validation for all numeric preference fields (rejecting empty/whitespace strings, non-finite numbers, out-of-range values, and non-integers for `age`, `historyMaxDays`, and `historyMaxLength`), using exported named bounds constants while keeping `normalizePrefs` backward-compatible for persistence.
  - Valid changes persist immediately to `useDomainStore`; invalid numeric inputs display inline field errors without overwriting the last valid persisted value or mutating what the user typed.
  - **Done** checks that all fields are currently valid before leaving (preventing accidental dismissal with a visible invalid draft); bottom-nav **Back** returns to the previous route (or `/` if none), leaving the last valid persisted values intact.
- **Recalculate existing drinks on profile/formula change:**
  - Pure domain helper `recalculateForPrefs(state, prefs, clock)` in `app/src/domain/engine.ts` that recomputes each logged drink's `origBac` via `calcBacIncrease(prefs, drink)` and runs `recalculate(state, clock)` + `updateStatus(state)`.
  - Store action that updates `prefs` and, when any BAC-calculation field (`gender`, `height`, `weight`, `age`, `units`, `calc`) changes while drinks exist, runs `recalculateForPrefs` inside a single `$patch` so persistence writes once atomically.
- **Runtime Vuetify theme synchronization:**
  - Watch `domain.prefs.theme` in `App.vue` (via a `useThemeSync` composable using Vuetify 4's `useTheme().change(...)`) so theme changes apply immediately and persisted preferences restore on load, safely ignoring unregistered theme names (such as `'mojo'` before it is implemented).
- **Fresh-defaults redirect on first launch:**
  - Track `needsProfileSetup` in `usePersistenceStore` (`true` when startup loads `empty` or `unavailable`, or after `confirmOverwriteWithDefaults()`; `false` when existing/seeded data loads as `ok`).
  - Redirect `/` to `/prefs` when `startupState === 'ready'` and `needsProfileSetup === true`.
  - Completing setup on `/prefs` (via **Done** or **Back**) clears `needsProfileSetup`, persists `prefs` if not yet written (so subsequent reloads have stored data and open `/` directly), and navigates to `/`.
- Unit tests for new pure domain helpers and Vue Testing Library component/integration tests covering all fields, validation, unit conversion, drink recalculation, theme sync, and fresh-launch redirect.

### Out of scope

- Web notification permission prompts, alarm scheduling, and clearing active notifications (owned by the alarms and notifications spec; this spec only persists `prefs.alarms`).
- The hidden `mojo` easter egg theme and its Vuetify/CSS definition.
- First-time safety disclaimer screen (owned by the first-time scene spec, which will layer in front of the initial preferences redirect when built).
- Favorite-drink import preferences (`customDrinkUrl`, `importNew`, `importUpdated`), which belong to the favorite drinks scene.
- Graph, Favorite Drinks, Help, and About views (their placeholders remain disabled).

## Dependencies

- Core BAC domain logic (`app/src/domain/`).
- Data model and persistence (`app/src/persistence/`, `app/src/stores/domain.ts`, `app/src/stores/persistence.ts`).
- Main scene (`plan/spec-main-scene.md`) — provides `App.vue`'s shared `v-app-bar` overflow menu (with the **Preferences** placeholder wired by this spec) and `MainView.vue` (which runs `cleanDrinkHistory()` on mount and reads `prefs.limit` reactively).

## Implementation plan

- [ ] Export preference bounds constants (`HEIGHT_MIN/MAX`, `WEIGHT_MIN/MAX`, `AGE_MIN/MAX`, `LIMIT_MIN/MAX`, `HISTORY_MAX_DAYS_MIN/MAX`, `HISTORY_MAX_LENGTH_MIN/MAX`) and add a strict numeric field validator (`validatePrefsField`) in `app/src/domain/validation.ts`, plus a pure unit-conversion helper (`convertPrefsUnits`) using `inToCm`/`cmToIn` and `lbsToKg`/`kgToLbs` with bounds clamping; also normalize `historyMaxDays` and `historyMaxLength` bounds in `normalizePrefs` without breaking existing `legacy-parity.json` tests.
- [ ] Add `recalculateForPrefs(state, prefs, clock)` to `app/src/domain/engine.ts` to recompute `origBac` for logged drinks and replay `recalculate` + `updateStatus`.
- [ ] Add a `useDomainStore` action (`setPrefs(partial, clock?)`) that merges validated preference updates and, when any calculation-affecting field (`gender`, `height`, `weight`, `age`, `units`, `calc`) changed and `state.drinks.length > 0`, calls `recalculateForPrefs` in a single `$patch`.
- [ ] Add `needsProfileSetup` state and `completeProfileSetup()` action to `usePersistenceStore` (`app/src/stores/persistence.ts`): set `true` on `empty`, `unavailable`, and `confirmOverwriteWithDefaults()`; set `false` on `ok`.
- [ ] Add `useThemeSync` composable (`app/src/composables/useThemeSync.ts`) watching `domain.prefs.theme` and calling Vuetify's `useTheme().change(...)` for `'system'` or any registered theme name; invoke it in `App.vue`.
- [ ] Register `/prefs` (`name: 'prefs'`) in `app/src/router/index.ts`, enable the **Preferences** item in `App.vue`'s overflow menu, and add the fresh-defaults redirect from `/` to `/prefs` when `persistence.startupState === 'ready' && persistence.needsProfileSetup`.
- [ ] Build `PrefsView.vue`:
  - **About you** card/section (Gender, Height with dynamic unit label, Weight with dynamic unit label, Age) and **Advanced** card/section (Appearance, Units, Limit, Calc method, Max history days, Max history items, Alarms).
  - Auto-save valid changes immediately via `domain.setPrefs(...)`; display inline Vuetify errors on invalid numeric inputs without overwriting the last valid stored value.
  - Unit toggle handler converting valid Height/Weight inputs in place via `convertPrefsUnits` and preserving unit consistency in the store even if one field is currently blank/invalid (without ever writing `NaN` into the field).
  - **Done** button (validates inputs before leaving; clears `needsProfileSetup` and ensures initial prefs are persisted on fresh launch) and `v-bottom-navigation` with **Back** action.
- [ ] Add pure domain unit tests:
  - `validation.test.ts`: strict `validatePrefsField` cases (empty/whitespace, non-numeric, non-finite, decimal vs integer rules, min/max boundaries for height, weight, age, limit, historyMaxDays, historyMaxLength) and `convertPrefsUnits` (imperial ↔ metric rounding and clamping).
  - `engine.test.ts`: `recalculateForPrefs` recomputing `origBac`, `bac`, `bacWhenAdded`, and `state.bac` across multiple drinks when changing gender, weight, height, age, units, or Widmark ↔ Watson.
- [ ] Add Vitest + Vue Testing Library component and integration tests covering:
  - Navigating to `/prefs` from the app bar overflow menu and returning via **Done** and bottom-nav **Back**.
  - Rendering initial values and labels in both imperial and metric units.
  - Toggling `Imperial` / `Metric`: label updates, in-place height/weight conversion, persistence, and handling blank/invalid height or weight without producing `NaN`.
  - Auto-saving valid updates across all controls (gender, height, weight, age, appearance, units, limit, calc method, historyMaxDays, historyMaxLength, alarms).
  - Inline validation errors blocking invalid values from overwriting persisted prefs and preventing **Done** from dismissing until fixed, while **Back** still exits with last valid persisted values intact.
  - Recalculating existing logged drinks on `/` after changing profile or calc method on `/prefs`, and updating `timeToLimit` after changing `limit`.
  - Reactive Vuetify theme syncing for `system`, `light`, and `dark` (and safe handling if `'mojo'` is stored).
  - Fresh-defaults redirect on empty storage (and after corrupt-data overwrite) to `/prefs`, persisting on completion so reload opens `/` directly, and not redirecting when seeded `localStorage` data is present.

## Acceptance criteria

- [ ] Selecting **Preferences** from the top app bar overflow menu opens `/prefs`, showing **About you** (Gender, Height, Weight, Age), **Advanced** (Appearance, Units, Limit, Calc method, Max history days, Max history items, Alarms), a **Done** button, and bottom-nav **Back**.
- [ ] Switching between **Imperial** and **Metric** immediately updates Height/Weight labels (`inches`/`lbs` ↔ `cm`/`kg`), converts valid values with `inToCm`/`cmToIn` and `lbsToKg`/`kgToLbs`, persists unit-consistent values, and never displays `NaN` when a field is empty or invalid.
- [ ] Valid changes to every preference field save immediately and survive a page reload; invalid numeric inputs (empty, non-numeric, out-of-range, or non-integer where integers are required) show clear inline errors without overwriting the last valid persisted value or silently resetting user input.
- [ ] Changing **Gender**, **Height**, **Weight**, **Age**, **Units**, or **Calc method** recomputes `origBac` for existing logged drinks and recalculates current BAC, drink statuses, and time estimates atomically; changing **Limit** updates Time to limit immediately on `/`.
- [ ] Changing **Appearance** (`System` / `Light` / `Dark`) updates Vuetify's active theme immediately and restores the selected theme on reload.
- [ ] On a fresh launch with empty `localStorage` (or after confirming corrupt-data reset), opening `/` redirects to `/prefs` once; completing setup persists prefs and returns to `/`, and subsequent reloads open `/` directly. Seeded/existing `localStorage` opens `/` directly without redirecting.
- [ ] The view is responsive on mobile and desktop viewports without bottom navigation overlapping form controls, and passes unit tests, type-check, lint, format check, and build.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/Android viewport):
  - Clear `localStorage` and open `/`: confirm automatic redirect to `/prefs`, complete setup via **Done**, confirm navigation to `/` and that reloading `/` stays on `/` with saved prefs.
  - Open **Preferences** from the `⋮` overflow menu; verify toggling **Imperial** / **Metric** updates labels and converts height and weight accurately (and handles a cleared field without `NaN`).
  - Switch **Appearance** across `Light`, `Dark`, and `System` and reload to verify theme persistence.
  - Enter invalid values (blank, letters, out-of-range, decimal age/history) and confirm inline errors appear, **Done** blocks dismissal, and **Back** returns with the last valid values preserved.
  - Log a drink on `/`, then change weight/gender/calc method and limit in `/prefs`, return to `/`, and verify the drink's BAC, current BAC, and Time to limit recalculated and persisted across reload.
  - Verify bottom navigation does not obscure the **Done** button or lower form fields on mobile viewports.
