# Convert user manual

## Intent

Enable the **Help** entry point in the shared app bar overflow menu so it opens Better BAC's in-app User Manual directly—table of contents plus all nine help topics—updated to accurately describe the PWA's actual screens, controls, math, and limitations offline at any time.

## Context

- Legacy implementation:
  - `mojo/src/app/assistants/help-assistant.js` and `mojo/src/app/views/help/` (originally a hub linking to User manual, Changelog, and Support email; with Changelog removed and Support email out of scope, **Help** navigates directly to the User Manual TOC).
  - `mojo/src/app/assistants/help-man-assistant.js` and `mojo/src/app/views/help-man/` (`help-man-scene.html`, `man-toc-entry.html`).
  - `mojo/src/app/assistants/help-man-entry-assistant.js` and `mojo/src/app/views/help-man-entry/help-man-entry-scene.html`.
  - Nine topic entries in `mojo/src/app/views/help-man-entry/entries/`: `main-scene.html`, `prefs-scene.html`, `add-a-drink.html`, `graph-scene.html`, `abv-howto.html`, `calculations.html`, `accuracy.html`, `when-to-add.html`, and `source.html`.
- Existing app code in `app/src/`:
  - `App.vue` renders a disabled placeholder `<v-list-item role="menuitem" title="Help" disabled aria-disabled="true" />` in the shared overflow menu.
  - `components/AbvGuidance.vue` already renders a short inline ABV summary on `FavoritesView.vue`; the manual's **How do I know the ABV of my drink?** topic covers the fuller guide (proof, ABW, multi-ingredient mixed drinks).
  - Actual implemented behavior that differs from the 2010 legacy manual text:
    - **Main screen:** Time to limit/zero is shown in hours and minutes (`1h30m`), not raw minutes; drinks are deleted via the per-drink `⋮` action menu (**Delete**, with **Undo**) rather than swipe-to-delete; **Add again** is also in the per-drink `⋮` menu.
    - **Preferences:** Includes **Appearance** (`System`, `Light`, `Dark`); **Alarms** uses best-effort browser notifications (defaulting off and prompting for permission on toggle) rather than webOS system wakeups.
    - **Adding a drink:** Tap **Add** -> search/select a saved drink or tap **Custom drink**; **Back** / **Cancel** buttons replace the webOS back gesture; **Add again** lives in each drink's `⋮` menu; email export ("To The Author") was removed and replaced by web/URL/file import and JSON file export.
    - **Graph:** Uses **12 Hours** / **24 Hours** / **All** toggle buttons, updates automatically every 30 seconds while visible (matching the main screen), shows a dashed BAC limit reference line, supports a **Project to zero** future projection line, and supports point tooltips.
    - **Calculations & Source code:** Repository moved to `https://github.com/dave-burke/better-bac` with BAC math in `app/src/domain/bac.ts`.
    - **ABV How-to:** Fix the Margarita mixed-drink math error (3 oz tequila at 40% + 2 oz triple sec at 15% + 1 oz lime juice = 1.5 oz pure alcohol in **6 oz** total = **25% ABV**, rather than dividing by 5 oz).
    - **2010 citation URLs:** Keep existing citation URLs in `How accurate is this?` and `How is my BAC calculated?` for now; auditing and fixing dead URLs is tracked separately under Release readiness in `plan/overview.md`.
- `plan/decisions.md` & `app/AGENTS.md` constraints:
  - Support email and app-catalog review links are out of scope; omit both.
  - No references to Mojo, webOS, Palm, or legacy scene names inside `app/` source, UI copy, comments, tests, or docs.
  - Vuetify 4 (Material Design 3) mobile-first layout with shared top `v-app-bar` and view-owned `v-bottom-navigation`.
  - Keep results framed as estimates and preserve safety warnings.

## Scope

### In scope

