# Custom drink screen

## Intent

Build the custom drink screen and wire it into the main screen so users can log new drinks — either from scratch via **Add** or pre-filled from an existing drink via **Add again** — with live BAC/time preview, `oz`/`ml` conversion, past-24-hour time selection, inline validation, and automatic favorite saving. This completes the add-drink loop so the app is minimally usable, while structuring the form so future in-place drink editing can reuse it cleanly.

## Context

- Legacy implementation lives in `mojo/src/app/assistants/custom-drink-assistant.js` and `mojo/src/app/views/custom-drink/custom-drink-scene.html`, with drink validation and favorite upserting in `mojo/src/app/assistants/main-assistant.js` (`isValid`, `addDrink`, `saveFavorite`) and behavior documented in `mojo/src/app/views/help-man-entry/entries/add-a-drink.html`.
- Core domain functions already exist in `app/src/domain/`: `calcBacIncrease`, `roundBac`, and `calcTimeTo` (`bac.ts`), `ozToMl` and `mlToOz` (`conversions.ts`), `validateDrink` (`validation.ts`), `createDrink` and `addDrink` (`engine.ts`), and `Clock` (`clock.ts`).
- `useDomainStore` (`app/src/stores/domain.ts`) exposes `addDrink(draft, clock)` and persists changes automatically via the Pinia persistence layer, but does not yet upsert `favDrinks` when a drink is logged.
- `plan/spec-main-scene.md` establishes the main screen (`MainView.vue`, `DrinkHistoryList.vue`) with disabled placeholders for **Add** in the bottom navigation and **Add again** / **Edit** in each drink's `⋮` menu, deferring their wiring to this spec.
- `plan/decisions.md` constraints:
  - Vuetify 4 (MD3, mobile-first) with the shared top `v-app-bar` in `App.vue` and per-view `v-bottom-navigation` inside `v-main`.
  - Native `Temporal` API for all date/time logic (no `Date`).
  - User-centric Vitest + Vue Testing Library tests.
  - Owner-confirmed behavior updates recorded below (empty initial fields, inline validation, trimmed non-whitespace names, `0 < abv <= 100`, clearing invalid volume on unit toggle, DST-safe yesterday wrap, and favorite upsert starting at `count: 1` and bumping `updated` on unit changes).
- Per `app/AGENTS.md`, app code, comments, tests, and docs must describe behavior directly without referencing the old webOS/Mojo app.

## Scope

### In scope

- `/drinks/new` route and view (`CustomDrinkView.vue`), rendered inside the shared `v-app-bar` shell and owning its own `v-bottom-navigation` (**Back** action returning without saving), backed by a reusable `DrinkForm.vue` component designed to also support a future `/drinks/:index/edit` route.
- Wiring main screen entry points into `/drinks/new`:
  - Enable `MainView.vue`'s bottom-navigation **Add** button to navigate to `/drinks/new` (until the favorite drinks scene replaces it as the intermediate step).
  - Enable `DrinkHistoryList.vue`'s per-drink `⋮` menu **Add again** item to hand off the selected drink as a template and navigate to `/drinks/new` (keeping **Edit** disabled until the future edit route is implemented).
- Two initial states for `/drinks/new`:
  - Blank drink: Name, A.B.V., and Volume start empty; units default from `prefs.units` (`oz` for imperial, `ml` for metric); Time defaults to current local time; Name receives focus.
  - Pre-filled template drink: Name, A.B.V., Volume, and units pre-filled from the template; Time defaults to current local time; Volume receives focus.
- Volume unit toggle (`oz` / `ml`): converts valid positive numeric volumes in place via `ozToMl` / `mlToOz`, and clears the volume field to empty if the current value is blank or invalid.
- Local time input (`v-text-field` with native `type="time"`) defaulting to now; any edited time later than the current local time resolves to the same wall-clock time yesterday via `Temporal.ZonedDateTime.subtract({ days: 1 })` (DST-safe), with a hint indicating yesterday.
- Live BAC and time-to-zero preview computed reactively from `prefs`, `abv`, `vol`, and `units`, shown only when `vol > 0` and `0 < abv <= 100`.
- Inline Vuetify validation backed by `validateDrink`, preventing submission when invalid without discarding inputs or leaving the screen; `validateDrink` updated to trim `name`, reject whitespace-only names, and allow `abv` up to and including `100` (`0 < abv <= 100`).
- Submitting a valid drink: records the drink in `state`, upserts it into `favDrinks` (new favorites start at `count: 1`; existing favorites increment `count`, update `lastTime`, and bump `updated` when `abv`, `vol`, or `units` changes), persists once via `useDomainStore`, and navigates back to `/`.
- Cancel / Back actions that discard form inputs and navigate back without mutating domain state.
- Pure domain helpers for past-24-hour time resolution and favorite upserting, directly unit-tested with injected `Clock`.

