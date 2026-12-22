# Overview

The modern Better BAC Progressive Web App lives in `app/`; the original webOS app remains in `mojo/` for Lunacy, LuneOS, Luna DE, and webOS users. Tasks are listed in canonical order and track status with checkboxes.

## Foundation

- [x] Define tech stack — Vue 3/TypeScript/Vite/npm/GitHub Pages, Vue Router/Pinia, Vitest/Vue Testing Library, ESLint/Prettier, and `vite-plugin-pwa`; recorded in `decisions.md`.
- [x] Determine UXP — Vuetify 4 with its default theme and a mobile-first responsive layout; recorded in `decisions.md`.
- [x] Create skeleton project — `app/` with routing, PWA manifest/service worker, CI, test harness, and a deployable empty shell.
- [x] Review BAC estimation methods — keep Widmark/Watson and fixed 0.015/hour decay; rationale and references in `decisions.md`.
- [x] Port core BAC domain logic — BAC math (Widmark/Watson), decay, time-to-target, conversions, formatting, validation, defaults, plus the drink-state engine (recalculate/soberUp/history cleanup) currently embedded in `main-assistant.js` and `stage-assistant.js`; unit tests must match legacy behavior except for approved fixes.
- [x] Design data model and persistence — replace `Mojo.Depot` with `localStorage` for `state`, `prefs`, and `favDrinks`; define schema, migrations, and storage limits.
- [x] Map webOS integrations to web APIs — decisions recorded in `decisions.md`: alarms/notifications included; file import/export via browser file input/save dialogs; first-launch flags via `localStorage`; email export and app-catalog links out of scope.

## Core pages

Convert in this order so each stage is runnable and testable.

### Wave 1

- [x] Convert main scene — current BAC/status, drink list with history dividers, swipe/delete, clear-all, and 30s refresh; testable with seeded state.

### Wave 2

- [x] Convert custom drink scene — add/edit drink, unit toggle, time picker, live BAC/time preview, and validation; completes the add-drink loop so the app is minimally usable.
- [x] Convert prefs scene — profile, units, calc method, history limits, and alarms; unit conversion and persistence make BAC results meaningful.

### Wave 3

- [x] Convert favorite drinks scene — searchable saved drinks, tap-to-add, delete, import (web/custom URL/file picker), export via save dialog, and the import dialogs.
- [x] Convert graph scene — BAC-over-time chart with 12h/24h/all ranges.

## Secondary pages

- [x] Convert first-time scene — one-time safety disclaimer/onboarding.
- [x] Convert about scene.
- [x] Convert user manual — wire the Help menu item directly to the user manual (table of contents, entry template, and all manual entries; no support email or separate help hub).
- [x] Implement alarms and notifications — best-effort scheduling with web notification APIs; notification taps open the main scene (no separate dashboard).

## Release readiness

- [x] Verify legacy parity — recalculation, decay, history cleanup, formatting, validation, favorites, and edge cases checked against the Mojo app; intentional differences documented in `decisions.md`.
- [x] Remove the legacy-parity fixture — domain tests use standalone expected values, and `legacy-parity.json` is deleted.
- [x] PWA polish — production icons, manifest metadata, offline precache, prompt-based updates, and installability.
- [x] Accessibility and responsive UI pass — semantic headings/landmarks, keyboard/focus handling, chart summary, live regions, contrast, touch targets, and responsive layouts.
- [x] Deployment — GitHub Pages workflow, version `2.0.0`, release process, and live-PWA documentation. Live smoke checks run after the first `master` deploy.

## Future enhancements

- [x] Update official drink feed — add `units` (`oz`/`ml`) to `better-bac-drinks.json` on S3 (fixing the three metric-volume entries: Banfi Rosa Regale, Chimay Trappist Red Ale, and Duvel Belgian Golden Ale).
- [x] Find and fix dead URLs — audit and update external links across the user manual and about screen.
- [ ] Improve drink division — make the line between drinks in and out of your system more visually apparent, and remove the "Being processed" category.
- [ ] Implement in-place drink editing
- [ ] Improve performance when drink list is large (after import from web). Consider browser indexedDB for fav drinks. Consider "all drinks" vs explicitly marked "favorites"
- [ ] Improved calculations (new models, if they exist, calculate and graph absorption curve)
- [x] Apply Mojo-inspired light and dark themes — use the legacy Mojo palette for the default light theme and a matching dark theme while keeping Vuetify's standard component structure.
