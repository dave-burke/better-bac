# Decisions

## Legacy data migration is out of scope

The PWA will not import data from the legacy Mojo app. Users start fresh; there is no migration path for existing `state`, `prefs`, or `favDrinks` stored in `Mojo.Depot`.

## webOS integration mapping

- **Alarms/notifications:** In scope, best-effort via web notification APIs. Notification taps open the main scene; there is no separate dashboard page.
- **Email export:** Out of scope.
- **Support email:** Out of scope; omit "Get help via email". This is a private app with no user support.
- **File import/export:** Use browser file inputs for import and save/download dialogs for export, replacing the webOS USB-file flow.
- **Drink list web import:** Keep the official feed and custom-URL import. The official feed is owner-controlled.
- **Connectivity checks:** The legacy app pre-checks internet connectivity via `palm://com.palm.connectionmanager` before downloading the drink list (`MojoUtils.checkConnectivity`). No separate check in the PWA; attempt the `fetch` and handle offline/failure directly.
- **App-catalog links:** Out of scope; omit "Review this app" links.
- **First-launch flags:** Use a `localStorage` flag.

## Tech stack

- **App:** Vue 3, TypeScript, and Vite, using npm. Vue Router for navigation and Pinia for shared domain state.
- **UI:** Vuetify 4 (see UXP below).
- **PWA:** `vite-plugin-pwa` (Workbox-based) for the manifest and service worker.
- **Testing:** Vitest, Vue Testing Library (`@testing-library/vue`, built on Vue Test Utils), and jsdom for unit/component tests. Write user-centric tests that render components and interact through accessible roles, labels, text, and events rather than component internals or implementation details. Test plain TypeScript domain logic directly without a UI. Add an end-to-end runner only when a spec needs one.
- **Lint/format:** ESLint and Prettier with the standard Vue and TypeScript configurations.
- **Date/time:** Use the built-in [`Temporal`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal) API (`Temporal.Now`, `Temporal.Instant`, `Temporal.ZonedDateTime`) in app/domain code for current time, elapsed-time calculations, and formatting. Do not use `Date` in app code, add a Temporal polyfill, or add a separate date library. Persisted timestamps remain epoch milliseconds; convert to/from `Temporal.Instant` at the storage boundary.
- **Runtime/deploy:** Current Node LTS for development; GitHub Actions builds and deploys to GitHub Pages.
- **Structure:** Keep BAC/domain logic as plain TypeScript modules independent of Vue and Vuetify so it can be tested without a UI.

## UXP

- **Choice:** Vuetify 4 with its standard component defaults and a mobile-first responsive layout. The MD3 blueprint is not used.
- **Usage:** Default to Vuetify components and theming. Use custom CSS only for app-specific layout and BAC presentation, not a parallel design system.
- **Navigation shell:** `App.vue` owns a shared top `v-app-bar` (app title and global overflow menu: Preferences, Clear all drinks on the main screen, Help, About). Each view owns its own `v-bottom-navigation` for independent back/action buttons (e.g., Add and Graph on the main screen), which Vuetify's layout system registers automatically inside `v-main`.
- **Appearance:** Support `system`, `light`, and `dark` modes, stored in app preferences and defaulting to `system`. Vuetify's system theme follows `prefers-color-scheme` and updates at runtime.
- **Palette:** Use a Mojo-inspired palette for the default `light` theme and a matching dark theme, keeping Vuetify's component structure rather than recreating Mojo widget chrome. The PWA manifest and static `theme-color` track the light theme's `primary`/`background`; the runtime meta color follows the active theme's `primary`.
- **Rationale:** Most screens are forms, lists, dialogs, and pickers; Vuetify covers these with less custom UI and accessibility work. Accept the Material look and extra dependency/bundle cost for a private app.
- **Boundary:** The graph scene's charting library is a separate decision for that scene's spec.

## Platform and data

- **Browser targets:** Latest stable modern browsers only; no legacy-browser support or compatibility polyfills. Temporal is Baseline 2026, so older browsers are explicitly out of scope. Primary testing is Firefox desktop and Android; iOS/Safari is best-effort and not personally tested.
- **Data:** No backend, accounts, or sync. All data stays on-device in `localStorage`, not IndexedDB; the data volume is small.

