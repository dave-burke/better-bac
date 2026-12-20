# Convert about scene

## Intent

Provide the About screen accessible from the shared app bar overflow menu, presenting Better BAC's safety disclaimer, icon attribution, GPLv3 open-source license, and free-software ethos.

## Context

- Legacy implementation: `mojo/src/app/assistants/about-assistant.js` and `mojo/src/app/views/about/about-scene.html`.
- Existing app code in `app/src/`:
  - `App.vue` renders a shared `v-app-bar` with an overflow menu that already contains a disabled placeholder `<v-list-item role="menuitem" title="About" disabled aria-disabled="true" />`.
  - `router/index.ts` defines the app routes using hash history (`createWebHashHistory`).
  - `views/GraphView.vue` and `views/PrefsView.vue` establish the standard pattern for secondary views: `<v-container max-width="720">`, `<v-card>` with `<v-card-title tag="h2">`, and a view-owned `<v-bottom-navigation>` with a **Back** button returning to the previous route or `/`.
  - `app/LICENSE` contains the GNU General Public License v3.0.
- `plan/decisions.md` constraints:
  - Use Vuetify 4 (Material Design 3) with a mobile-first responsive layout.
  - Omit the legacy "Review this app" app-catalog menu item.
  - Keep results clearly framed as estimates, never proof of ability to drive safely.
- Per `app/AGENTS.md`, keep legacy references out of `app/` source, comments, tests, and docs.

## Scope

### In scope

- Route `/about` (`name: 'about'`) rendering `AboutView.vue`.
- Enable the **About** menu item in `App.vue`'s overflow menu on all routes, disabled only when already on `/about` (matching `Preferences`).
- **About Better BAC** card content:
  - Heading (`h2`): **About Better BAC** (with optional app icon).
  - Safety disclaimer paragraph: estimating blood alcohol level, never proof of ability to safely operate a motor vehicle, when in doubt use a designated driver.
  - Icon credit paragraph: thanking Chelsea Riedy for the app icon, licensed under [Creative Commons Attribution-Noncommercial-Share Alike 3.0 United States License](https://creativecommons.org/licenses/by-nc-sa/3.0/us/).
  - License & open-source paragraphs: licensed under [GPL version 3](https://www.gnu.org/licenses/gpl-3.0.html) (with link to the repository if desired), inviting others to read, learn from, and adapt the source code.
  - Free-of-charge paragraph: always free, made for fun not profit, tip your cab driver or designated driver.
  - All external links use HTTPS and `target="_blank" rel="noopener noreferrer"`.
- View-owned `v-bottom-navigation` with a **Back** button returning to the previous history entry (e.g., `/`, `/prefs`, `/welcome`) or `/` when opened directly.
- Component tests (`AboutView.test.ts` and updated `App.test.ts`) verifying overflow-menu navigation, disabled state when already on `/about`, rendered content and external link attributes, and **Back** navigation.

### Out of scope

- Any "Review this app" or app-store link (out of scope per `plan/decisions.md`).
- User manual content (handled in `plan/spec-user-manual.md`).
- Final PWA app icon artwork (tracked under PWA polish in `plan/overview.md`).

## Dependencies

- Shared navigation shell in `app/src/App.vue` and router in `app/src/router/index.ts`.

## Implementation plan

- [ ] Build `app/src/views/AboutView.vue`:
  - Render `<v-container class="py-4 pb-8" max-width="720">` containing a `<v-card>` titled **About Better BAC** (`h2`).
  - Include all disclaimer, icon-attribution, GPLv3, and free-of-charge paragraphs with HTTPS links opening in a new tab (`target="_blank" rel="noopener noreferrer"`).
  - Add a view-owned `<v-bottom-navigation>` with a **Back** button using the same safe fallback-to-`/` navigation pattern as `GraphView.vue`.
- [ ] Register `/about` (`name: 'about'`) in `app/src/router/index.ts`.
- [ ] Update `app/src/App.vue` to wire the **About** overflow menu item to `router.push({ name: 'about' })`, disabled when `route.name === 'about'`.
- [ ] Update `app/src/App.test.ts` (which currently asserts **About** is disabled) and add `app/src/views/AboutView.test.ts` covering:
  - Opening `/about` from the app menu on `/` and returning via **Back**.
  - **About** menu item showing disabled (`aria-disabled="true"`) while already on `/about`.
  - Direct navigation to `/about` (empty history) returning to `/` via **Back**.
  - Presence of safety disclaimer, icon credit, GPLv3 link, and safe external link attributes (`https://`, `rel="noopener noreferrer"`).

## Acceptance criteria

- [ ] Selecting **About** from the shared app bar overflow menu navigates to `/about`, and the **About** menu item is disabled while already on `/about`.
- [ ] `/about` displays the **About Better BAC** heading, safety disclaimer, Chelsea Riedy icon attribution (with HTTPS CC license link), GPLv3 license notice (with HTTPS GPL link), and free-of-charge message.
- [ ] Tapping **Back** in the bottom navigation returns to the previous screen (or `/` if `/about` was opened directly).
- [ ] The screen is responsive on mobile and desktop viewports in `light` and `dark` themes without bottom navigation obscuring content, and passes unit tests, type-check, lint, format check, and build.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/responsive viewport):
  - Open **About** from the app bar menu on `/` and `/prefs`; confirm readable typography in light and dark themes, verify external links open safely in a new tab, and confirm **Back** returns to the originating route.
  - Reload directly on `#/about` and confirm **Back** returns to `/`.

## Open questions

- **Icon attribution:** Does the PWA plan to reuse Chelsea Riedy's original icon (during the later PWA polish pass) so the CC-BY-NC-SA 3.0 attribution should stay as-is, or will the PWA use a different icon?
- **Version & repository link:** Since the Help menu item now opens the User Manual directly (with no separate Help hub), should About also display the app version/author (`<version> by David Burke`) and/or a link to `https://github.com/dave-burke/better-bac`?