- Enable the **Help** menu item in `App.vue`'s overflow menu on all routes to navigate directly to `/help`, disabled only when already on `/help` (matching `Preferences` and `About`).
- **Typed manual registry (`app/src/manual/`):**
  - Central ordered array of manual topics (`slug`, `title`, `component`) so the table of contents, route lookup, and tests share a single source of truth—no raw `v-html` templates.
  - Nine topic content components (updated for PWA accuracy while keeping the author's tone and explanations):
    1. `main-screen` — **Main screen**
    2. `preferences` — **Preferences**
    3. `adding-a-drink` — **Adding a drink**
    4. `graphing-your-drinks` — **Graphing your drinks**
    5. `abv-howto` — **How do I know the ABV of my drink?** (with fixed 6 oz / 25% Margarita calculation)
    6. `calculations` — **How is my BAC calculated?**
    7. `accuracy` — **How accurate is this?**
    8. `when-to-add` — **When should I add a drink?**
    9. `source-code` — **Where can I find the source code?**
- **Table of contents view (`/help`, `name: 'help'`, `ManualTocView.vue`):**
  - Displays **User Manual** card (`h2`) with a `v-list` of all nine topics; tapping any item navigates to `/help/:slug`.
  - Explicitly omits changelog, support email, and review-app links.
  - View-owned `v-bottom-navigation` with **Back** returning to the previous route or `/`.
- **Manual entry view (`/help/:slug`, `name: 'manual-entry'`, `ManualEntryView.vue`):**
  - Renders the matched topic's title (`h2`) and Vue content component inside a readable, cleanly spaced Vuetify card (`max-width="720"`).
  - Supports internal cross-links between topics (e.g., from **Preferences** to **How is my BAC calculated?**, and from **Adding a drink** to **How do I know the ABV of my drink?**) using `<RouterLink>` instead of plain text references.
  - All external links open safely in a new tab (`target="_blank" rel="noopener noreferrer"`).
  - Graceful fallback when `:slug` does not match any topic ("Manual topic not found" with a button/link back to `/help`).
  - View-owned `v-bottom-navigation` with **Back** returning to `/help` (or previous route).
- Unit/component tests (`ManualTocView.test.ts`, `ManualEntryView.test.ts`, and updated `App.test.ts`) verifying overflow-menu navigation, disabled state on `/help`, TOC listing, navigation to every topic, fixed Margarita math, cross-links, external link safety attributes, unknown-slug fallback, and **Back** navigation.

### Out of scope

- Separate Help hub view, changelog view, support email (`mailto:`), or app-catalog links.
- Auditing and replacing dead 2010 citation URLs (tracked separately in `plan/overview.md` under Release readiness).
- Documenting the disabled **Edit** drink action until in-place drink editing is implemented.
- Full-text search across manual articles or a Markdown build pipeline.
- Rewriting the underlying BAC formulas or adding new pharmacology references beyond keeping existing explanations accurate.

## Dependencies

- Shared navigation shell in `app/src/App.vue` and router in `app/src/router/index.ts`.
- All core scenes (Main, Prefs, Custom Drink, Favorites, Graph) are complete so manual copy can accurately describe shipped UI.

## Implementation plan

- [ ] Create `app/src/manual/` containing:
  - `topics.ts`: typed `ManualTopic` registry (`slug`, `title`, `component`) and `findManualTopic(slug)` helper.
  - Nine clean Vue topic components (`MainScreenTopic.vue`, `PreferencesTopic.vue`, `AddingADrinkTopic.vue`, `GraphingTopic.vue`, `AbvHowtoTopic.vue`, `CalculationsTopic.vue`, `AccuracyTopic.vue`, `WhenToAddTopic.vue`, `SourceCodeTopic.vue`) with updated PWA copy, fixed Margarita calculation (6 oz total -> 25% ABV), `<RouterLink>` cross-references between related topics, `dave-burke/better-bac` repo/code links, and `target="_blank" rel="noopener noreferrer"` on external links.
- [ ] Build `app/src/views/ManualTocView.vue`:
  - Render **User Manual** (`h2`) with clickable list items for every topic in `MANUAL_TOPICS`.
  - Own `<v-bottom-navigation>` with **Back** returning to the previous route or `/`.
- [ ] Build `app/src/views/ManualEntryView.vue`:
  - Look up `route.params.slug` via `findManualTopic`.
  - Render the topic title (`h2`) and dynamic `<component :is="topic.component" />` inside a card with clean prose spacing, or an inline not-found state linking back to `/help`.
  - Own `<v-bottom-navigation>` with **Back** returning to `/help` (or previous route).
- [ ] Register `/help` (`name: 'help'`) and `/help/:slug` (`name: 'manual-entry'`) in `app/src/router/index.ts`.
- [ ] Update `app/src/App.vue` to wire the **Help** overflow menu item to `router.push({ name: 'help' })`, disabled when `route.name === 'help'`.
- [ ] Update `app/src/App.test.ts` and add `ManualTocView.test.ts` and `ManualEntryView.test.ts` covering:
  - Opening `/help` from the app bar overflow menu, **Help** showing disabled while on `/help`, and returning via **Back**.
  - Rendering all nine TOC titles in canonical order (with no changelog, support email, or review links) and navigating to a topic on click.
  - Rendering every registered topic by slug without errors, verifying its heading and non-empty prose (including the corrected 6 oz / 25% Margarita example).
  - Following an in-manual `<RouterLink>` cross-reference (e.g., **Preferences** -> **How is my BAC calculated?**).
  - Verifying external links include `target="_blank"` and `rel="noopener noreferrer"` and point to `dave-burke/better-bac` (not the old repository).
  - Handling an unknown slug `/help/does-not-exist` with a clear fallback and working link back to `/help`.
  - Navigating **Back** from entry -> TOC -> previous route (and direct-load fallback to `/`).

## Acceptance criteria

- [ ] Selecting **Help** from the shared app bar overflow menu navigates directly to `/help` (User Manual table of contents), and the **Help** menu item is disabled while already on `/help`.
- [ ] `/help` displays all nine manual topics in order (with no changelog, support email, or app-catalog review links), and tapping any topic opens `/help/:slug` with the matching heading and full article content.
- [ ] Manual copy accurately reflects the current PWA UI and behavior (per-drink `⋮` menu Delete/Undo and Add again, Appearance theme toggle, favorites import/export without email, auto-updating graph with limit line and projection, fixed 6 oz / 25% Margarita example, GitHub `better-bac` repo and `app/src/domain/bac.ts` link) with no legacy webOS/Mojo terminology.
- [ ] Cross-references between topics work as clickable in-app links, and external links open safely in a new tab (`target="_blank" rel="noopener noreferrer"`).
- [ ] Visiting an unknown `/help/:slug` shows a clear fallback state with a working link back to `/help`.
- [ ] **Back** navigation works reliably from topic -> TOC -> originating route (falling back to `/` on direct load).
- [ ] Manual pages are readable and responsive on mobile and desktop viewports in `light` and `dark` themes, work offline via the PWA precache, and pass unit tests, type-check, lint, format check, and build.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/responsive viewport):
  - Open **Help** from the overflow menu on `/` and `/prefs`, confirm the User Manual TOC opens directly, open each of the nine topics, check typography/headings/lists in both light and dark themes, test cross-links and external links, and verify **Back** navigation.
  - Visit `#/help/unknown-topic` to verify the fallback UI.
  - Verify manual pages load offline in a built preview (`npm run preview`) with network disabled.
