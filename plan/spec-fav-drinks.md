# Convert favorite drinks scene

## Intent

Build the Favorite Drinks screen as the primary step when adding a drink: users can search their saved drinks, tap one to pre-fill the custom drink form, jump straight to a blank custom drink, delete or clear saved drinks, import drinks from the official feed, a custom URL, or a local JSON file, and export their saved drinks as a JSON file.

## Context

- Legacy implementation lives in `mojo/src/app/assistants/fav-drinks-assistant.js`, `mojo/src/app/assistants/dialogs/import-drinks-dialog.js`, `mojo/src/app/assistants/dialogs/import-custom-dialog.js`, `mojo/src/app/views/fav-drinks/` (`fav-drinks-scene.html`, `drink-list-container.html`, `drink-list-entry.html`, `drink-list-empty.html`), `mojo/src/app/views/dialogs/` (`import-drinks-dialog.html`, `import-custom-dialog.html`), and `mojo/src/app/views/help-man-entry/entries/add-a-drink.html`.
- Existing domain and persistence code in `app/src/`:
  - `FavoriteDrink` and import prefs (`customDrinkUrl`, `importNew`, `importUpdated`) are already modeled and validated in `domain/types.ts`, `domain/defaults.ts`, and `persistence/validate.ts`.
  - `useDomainStore` (`stores/domain.ts`) already holds `favDrinks`, `prefs`, and `consumeFirstLaunchFlag(key)` backed by `localStorage` persistence.
  - `domain/formatting.ts` provides `formatName` and `formatAbv`.
- Related specs:
  - `plan/spec-main-scene.md` establishes the shared top `v-app-bar` overflow menu in `App.vue` and `MainView.vue`'s bottom-navigation **Add** button.
  - `plan/spec-custom-drink.md` establishes `/drinks/new` (`CustomDrinkView.vue`) and the transient drink-template store for handing off pre-filled drinks without persisting drafts, and defers rerouting MainView's **Add** button to this spec.
  - `plan/spec-prefs-scene.md` adds `setPrefs(partial)` to `useDomainStore` and defers `customDrinkUrl`, `importNew`, and `importUpdated` to this spec.
- `plan/decisions.md` constraints:
  - Vuetify 4 (MD3, mobile-first) with shared top `v-app-bar` in `App.vue` and per-view `v-bottom-navigation` inside `v-main`.
  - Keep the official web feed (`https://s3.us-east-1.amazonaws.com/net.snew.better-bac/better-bac-drinks.json`, CORS-enabled) and custom-URL import; attempt `fetch()` directly without a separate connectivity pre-check.
  - Replace webOS USB import with a browser file input and replace email export ("To the author" / "To someone else") with a browser file download (`better-bac-drinks.json`).
  - **Favorite-drink imports must not overwrite the user's volume** (nor serving units, usage count, or last-used timestamp).
  - First-launch flags stored via `localStorage` (`domain.flags`).
  - Native `Temporal` API (`Clock`) for timestamps; user-centric Vitest + Vue Testing Library tests; no legacy references in `app/`.
- Owner-confirmed behavior details:
  - Default missing `units` in imported v1.0 feeds to `'oz'` (updating the official S3 feed to include `units` is tracked separately in `plan/overview.md`), and include `units` on export.
  - Flag an existing favorite as updated whenever `imported.abv !== existing.abv` (matching legacy behavior, as the live feed mixes 10-digit second and 13-digit millisecond `updated` values), updating only `abv` and `updated`.
  - Sort saved drinks case-insensitively alphabetically (`localeCompare` with `sensitivity: 'base'`).
  - Navigate from `/favorites` to `/drinks/new` via `router.replace('/drinks/new')` so canceling or going back from `/drinks/new` returns directly to `/`.
  - Include the ABV estimation tips with an updated `https://www.beeradvocate.com/` link in the empty state.

## Scope

### In scope

- `/favorites` route and view (`FavoritesView.vue`), rendered inside the shared `v-app-bar` shell and owning its own `v-bottom-navigation`:
  - **Custom drink** — clears any pending template and replaces the route with `/drinks/new`.
  - **Update list** — fetches the official web feed (disabled while an import request is in flight).
  - **Back** — returns to the previous route (or `/` if none).
- Reroute `MainView.vue`'s bottom-navigation **Add** button to `/favorites`.
- **Route-scoped actions in `App.vue`'s overflow menu (`⋮`)** when on `/favorites`:
  - **Import from web (official)**
  - **Import from custom URL**
  - **Import from file**
  - **Export drinks** (disabled when `favDrinks` is empty)
  - **Clear saved drinks** (disabled when `favDrinks` is empty)
