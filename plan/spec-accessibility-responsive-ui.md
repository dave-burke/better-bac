# Accessibility and responsive UI pass

## Intent

Audit and polish every screen, component, and dialog in `app/` so Better BAC is accessible to keyboard and assistive-technology users (WCAG 2.1 AA baseline) and comfortable, readable, and touch-friendly from narrow mobile viewports (320px portrait and short landscape screens) up through tablets and desktop monitors, in both light and dark themes.

## Context

- All views and shared UI components are implemented in `app/src/`:
  - Shell & gates: `App.vue`, `components/PersistenceGate.vue`.
  - Views: `MainView.vue`, `CustomDrinkView.vue`, `FavoritesView.vue`, `GraphView.vue`, `PrefsView.vue`, `WelcomeView.vue`, `ManualTocView.vue`, `ManualEntryView.vue`, `AboutView.vue`, `NotFoundView.vue`.
  - Components: `CurrentStatusCard.vue`, `DrinkHistoryList.vue`, `DrinkForm.vue`, `BacChart.vue`, `AbvGuidance.vue`, `ClearDrinksDialog.vue`, `ClearFavoritesDialog.vue`, `ImportDrinksDialog.vue`, `ImportCustomUrlDialog.vue`.
  - Theme setup: `plugins/vuetify.ts` (Vuetify 4 MD3 baseline, `system`/`light`/`dark`) and `composables/useThemeSync.ts`.
- Known concrete gaps already visible in the codebase that this pass should address:
  - **Heading hierarchy:** `App.vue` renders `<h1>Better BAC</h1>` in `v-app-bar-title`, while `CurrentStatusCard.vue` and `DrinkHistoryList.vue` omit `tag="h2"` on `<v-card-title>`, `CustomDrinkView.vue` and populated `FavoritesView.vue` lack an `<h2>` page heading, and `NotFoundView.vue` renders a second `<h1>` instead of `<h2>`.
  - **Missing accessible labels & live regions:** `DrinkForm.vue`'s `oz`/`ml` `<v-btn-toggle>` has no `aria-label`; undo-delete snackbars in `MainView.vue` and `FavoritesView.vue` lack `role="status"` / polite announcement semantics; filtered search counts on `FavoritesView.vue` and the live BAC preview on `DrinkForm.vue` should be checked for polite screen-reader feedback.
  - **Chart accessibility:** `BacChart.vue` (`@unovis/vue`) renders an SVG with pointer-only crosshair tooltips (`VisCrosshair`) and `aria-label="Estimated BAC over time chart"`, leaving keyboard-only and screen-reader users without access to peak BAC, current BAC, limit, or projected times from the chart view.
  - **Narrow-screen & mobile-PWA responsiveness:**
    - `WelcomeView.vue`'s bottom-navigation label (`"Ok, I've read this. Let's continue..."`) risks clipping/truncation inside `<v-bottom-navigation>` on 320px–360px phones.
    - `CurrentStatusCard.vue` places the BAC figure and `"At or above your limit"` chip on a single non-wrapping flex row.
    - `DrinkHistoryList.vue` uses a `size="small"` overflow button per row (verify touch target >= 44×44 px) and should wrap long drink names cleanly beside timestamps.
    - `GraphView.vue` / `BacChart.vue` on narrow portrait (320px) and short landscape (~360px height) viewports (toggle buttons, axis labels, chart min-height).
    - `FavoritesView.vue` 3-item bottom navigation (`Custom drink`, `Update list`, `Back`), `PrefsView.vue` toggle button groups (`System / Light / Dark`), and `DrinkForm.vue` volume + units row at 320px width.
    - Safe-area bottom padding (`env(safe-area-inset-bottom)`) for standalone mobile PWAs with gesture bars.
  - **Focus management & keyboard navigation:** Route changes do not manage focus or provide a skip-to-content link; form validation failure in `DrinkForm.vue` and `PrefsView.vue` should move focus to the first invalid control; dialogs opened from overflow menus should trap and restore focus cleanly.
- Per `plan/decisions.md`, default to Vuetify components and theming, using custom CSS only where needed for layout and BAC presentation. Primary manual testing targets are Firefox desktop and Firefox Android.