### Out of scope

- In-place editing of an existing logged drink (`/drinks/:index/edit`) and wiring the per-drink **Edit** menu item — separate follow-up task; this spec only designs `DrinkForm.vue` and route naming to accommodate it cleanly.
- Favorite drinks screen UI (search, import/export, list selection, and rerouting MainView's **Add** button to favorites) — owned by the favorite drinks scene spec.
- Graph, Preferences, Help, and About views (their placeholders remain disabled).
- Alarm/notification scheduling on drink add — owned by the alarms and notifications spec.
- The hidden `mojo` theme styling — deferred until core screens are built.
- Persisting unfinished form drafts across reloads (excluded by the persistence spec).

## Dependencies

- Core BAC domain logic (`app/src/domain/`) — complete.
- Data model and persistence (`app/src/persistence/`, `app/src/stores/domain.ts`) — complete.
- Main scene (`plan/spec-main-scene.md`) — provides the shared `App.vue` navigation shell (`v-app-bar`), `MainView.vue`, and `DrinkHistoryList.vue` entry points wired by this spec.

## Implementation plan

- [ ] Update `validateDrink` in `app/src/domain/validation.ts` to trim `name`, reject whitespace-only names, allow `abv === 100` (`0 < abv <= 100`), and return the trimmed `name` in `result.drink`; update `validation.test.ts`.
- [ ] Add pure domain helpers (with injected `Clock` and time zone):
  - Resolve a `Temporal.PlainTime` (`HH:mm`) against the current `Temporal.ZonedDateTime`, stepping back one calendar day (`subtract({ days: 1 })`) when the wall-clock time today is in the future, returning `{ time: number, isYesterday: boolean }`.
  - Upsert a `FavoriteDrink` from a logged `DrinkDraft`: match by name -> update `abv`, `vol`, `units`, `lastTime`, increment `count`, and bump `updated` when `abv`, `vol`, or `units` changed; otherwise append a new favorite with `count: 1`, `lastTime: now`, and `updated: now`.
- [ ] Add a `useDomainStore` action (`logDrink`) that adds the drink and upserts the favorite in a single `$patch` so persistence writes once per submit.
- [ ] Add a small transient UI store (outside persistence) to hand off an optional template drink into `/drinks/new` without persisting drafts in `localStorage`.
- [ ] Register `/drinks/new` in `app/src/router/index.ts` (reserving `/drinks/:index/edit` for future in-place editing).
- [ ] Build `DrinkForm.vue` (reusable for add and future edit flows):
  - Props: optional initial drink values, `prefs`, `submitLabel`, optional `clock` (default `systemClock`); emits `submit(draft)` and `cancel`.
  - Fields: Name (`v-text-field`), A.B.V. (`v-text-field` with `%` suffix and `inputmode="decimal"`), Volume (`v-text-field` with `inputmode="decimal"`) paired with an `oz` / `ml` `v-btn-toggle` (`mandatory`), and Time (`v-text-field` with `type="time"` and a "Yesterday" hint when applicable).
  - Focus Name when blank; focus Volume (selected) when pre-filled.
  - On `oz` / `ml` toggle: convert finite positive volume via `ozToMl` / `mlToOz`; clear the volume field to `""` when blank or invalid.
  - Reactive live preview: when `vol > 0` and `0 < abv <= 100`, compute `roundBac(calcBacIncrease(prefs, draft))` and `calcTimeTo(roundedDelta, 0)` and render `"As of the time selected above, this drink will add <bac> to your BAC, and <time> to the time it takes your BAC to reach zero."`; hide otherwise.
  - Inline Vuetify validation rules matching `validateDrink` (non-empty trimmed name, `0 < abv <= 100`, `vol > 0`, valid time); block submission on invalid input without clearing fields.
  - Primary submit button (`submitLabel`, `"Add Drink"` on `/drinks/new`) and **Cancel** button.
  - If the user did not edit Time, submit with the current `clock` instant; if edited, submit with the resolved past-24-hour instant.
- [ ] Build `CustomDrinkView.vue` for `/drinks/new`: consumes any pending template drink from the transient store, renders `DrinkForm.vue` and its own `v-bottom-navigation` (**Back** action canceling without saving), commits via `useDomainStore().logDrink(...)` on submit, and navigates back to `/` (or previous route on cancel/back, falling back to `/`).
- [ ] Wire entry points on the main screen:
  - Enable `MainView.vue`'s bottom-navigation **Add** button to clear any stale template and navigate to `/drinks/new`.
  - Enable `DrinkHistoryList.vue`'s per-drink `⋮` menu **Add again** item to store the selected drink as a template and navigate to `/drinks/new` (keeping **Edit** disabled).
- [ ] Add unit tests for the new domain helpers: time resolution (earlier today, same minute, future time wrapping to yesterday, DST spring-forward/fall-back) and favorite upsert (new drink starting at `count: 1`, existing unchanged drink keeping `updated`, existing drink with changed `abv`, `vol`, or `units` bumping `updated`).
- [ ] Add/update Vue Testing Library component tests covering:
  - `CustomDrinkView` / `DrinkForm`: blank initial state in imperial and metric prefs, pre-filled template initialization and focus, `oz`/`ml` conversion (valid, blank, and invalid volume), live preview display (including `abv: 100`) and hiding on invalid/out-of-range inputs (`abv > 100`, `abv <= 0`, `vol <= 0`), time picker yesterday wrap-around and hint, inline validation errors blocking submit (including whitespace-only name), valid submit updating `state.drinks` and `favDrinks` and navigating to `/`, and Cancel / Back leaving domain state untouched.
  - Main-screen integration: tapping **Add** opens a blank `/drinks/new`, tapping **Add again** on a logged drink opens `/drinks/new` pre-filled with that drink's values and current time, and submitting adds a new drink to the list on `/` while **Edit** remains disabled.

## Acceptance criteria

- [ ] Tapping **Add** on the main screen opens `/drinks/new` with an empty form, units matching `prefs.units` (`oz` for imperial, `ml` for metric), current local time, and focus on Name.
- [ ] Choosing **Add again** from a logged drink's `⋮` menu opens `/drinks/new` pre-filled with that drink's Name, A.B.V., Volume, and units, Time set to now, and focus on Volume; submitting creates a new drink without modifying the original drink.
- [ ] Toggling `oz` / `ml` converts a valid positive volume with `ozToMl` / `mlToOz`; if volume is empty or invalid, the field is cleared to empty.
- [ ] Selecting a time later than the current local time resolves to the same wall-clock time yesterday (DST-safe) and displays a clear hint that it is yesterday.
- [ ] The live preview accurately reflects `prefs` (imperial/metric, Widmark/Watson), `abv`, `vol`, and `units`, accepts `abv` up to `100`, and is hidden when `abv` or `vol` is empty or out of range.
- [ ] Submitting invalid values (including whitespace-only names or `abv > 100`) shows inline field errors, prevents saving, keeps the user on the screen, and preserves their inputs.
- [ ] Submitting valid values trims the name, adds the drink (recalculating BAC and keeping drinks newest-first), creates a new favorite with `count: 1` or updates the existing matching favorite (incrementing `count`, updating `lastTime`, and updating `updated` on `abv`/`vol`/`units` changes), persists to `localStorage`, and navigates to `/`.
- [ ] Canceling (via **Cancel** or the view's bottom-navigation **Back** button) discards inputs, leaves `state` and `favDrinks` unchanged, and returns to the previous screen (or `/` if none).
- [ ] `DrinkForm.vue` is decoupled from route/store persistence so a future `/drinks/:index/edit` route can reuse it without duplicating form logic, and the view does not let the bottom navigation obscure form controls on mobile or desktop viewports.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual check in Firefox (desktop and mobile/Android viewport):
  - From `/`, tap **Add** and log a blank drink under both imperial and metric prefs; verify it appears on `/` with updated BAC/status and persists across reload in `localStorage`.
  - From a logged drink's `⋮` menu, choose **Add again**; confirm pre-filled fields, Volume focus, and that submitting adds a new drink without altering the original.
  - Toggle `oz` / `ml` with valid, blank, and invalid volume values.
  - Pick an earlier time today and a later time (resolving to yesterday); verify the "Yesterday" hint, stored timestamp, and BAC decay.
  - Trigger inline validation errors (empty/whitespace name, invalid ABV including `> 100`, invalid volume), correct them (including verifying `abv = 100` works), and submit.
  - Verify **Cancel**, bottom-nav **Back**, and browser back navigation leave state untouched and that the bottom navigation does not overlap form controls.