- **Searchable favorite drinks list:**
  - Clearable search field filtering case-insensitively by substring match on drink `name`.
  - Drinks displayed sorted case-insensitively alphabetically by name, showing `formatName(drink.name)` and `formatAbv(drink.abv)`.
  - Tapping a drink stores it in the transient drink-template store and replaces the route with `/drinks/new` (so Cancel/Back from `/drinks/new` returns directly to `/`).
  - Per-row trailing delete icon button (`@click.stop`, accessible label `Delete <drink name>`) deletes the favorite immediately, persists, and offers an **Undo** snackbar that restores the drink if tapped.
  - Responsive performance for up to 1,000 saved drinks on mobile and desktop.
  - Helpful empty states:
    - When no saved drinks exist: guidance pointing to **Update list** and **Custom drink**, plus concise ABV estimation tips and a `https://www.beeradvocate.com/` link.
    - When a search matches no drinks: `"No drinks found"` with quick actions to clear search or add a custom drink, plus the ABV estimation guidance.
- **Clear saved drinks:** confirmation dialog (`"Are you sure you want to clear all your saved drinks?"`) that clears `favDrinks` and persists only on confirmation.
- **Pure domain module (`app/src/domain/favorites.ts`)** with named constants (`OFFICIAL_DRINKS_URL`, `DRINKS_EXPORT_FILENAME`, `DRINKS_EXPORT_VERSION`, `MAX_FAVORITE_DRINKS = 1000`, `DEFAULT_IMPORT_UNITS = 'oz'`):
  - Case-insensitive alphabetical sorting, case-insensitive substring filtering, and 1,000-item cap pruning (evicting drinks with the oldest `lastTime` first).
  - Feed JSON parsing and validation (`version`, finite `updated`, array `data`; per-drink trimmed non-empty `name`, finite `0 < abv <= 100`, finite `vol > 0`, optional `units` defaulting to `'oz'` when omitted, finite `updated >= 0`; deduplicating duplicate names within an imported file).
  - Import diffing (`newDrinks` vs `updatedDrinks` where `imported.abv !== existing.abv`, using a `Map<string, FavoriteDrink>`) and merging:
    - New drinks added with `count: 0` and `lastTime: 0`.
    - Updated drinks update **only** `abv` and `updated`, preserving the user's `vol`, `units`, `count`, and `lastTime`.
  - Export JSON serialization via `JSON.stringify` (`{ version: '1.0', updated, data: [{ name, abv, vol, units, updated }] }` with `drink.updated ?? 0`).
  - Custom URL validation (`http:` / `https:`).
- **Import flows and dialogs:**
  - Direct `fetch()` with loading indicator and clear error feedback for 404, non-OK HTTP responses, network/offline/CORS failures, and invalid feed JSON.
  - **Custom URL dialog (`ImportCustomUrlDialog.vue`):** pre-filled with `prefs.customDrinkUrl`, inline URL validation, saves `customDrinkUrl` to `prefs`, and fetches on **Import**.
  - **File import:** browser `<input type="file" accept=".json,application/json">` reading text via `file.text()` and reusing the exact same parser and review dialog (resetting the input afterward so the same file can be selected again).
  - **Import review dialog (`ImportDrinksDialog.vue`):**
    - If 0 new and 0 updated drinks are found, skips the dialog and displays `"No updates found. You have all the latest A.B.V. data."`
    - Otherwise shows `"Updates found!"` with counts and checkboxes for new drinks and updated drinks (initialized from `prefs.importNew` and `prefs.importUpdated`, disabling checkboxes with 0 count and disabling **Import selected** when nothing applicable is checked), plus a note that existing serving volumes are preserved.
    - On submit, merges, prunes, sorts, saves `favDrinks` + `prefs.importNew` + `prefs.importUpdated` in one atomic store `$patch`, and shows a snackbar `"You now have <N> saved drinks."`
- **Export flow:** downloads `better-bac-drinks.json` via `Blob` + `URL.createObjectURL` + `<a download>` (revoking the object URL afterward).
- **First-time import prompt and reminder:**
  - On first visit to `/favorites` (`favDrinks-suggestImport` flag unset), prompt `"Do you want to download the A.B.V. values for hundreds of drinks from the internet?"` (**Yes!** / **Not now**).
  - **Not now** consumes `favDrinks-remindImport` and informs the user they can tap **Update list** later.
  - **Yes!** runs the official web import; after the import dialog closes (when updates were shown), consumes `favDrinks-remindImport` once and reminds the user they can check back anytime with **Update list**.
