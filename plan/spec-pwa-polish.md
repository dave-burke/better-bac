# PWA polish

## Intent

Upgrade Better BAC from the skeleton PWA setup to a production-ready Progressive Web App with final app icons, reliable offline behavior, a clean service worker update flow, and full installability across desktop and mobile browsers (with primary focus on Firefox desktop, Firefox Android, and Chromium-based Android/desktop install flows, plus best-effort iOS home-screen metadata).

## Context

- Current PWA configuration in `app/vite.config.ts`:
  - Uses `vite-plugin-pwa` with `registerType: 'autoUpdate'` and Workbox `generateSW`.
  - `includeAssets: ['favicon.ico', 'pwa-192x192.png', 'pwa-512x512.png']`.
  - `manifest` defines `name`, `short_name`, `description`, `theme_color: '#6750a4'`, `background_color: '#fffbfe'`, `display: 'standalone'`, `start_url: base`, `scope: base`, and two icons (`192x192`, `512x512` without a dedicated `maskable` icon or `id`).
  - `workbox` sets `globPatterns: ['**/*.{js,css,html,woff2}']` and `importScripts: ['sw-notifications.js']`.
- Current icon assets in `app/public/`:
  - Final production icons have been created from a vector recreation of Chelsea Riedy's original icon (`mojo/src/icon.png`, CC BY-NC-SA 3.0 US—attribution in `AboutView.vue` and `README.md` stays as-is):
    - `icon.svg` (scalable vector source / SVG favicon)
    - `favicon.ico` (multi-size ICO)
    - `apple-touch-icon.png` (180×180)
    - `pwa-192x192.png` (192×192 RGBA)
    - `pwa-512x512.png` (512×512 RGBA)
    - `pwa-maskable-512x512.png` (512×512 RGB maskable)
  - These files still need to be wired into `app/index.html` and `app/vite.config.ts` (`includeAssets` and `manifest.icons`).
- Current HTML metadata in `app/index.html`:
  - Links only `/favicon.ico` and sets a static `<meta name="theme-color" content="#6750a4" />`.
  - Missing `apple-touch-icon`, modern PNG/SVG icon links, and description metadata.
- Current update handling:
  - `app/src/` does not import `virtual:pwa-register`, so there is no in-app update prompt, no user feedback when a new version is ready, and no periodic update check for long-lived open sessions.
- Current offline behavior:
  - Core app state lives in `localStorage` (`app/src/persistence/`), and routing uses `createWebHashHistory`, so all screens are self-contained once precached.
  - `FavoritesView.vue` fetches external drink feeds (`OFFICIAL_DRINKS_URL` on S3 or user-provided URLs) and already handles offline/network errors directly (`plan/decisions.md`: no pre-fetch connectivity check).
  - `app/public/sw-notifications.js` handles `notificationclick` inside the Workbox service worker and must remain intact after any service worker updates.
- Browser targets (`plan/decisions.md`): latest stable modern browsers (native `Temporal`); primary testing on Firefox desktop and Firefox Android; iOS/Safari best-effort.

## Scope

### In scope

- **App icons and browser metadata:**
  - Wire the final icon assets already created in `app/public/` (`icon.svg`, `favicon.ico`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, and `pwa-maskable-512x512.png`) into `app/index.html` and `app/vite.config.ts`:
    - `pwa-192x192.png` and `pwa-512x512.png` with `purpose: 'any'`.
    - `pwa-maskable-512x512.png` with `purpose: 'maskable'` for Android adaptive icons.
    - `icon.svg`, `favicon.ico`, and `apple-touch-icon.png` (180×180) linked in `app/index.html`.
  - Update `app/index.html` with `<meta name="description">` and initial `theme-color` metadata aligned to Vuetify's palette.
  - Align `manifest.theme_color` and `manifest.background_color` in `app/vite.config.ts` with Vuetify's theme palette, and dynamically sync `<meta name="theme-color">` in `app/src/composables/useThemeSync.ts` whenever the effective light/dark theme changes (including OS `prefers-color-scheme` updates when `theme === 'system'`).
  - Include all icon assets (`favicon.ico`, `icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`) in `vite-plugin-pwa`'s `includeAssets` so they are precached cleanly under the `/better-bac/` production base path.
- **Web app manifest polish & installability:**
  - Complete the web manifest in `app/vite.config.ts`: `id` (aligned to `base`), `name`, `short_name`, `description`, `start_url`, `scope`, `display: 'standalone'`, `orientation` (leave unlocked/default so landscape works), `theme_color`, `background_color`, and properly declared `any` + `maskable` icon entries.
  - Verify installability in DevTools Application panel and Lighthouse PWA checks (no manifest errors or missing-icon warnings) under `npm run preview` (`/better-bac/`).
- **Offline behavior:**
  - Verify that the Workbox precache includes all runtime assets needed for a completely offline session (HTML, JS, CSS, `@mdi/font` `.woff2` icons, app icons, and `sw-notifications.js` via `importScripts`).
  - Confirm that every route (`#/`, `#/welcome`, `#/drinks/new`, `#/favorites`, `#/graph`, `#/prefs`, `#/help`, `#/help/:slug`, `#/about`) loads, renders icons/charts, and persists changes while completely offline.
  - Ensure external drink-feed imports (official S3 feed and custom URLs) fail cleanly with the existing user-facing error message when offline and are not accidentally served from an unintended cache.
  - Verify `cleanout` of obsolete precaches (`cleanupOutdatedCaches: true`) and confirm `sw-notifications.js` notification-click handling still works offline and across service worker updates.