## Legacy behavior changes

Fix bugs and quirks rather than preserving them, but confirm each behavior change with the owner before implementing it.

Favorite-drink imports must not overwrite the user's volume. Volume is a user-specific serving size, not official data: a beer may come in 12oz or 16oz, and an import must not replace the user's usual serving.

The completed parity audit confirmed these intentional differences:

- **Midnight formatting:** `formatTime` renders `00:00`–`00:59` as `12:xx AM`; `formatDateTime` inherits the same correction.
- **Drink validation:** `validateDrink` rejects `null`, `undefined`, non-object values, non-finite numbers, unsupported units, invalid optional timestamps, non-string or blank names, and names that become empty after trimming. It accepts `abv === 100` (`0 < abv <= 100`). Valid names are trimmed before storage.
- **Favorite-drink logging and imports:** Logging a brand-new favorite starts at `count: 1` rather than `count: 0`, and changes to `units` update the favorite's `updated` timestamp just like `abv` and `vol` changes. Updating an existing favorite from a feed preserves the user's `vol`, `units`, `count`, and `lastTime`; only `abv` and the feed timestamp change. New feed entries still start with `count: 0` and `lastTime: 0`.
- **Default preferences:** Added `theme: 'system'`; changed `alarms` from `true` to `false` so browser notification permission is requested only after the user opts in.
- **Preference normalization and validation:** Numeric strings are normalized to numbers, invalid values fall back to defaults, and bounded values are clamped with structured issues. `validatePrefsField` validates inline without silent coercion. `convertPrefsUnits` rounds imperial weight to whole pounds (`kgToLbsWhole`), keeps one decimal in metric, and clamps converted values to profile bounds.
- **Applying preference changes:** `setPrefs` immediately runs `recalculateForPrefs` on existing drinks when calculation inputs change, keeping current BAC and per-drink values consistent with the selected profile, units, and formula.
- **Drink time resolution:** `resolvePastTime` subtracts one calendar day with `Temporal.ZonedDateTime`, preserving wall-clock time across DST transitions instead of subtracting `86_400_000` ms.
- **Equal-timestamp history entries:** `formatTimeToProcess` matches the actual drink entry by identity, so drinks sharing an identical millisecond timestamp each display their own cumulative time remaining rather than both using the older entry's value.
- **Alarms and persistence:** Notifications are best-effort web notifications with `visibilitychange` catch-up; notification taps open `/` rather than a dashboard stage. State, preferences, and favorites share one versioned `localStorage` envelope instead of `Mojo.Depot` and cookies. There is no old-app data migration.

## BAC calculation model

**Decision:** Keep the legacy profile and calculation model: male/female, Widmark/Watson, imperial/metric, editable limit, age, and fixed 0.015 BAC/hour decay.

**Review outcome:** No post-legacy method is a clear enough general improvement to justify changing behavior in this rewrite. Total-body-water calculations are better supported than fixed volume-of-distribution estimates, and the app already offers Watson as an alternative to Widmark. Forrest, Seidl, Ulrich, and related equations are population-specific or incremental alternatives rather than a universal winner, and would add profile/UI complexity. The 0.015/hour elimination rate remains a reasonable population average for moderate drinkers, though individual rates vary widely.

**Implications:** Port the existing formulas and constants with parity tests. Do not add absorption modeling, user-adjustable elimination, or uncertainty ranges in this rewrite. Results remain estimates, so keep the safety disclaimer and avoid presenting them as measurements. Any suspected implementation bug still follows the legacy-behavior-change rule above: confirm with the owner before fixing it.

**References:**

- Maskell et al. (2020), [Total body water is the preferred method...](https://pubmed.ncbi.nlm.nih.gov/33099270) — TBW reduced error versus volume-of-distribution; Watson and Forrest both performed well.
- Maskell et al. (2019), [Evidence based survey of the distribution volume of ethanol](https://doi.org/10.1016/j.forsciint.2018.10.033) — Watson was best for men and Forrest for women in the studied cohort; no single equation dominated.
- Jones (2010), [Evidence-based survey of the elimination rates of ethanol from blood](https://pubmed.ncbi.nlm.nih.gov/20304569) — 0.015/hour is a reasonable average for moderate drinkers, with substantial individual variation.