- Unit tests for `domain/favorites.ts` and Vue Testing Library tests covering list/search/select/delete/undo, clear-all, web/custom-URL/file imports, import review dialog, volume preservation, export download, first-time flags, and MainView **Add** routing.

### Out of scope

- Email export ("To the author" / "To someone else") — explicitly excluded in `plan/decisions.md`.
- Editing a favorite drink in place without logging it (favorites continue to update when logged via `/drinks/new`).
- User-configurable max favorites cap (keeps the constant `1000` cap).
- Updating the official S3 feed to include explicit `units` on each entry (tracked as a separate task in `plan/overview.md`).
- Graph, Help, About, First-time disclaimer, and Alarms/Notifications scenes.

## Dependencies

- Core BAC domain logic (`app/src/domain/`) and persistence (`app/src/persistence/`, `app/src/stores/`).
- Main scene (`plan/spec-main-scene.md`) — provides `App.vue`'s shared `v-app-bar` overflow menu and `MainView.vue`'s **Add** button.
- Custom drink scene (`plan/spec-custom-drink.md`) — provides `/drinks/new` and the transient drink-template store.
- Prefs scene (`plan/spec-prefs-scene.md`) — provides `useDomainStore().setPrefs(...)`.

## Implementation plan

- [ ] Add `app/src/domain/favorites.ts` with named constants (`OFFICIAL_DRINKS_URL`, `DRINKS_EXPORT_FILENAME`, `DRINKS_EXPORT_VERSION`, `MAX_FAVORITE_DRINKS`, `DEFAULT_IMPORT_UNITS`) and pure functions: `sortFavorites`, `pruneFavorites`, `filterFavorites`, `parseDrinkFeed`, `analyzeFavoriteImport`, `mergeFavoriteImport`, `serializeFavoritesExport`, and `validateImportUrl`.
- [ ] Add atomic favorite store actions to `useDomainStore` (`app/src/stores/domain.ts`): `applyFavoriteImport(favorites, importPrefs)`, `removeFavoriteByName(name)`, `restoreFavorite(favorite)`, and `clearFavorites()`; ensure `upsertFavorite` (from custom drink) also respects sorting/pruning.
- [ ] Add a clean route-scoped overflow-menu mechanism between `App.vue` and views so `FavoritesView.vue` can register its Import (web/custom URL/file), Export, and Clear saved drinks actions inside the shared `v-app-bar` `⋮` menu without duplicating top menus or moving dialog state into `App.vue`.
- [ ] Build supporting dialogs:
  - `ImportCustomUrlDialog.vue` — URL text field pre-filled from `prefs.customDrinkUrl`, inline `http:`/`https:` validation, **Import** / **Cancel**.
  - `ImportDrinksDialog.vue` — `"Updates found!"` review dialog with new/updated counts, checkboxes bound to `prefs.importNew`/`prefs.importUpdated`, note that existing volumes are kept, **Import selected** / **Cancel**.
  - `ClearFavoritesDialog.vue` — confirmation dialog for clearing all saved drinks.
- [ ] Build `FavoritesView.vue`:
  - Search field, sorted/filtered drink list, tap-to-add handoff (`router.replace('/drinks/new')`), per-row delete + Undo snackbar, and empty/no-matches states (with ABV guidance and `https://www.beeradvocate.com/` link).
  - Hidden file input for JSON import and Blob download helper for `better-bac-drinks.json` export.
  - Web fetch handler with loading state and structured error dialog/alert handling.
  - First-time import prompt (`favDrinks-suggestImport`) and one-time update reminder (`favDrinks-remindImport`).
  - View-owned `v-bottom-navigation` with **Custom drink** (`router.replace('/drinks/new')`), **Update list**, and **Back**.
- [ ] Register `/favorites` (`name: 'favorites'`) in `app/src/router/index.ts` and update `MainView.vue`'s bottom-navigation **Add** button to navigate to `/favorites`.
- [ ] Add pure domain unit tests in `app/src/domain/favorites.test.ts` covering:
  - Case-insensitive sorting, case-insensitive filtering, and 1,000-drink pruning (retaining recently used drinks over `lastTime: 0` entries).
  - `parseDrinkFeed` valid v1.0 feeds (with and without `units`), duplicate names in a feed, invalid drinks skipped, and malformed/empty/missing-field errors.
  - `analyzeFavoriteImport` and `mergeFavoriteImport` verifying new drinks get `count: 0`/`lastTime: 0` and updated drinks update only `abv`/`updated` while preserving `vol`, `units`, `count`, and `lastTime`, plus safe handling of object-prototype drink names.
  - `serializeFavoritesExport` round-tripping through `parseDrinkFeed` (including drink names with quotes and `updated: undefined` defaults).
  - `validateImportUrl` valid/invalid URLs.