## Scope

### In scope

- **Semantic structure and landmarks:**
  - Fix heading hierarchy across all 10 routes so every screen has a single `<h1>` (`App.vue` app bar when ready, or `PersistenceGate.vue` error screens when the app bar is hidden) followed by logical `<h2>` / `<h3>` headings without skipped levels.
  - Verify `<header>`, `<main>`, and `<nav>` landmarks (with distinct `aria-label`s on each view's `<v-bottom-navigation>` and any secondary nav regions).
  - Add a keyboard-accessible "Skip to main content" link (visually hidden until focused) in `App.vue`.
- **Keyboard navigation and focus management:**
  - Ensure every interactive element (menus, list items, toggles, switches, dialogs, snackbar actions, links, bottom navigation) is reachable and operable via keyboard (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, arrow keys where expected) with clearly visible focus indicators in both light and dark themes.
  - Add missing accessible names (e.g., `DrinkForm.vue` volume unit toggle, icon buttons, progress bars, form controls).
  - Move focus appropriately on route navigation (or to the main heading/container) and on validation failure in `DrinkForm.vue` and `PrefsView.vue` so keyboard users are not stranded.
  - Verify dialog focus trapping, `aria-labelledby` / `aria-describedby`, Escape dismissal, and focus restoration across all confirmation and import dialogs.
- **Screen-reader clarity and live regions:**
  - Add an accessible text summary to `GraphView.vue` / `BacChart.vue` exposing key figures for the selected range (current BAC, peak BAC, configured limit, projected time to limit/zero when active, and number of drinks in range) so non-visual and keyboard users get the essential information conveyed by the chart.
  - Audit `aria-live` / `role="status"` usage on snackbars (undo delete, notices, alarms), search result counts, form live preview, `WelcomeView.vue` countdown (avoid noisy every-second announcements while announcing when the continue button unlocks), and `PrefsView.vue` alarm status.
  - Ensure status states (such as `"At or above your limit"`, errors, and chart series) never rely on color alone.
- **Color contrast and motion preferences:**
  - Audit text, links, muted text (`text-medium-emphasis`), error/warning indicators, disabled controls, and `BacChart.vue` axes/lines/tooltips against WCAG 2.1 AA contrast ratios (4.5:1 normal text, 3:1 large text and UI components) in both `light` and `dark` themes; adjust colors/opacities where contrast falls short.
  - Respect `prefers-reduced-motion: reduce` for any custom transitions or animations.
- **Responsive layout and touch usability (320px to 1440px+):**
  - Audit and fix layout, wrapping, spacing, and overflow at `320px` (small phone), `375px`–`412px` (typical phone portrait), phone landscape (`~667×375` / `800×360`), tablet (`768px`), and desktop (`1024px`, `1440px`).
  - Ensure interactive touch targets meet at least 44×44 px on touch devices (especially icon buttons in `DrinkHistoryList.vue` and `FavoritesView.vue`, toggle buttons, and switches).
  - Fix any narrow-screen wrapping/truncation issues (`WelcomeView.vue` continue action, `CurrentStatusCard.vue` status row, `DrinkHistoryList.vue` long names, `FavoritesView.vue` bottom bar, `PrefsView.vue` button toggles, `DrinkForm.vue` volume row).
  - Handle standalone-PWA safe-area insets (`env(safe-area-inset-bottom)`) on bottom navigation bars without breaking desktop layouts.
- **Automated test coverage:**
  - Add `vitest-axe` as a devDependency and wire automated axe-core assertions into view/component tests to catch accessibility regressions automatically.
  - Update and expand Vue Testing Library tests to assert heading hierarchy, accessible names/roles, live regions, keyboard focus behavior, and the accessible chart summary.

### Out of scope

- Building the hidden `mojo` easter-egg theme (tracked under Future enhancements in `plan/overview.md`).
- An expandable raw data table of plotted chart points (a concise accessible text summary is sufficient).
- Changing BAC math, data schemas, or feature workflows.
- Full-screen desktop sidebar/rail redesign (keep the mobile-first Vuetify shell from `plan/decisions.md`).
- Playwright/Cypress visual regression infrastructure (rely on Vitest + Vue Testing Library + `vitest-axe` and structured manual viewport/a11y checks).

## Dependencies

- All core and secondary pages implemented and passing unit tests.

## Implementation plan

- [ ] Audit every view and component in `app/src/` with a structured checklist covering heading levels, landmarks, ARIA labels, focus order, dialogs, live regions, contrast (light + dark), touch targets, and narrow/landscape/desktop layouts.
- [ ] Fix heading hierarchy and landmarks across `App.vue`, `CurrentStatusCard.vue`, `DrinkHistoryList.vue`, `CustomDrinkView.vue`, `FavoritesView.vue`, `NotFoundView.vue`, and `PersistenceGate.vue`, and add a focus-visible skip link in `App.vue`.
- [ ] Fix accessible names, form focus-on-error, and live regions across `DrinkForm.vue`, `PrefsView.vue`, `MainView.vue`, `FavoritesView.vue`, `WelcomeView.vue`, and all dialog components.
- [ ] Add an accessible text summary of the plotted BAC series to `GraphView.vue` / `BacChart.vue` and verify keyboard operability of graph controls and contrast of chart lines/axes/tooltips in light and dark themes.
- [ ] Fix responsive layout, wrapping, touch-target sizing, and bottom-nav safe-area spacing across all views (tested at 320px, 375px, mobile landscape, 768px, and 1280px+).
- [ ] Audit light and dark theme contrast (including links, `text-medium-emphasis`, error chips/text, and chart elements) and `prefers-reduced-motion` behavior; adjust theme tokens or scoped styles where needed.
- [ ] Add `vitest-axe` to `app/` devDependencies and add/update component tests in `app/src/` covering automated axe checks, headings, accessible names, live regions, focus behavior, and the chart summary.
- [ ] Run automated checks (`test:unit`, `type-check`, `lint`, `format:check`, `build`) and perform manual keyboard, Firefox Accessibility Inspector / Lighthouse, and mobile viewport audits.

## Acceptance criteria

- [ ] Every route has a valid heading hierarchy (single `<h1>`, logical `<h2>`/`<h3>` structure) and properly labeled landmarks (`banner`, `main`, `navigation`).
- [ ] All interactive flows (onboarding, adding/deleting drinks, searching/importing favorites, editing prefs, viewing the graph, reading the manual, and dismissing dialogs) are fully operable using only a keyboard, with visible focus rings and no focus traps.
- [ ] `GraphView.vue` / `BacChart.vue` provides an accessible text summary of key BAC data for the active range so screen-reader and keyboard users are not locked out of chart information.
- [ ] Light and dark themes meet WCAG 2.1 AA contrast guidelines for text, links, status indicators, form controls, and chart elements, and no information is conveyed by color alone.
- [ ] All views render without horizontal overflow, clipped labels, overlapping controls, or cramped touch targets (< 44×44 px on primary/row actions) across 320px mobile portrait, mobile landscape, tablet, and desktop viewports.
- [ ] Firefox Accessibility Inspector and Lighthouse Accessibility audits report zero serious/critical issues across core routes.
- [ ] `vitest-axe` checks pass across core views/components alongside `npm run test:unit`, `npm run type-check`, `npm run lint`, `npm run format:check`, and `npm run build` in `app/`.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox desktop (with Responsive Design Mode and Firefox Accessibility Inspector), Firefox Android, and Chromium Lighthouse:
  - Navigate the entire app using keyboard only (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`) in both light and dark modes; verify skip link, focus visibility, form errors, and dialog focus restoration.
  - Check every route at `320×568`, `375×667`, `667×375` (landscape), `768×1024`, and `1440×900`—including populated states (multiple drinks, long drink names, over-limit chip, active graph projection, 3-button favorites bottom nav, and welcome countdown).
  - Run Accessibility Inspector contrast checks and Lighthouse Accessibility audits in both light and dark themes.
  - Spot-check with a screen reader (e.g., Orca on Linux or TalkBack on Android) on Main, Custom Drink, Preferences, Favorites, and Graph views.