- **Service worker update flow:**
  - Switch `vite-plugin-pwa` to `registerType: 'prompt'` and wire `virtual:pwa-register` into a small, testable composable/helper (e.g., `app/src/composables/usePwaUpdate.ts`) mounted in `App.vue` (guarded so unit tests without the Vite PWA virtual module stay clean and testable).
  - Surface a non-intrusive `"A new version of Better BAC is available"` `v-snackbar` in `App.vue` with **Reload** and **Dismiss** actions (avoiding collision with the alarm snackbar), plus trigger `registration.update()` on `visibilitychange` back to visible so installed PWAs left open over several hours pick up new releases promptly.
  - Add unit/component tests covering the update composable and in-app update snackbar (detection, reload, and dismissal).

### Out of scope

- Custom "Install app" marketing banners or intercepting `beforeinstallprompt` (rely on native browser install affordances).
- Background Sync or Periodic Background Sync for favorite-drink feeds.
- Server-side Web Push notifications (`plan/decisions.md`: no backend).
- Visual redesign of app views or WCAG accessibility audit (`plan/spec-accessibility-responsive-ui.md`).
- GitHub Pages deployment trigger changes (`plan/spec-deployment.md`).

## Dependencies

- `app/vite.config.ts`, `app/index.html`, `app/public/sw-notifications.js`, `app/src/composables/useThemeSync.ts`, and `app/src/App.vue`.

## Implementation plan

- [x] Generate final icon assets in `app/public/` (`icon.svg`, `favicon.ico`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`).
- [ ] Update `app/index.html` with `icon.svg`, `favicon.ico`, `apple-touch-icon.png`, `<meta name="description">`, and Vuetify-aligned `theme-color` metadata; dynamically sync `<meta name="theme-color">` in `app/src/composables/useThemeSync.ts` across `light`, `dark`, and `system` (including OS color-scheme changes).
- [ ] Update `VitePWA` options in `app/vite.config.ts`:
  - Switch `registerType` to `'prompt'`.
  - Complete manifest fields (`id`, `icons` with `pwa-192x192.png` + `pwa-512x512.png` as `any` and `pwa-maskable-512x512.png` as `maskable`, Vuetify-aligned `theme_color` / `background_color`, `start_url`/`scope` aligned to `base`).
  - Update `includeAssets` to list `favicon.ico`, `icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, and `pwa-maskable-512x512.png`, verify `workbox.globPatterns` covers all required shell assets and `@mdi/font` files, enable `cleanupOutdatedCaches: true`, and preserve `importScripts: ['sw-notifications.js']`.
- [ ] Add `app/src/composables/usePwaUpdate.ts` (and TypeScript declarations in `app/env.d.ts` for `vite-plugin-pwa/client` if needed) to register the service worker, check for updates on app resume (`visibilitychange`), and expose `needRefresh`, `applyUpdate()`, and `dismissUpdate()` to `App.vue`.
- [ ] Render a non-intrusive `"A new version of Better BAC is available"` `v-snackbar` in `App.vue` (coexisting cleanly with the alarm snackbar) with **Reload** and **Dismiss** buttons, and add unit/component tests for update detection, reload, dismissal, and dynamic `theme-color` syncing.
- [ ] Verify the production build (`npm run build` + `npm run preview`):
  - Inspect generated `dist/manifest.webmanifest` and `dist/sw.js`.
  - Test full offline operation across all routes, icons, charts, persistence, and offline drink-feed error handling.
  - Test service worker update lifecycle (simulate a rebuilt `dist/` version and verify the update snackbar appears, Reload activates the new version without losing `localStorage` data, and `sw-notifications.js` keeps working).

## Acceptance criteria

- [ ] Production icons (`icon.svg`, `favicon.ico`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, and `pwa-maskable-512x512.png`) are wired into `app/index.html`, `manifest.webmanifest`, and Workbox precaching, rendering cleanly on desktop tabs, Android home screens (including adaptive/maskable shapes), and standalone splash screens.
- [ ] Generated `manifest.webmanifest` uses Vuetify-aligned `theme_color`/`background_color`, passes DevTools Application and Lighthouse manifest/installability checks with zero errors under `/better-bac/`, and `<meta name="theme-color">` stays dynamically synced with the active light/dark theme.
- [ ] After a single online load, the entire app (all routes, Vuetify styles, MDI icons, chart rendering, BAC calculation, and `localStorage` persistence) works offline; attempting to fetch an online drink feed offline fails gracefully with a clear error message.
- [ ] Service worker updates are detected reliably (including when returning to a long-open tab/installed app) and surfaced via a prompt snackbar with **Reload** and **Dismiss** actions without disrupting active user input or losing user data.
- [ ] Existing notification-click handling in `sw-notifications.js` continues to focus/open Better BAC after service worker updates.
- [ ] `npm run test:unit`, `npm run type-check`, `npm run lint`, `npm run format:check`, and `npm run build` all pass cleanly in `app/`.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks using `npm run preview` (served at `/better-bac/`) and on Firefox desktop + Firefox Android (and Chromium DevTools for Lighthouse/installability):
  - DevTools Application → Manifest: confirm valid icons (including maskable preview), `start_url`, `scope`, `id`, and no warnings.
  - DevTools Application → Service Workers: confirm active SW, precached assets, and `sw-notifications.js` loaded; toggle **Offline**, hard-reload, and visit `/`, `/drinks/new`, `/favorites`, `/graph`, `/prefs`, `/help`, `/about`.
  - While offline, tap **Update list** on `/favorites` and verify the offline error dialog appears cleanly.
  - Rebuild with a small change, refresh/re-focus the preview tab, and verify the update flow activates the new version cleanly while keeping saved drinks/prefs intact.
  - Install as a PWA on Android (Firefox Android / Chrome) and verify standalone display, home-screen icon cropping, and relaunch offline.