- [ ] Add Vitest + Vue Testing Library component and integration tests covering:
  - Tapping **Add** on `/` navigates to `/favorites`.
  - Rendering defaults sorted case-insensitively alphabetically, live search filtering, no-matches state, and empty-list state.
  - Tapping a favorite hands it off as a template to `/drinks/new` via `replace`, tapping **Custom drink** opens a blank `/drinks/new` via `replace`, and canceling from `/drinks/new` returns directly to `/`; tapping **Back** from `/favorites` returns to `/` without mutating state.
  - Deleting a favorite updates the list and persists; tapping **Undo** restores it.
  - Clearing all saved drinks requires confirmation and disables Export / Clear when empty.
  - Official web import (mocked `fetch`): success with new/updated drinks, checkbox selection persisting `importNew`/`importUpdated`, preserving user `vol`/`units`/`count`/`lastTime`, "No updates found" case, 404 error, network/CORS error, and invalid JSON error.
  - Custom URL import dialog: pre-filled URL, validation, saving `customDrinkUrl`, and fetching.
  - File picker import (valid JSON and invalid JSON) and Export download generating valid `better-bac-drinks.json` JSON.
  - First-time import prompt (`Yes!` flow with reminder vs `Not now` flow) firing only once across remounts.

## Acceptance criteria

- [ ] Tapping **Add** on `/` opens `/favorites`, showing a search box, saved drinks sorted case-insensitively alphabetically with name and ABV, and a bottom navigation bar with **Custom drink**, **Update list**, and **Back**.
- [ ] Typing in the search field filters drinks case-insensitively; clearing restores the full list; empty list and no-match states provide clear guidance and actions (including ABV estimation tips and the `https://www.beeradvocate.com/` link).
- [ ] Tapping a favorite opens `/drinks/new` pre-filled with that drink's Name, A.B.V., Volume, and units; tapping **Custom drink** opens a blank `/drinks/new`; in both cases, canceling or navigating back from `/drinks/new` returns directly to `/`.
- [ ] Deleting a favorite removes it immediately, persists, and offers an **Undo** snackbar that restores it; **Clear saved drinks** asks for confirmation before clearing and persisting.
- [ ] Importing from the official web feed, a custom URL, or a local `.json` file validates entries, shows the review dialog with new/updated counts (or `"No updates found"` when up to date), remembers `importNew`, `importUpdated`, and `customDrinkUrl`, caps saved drinks at 1,000 by evicting oldest `lastTime` first, and **never overwrites an existing favorite's `vol`, `units`, `count`, or `lastTime`**.
- [ ] Missing `units` in imported v1.0 feeds default cleanly to `'oz'` so all persisted favorites remain schema-valid across reloads.
- [ ] **Export drinks** downloads a valid `better-bac-drinks.json` file (including `units` and properly escaped JSON) that can be re-imported cleanly via **Import from file**.
- [ ] The first-time import prompt appears once on a fresh profile (`Yes!` triggers official import and shows the one-time reminder; `Not now` shows the update tip and does not prompt again).
- [ ] The view is responsive on mobile and desktop viewports without the bottom navigation obscuring list items, and passes unit tests, type-check, lint, format check, and build.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/Android viewport):
  - Fresh profile: tap **Add** on `/`, confirm first-time import prompt appears once; test **Not now** in one session and **Yes!** (live official S3 import) in a fresh storage session, verifying the one-time reminder and all 578 drinks loading cleanly.
  - Search drinks, clear search, trigger no-match state, tap a favorite to confirm `/drinks/new` pre-fills with Volume focused and Cancel/Back returns directly to `/`, and tap **Custom drink** to confirm a blank form whose Cancel/Back also returns directly to `/`.
  - Delete a favorite, test **Undo**, delete again, and reload to confirm persistence.
  - Export `better-bac-drinks.json`, modify an ABV and add a drink in the downloaded file, re-import via **Import from file**, and verify: new drink added, existing drink's ABV updated, and existing drink's custom `vol`/`units` preserved.
  - Test **Import from custom URL** with an invalid URL, a 404 URL, and a valid JSON URL; verify `customDrinkUrl`, `importNew`, and `importUpdated` persist across reloads.
  - Test **Clear saved drinks** (cancel and confirm) and verify empty state and disabled Export/Clear menu items.
  - Verify smooth scrolling with 578+ imported drinks and confirm the bottom navigation does not overlap the last row.
