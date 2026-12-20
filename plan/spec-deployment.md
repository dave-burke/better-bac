# Deployment

## Intent

Finalize production hosting on GitHub Pages at `https://dave-burke.github.io/better-bac/`, establish an automatic deploy workflow and versioning/release process (`2.0.0`) for the PWA, and update repository documentation and links so the live PWA is presented alongside the continuing webOS Mojo app (`mojo/`).

## Context

- Existing GitHub Actions workflows:
  - `.github/workflows/ci.yml`: runs `npm ci`, `lint`, `format:check`, `type-check`, `test:unit`, and `build` in `app/` on every `push` and `pull_request`.
  - `.github/workflows/deploy-pages.yml`: currently triggers **only on `workflow_dispatch`** (intentionally kept manual during skeleton setup), installs dependencies, runs `npm run build` in `app/`, and deploys `app/dist` via `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, and `actions/deploy-pages@v4`.
- Current production build and routing config:
  - `app/vite.config.ts` sets `base = mode === 'production' ? '/better-bac/' : '/'` and injects `__APP_VERSION__` from `app/package.json`.
  - `app/package.json` currently has `"version": "0.0.0"`, which surfaces directly in `app/src/views/AboutView.vue` (`Version {{ appVersion }} by David Burke`).
  - `app/src/router/index.ts` uses `createWebHashHistory(import.meta.env.BASE_URL)`, so hash routes and page reloads work on GitHub Pages without server-side SPA rewrites.
- Current docs and repository links:
  - Root `README.md` still describes the repository as "in transition" and states that the PWA "is not yet usable".
  - `app/README.md` has a stale Node version note (`package.json` actually specifies `"engines": { "node": ">=26.0.0" }`, whereas `app/README.md` mentions `^22.18.0 || >=24.12.0`).
  - `app/src/views/AboutView.vue` links to `https://github.com/dave-burke/better-bac`, and `app/src/manual/SourceCodeTopic.vue` links to `https://github.com/dave-burke/better-bac` and `https://github.com/dave-burke/better-bac/blob/master/app/src/domain/bac.ts`.
  - Root `AGENTS.md` still frames the repo as an in-progress rewrite of `mojo/`.
  - `mojo/` contains the legacy webOS 2.x app (`mojo/src/`, prebuilt `mojo/bin/*.ipk`, `mojo/screencaptures/`, `mojo/README.md`, `mojo/AGENTS.md`).

## Scope

### In scope

- **GitHub Pages hosting and deploy workflow:**
  - Deploy to the default GitHub Pages project URL (`https://dave-burke.github.io/better-bac/`), keeping `app/vite.config.ts` `base: '/better-bac/'`, manifest `start_url`/`scope`/`id`, and `app/public/sw-notifications.js` scope aligned to it.
  - Update `.github/workflows/deploy-pages.yml` to trigger automatically on pushes to `master` filtered to `app/**` and `.github/workflows/deploy-pages.yml`, while keeping `workflow_dispatch` for manual redeploys.
  - Run full verification (`lint`, `format:check`, `type-check`, `test:unit`, `build`) in the deploy workflow before uploading `app/dist` so a broken build cannot be published to GitHub Pages.
  - Verify live GitHub Pages deployment end-to-end: HTTPS, assets, hash routes, hard reloads, manifest, service worker, offline reload, notification click navigation, and official S3 drink-feed fetch (CORS/HTTPS).
- **Versioning and release process:**
  - Bump `app/package.json` (and `app/package-lock.json`) from `0.0.0` to `2.0.0` so `AboutView.vue` displays `Version 2.0.0 by David Burke`.
  - Document a concise, repeatable release process in `app/README.md` (version bumps, automatic deploy on `master`, manual `workflow_dispatch`, and post-deploy smoke checks).
  - Fix the stale Node engine note in `app/README.md` (`>=26.0.0`).
- **Links and repository documentation:**
  - Update root `README.md` to present the live PWA (`https://dave-burke.github.io/better-bac/`) as the primary modern version (removing "in transition" / "not yet usable") while accurately describing `mojo/` as continuing to exist for Lunacy, LuneOS, Luna DE, and webOS users.
  - Update root `AGENTS.md` to reflect the completed PWA and continuing `mojo/` app accurately.
  - Verify all internal repository and live-app links in `README.md`, `app/README.md`, `AboutView.vue`, and `SourceCodeTopic.vue` resolve cleanly.

### Out of scope

- Deleting, archive-tagging, or deprecating `mojo/` (the Mojo app continues to exist in this repository for Lunacy and webOS users; leave `mojo/` and `mojo/README.md` untouched).
- Custom domain setup or `CNAME` configuration.
- Auditing and fixing third-party external URLs across the user manual (`plan/overview.md` tracks *"Find and fix dead URLs"* separately under Future enhancements).
- Updating the official S3 drink feed (`better-bac-drinks.json` metric-units fix is tracked separately under Future enhancements).
- Adding analytics, error-reporting backends, or custom server infrastructure (`plan/decisions.md`: static client-only app, no backend).
- Rebuilding or publishing new webOS `.ipk` packages in `mojo/bin/`.

## Dependencies

- `plan/spec-legacy-parity-and-fixture-removal.md`, `plan/spec-pwa-polish.md`, and `plan/spec-accessibility-responsive-ui.md` complete before shipping `2.0.0`.
- GitHub repository settings configured with GitHub Pages source set to **GitHub Actions**.

## Implementation plan

- [ ] Update `.github/workflows/deploy-pages.yml`:
  - Trigger on `push` to `master` with `paths: ['app/**', '.github/workflows/deploy-pages.yml']`, while retaining `workflow_dispatch`.
  - Run `npm run lint`, `npm run format:check`, `npm run type-check`, `npm run test:unit`, and `npm run build` in `app/` before uploading `app/dist`.
- [ ] Bump `version` in `app/package.json` (and `app/package-lock.json`) from `0.0.0` to `2.0.0`, and verify `AboutView.vue` renders `Version 2.0.0 by David Burke`.
- [ ] Update `app/README.md` to fix the Node engine description (`>=26.0.0`), link the live production URL (`https://dave-burke.github.io/better-bac/`), and add a short Release & Deployment section.
- [ ] Update root `README.md` to present the live PWA (`https://dave-burke.github.io/better-bac/`) with install/usage notes alongside the existing `mojo/` webOS app (leaving `mojo/` and `mojo/README.md` intact).
- [ ] Update root `AGENTS.md` to reflect the completed PWA alongside `mojo/`, and verify all repository/source links in `README.md`, `app/README.md`, `AboutView.vue`, and `SourceCodeTopic.vue`.
- [ ] Run local verification (`npm run lint`, `npm run format:check`, `npm run type-check`, `npm run test:unit`, `npm run build`) and, after merging/deploying, verify the live GitHub Pages site and update the GitHub repository's About/website URL.

## Acceptance criteria

- [ ] `.github/workflows/deploy-pages.yml` verifies (`lint`, `format:check`, `type-check`, `test:unit`, `build`) and deploys `app/dist` to GitHub Pages automatically on `master` pushes touching `app/**` or the workflow file, and via `workflow_dispatch`.
- [ ] `https://dave-burke.github.io/better-bac/` serves Better BAC over HTTPS with working assets, hash navigation, hard reloads, manifest, icons, service worker, offline mode, notifications, and official S3 drink-feed import.
- [ ] `app/package.json` is at version `2.0.0`, which is displayed on the `/about` screen.
- [ ] Root `README.md`, `app/README.md`, and root `AGENTS.md` accurately describe the live PWA, its deployment/release process, and the continuing `mojo/` webOS app, with no broken repo/app links; `mojo/` remains intact.
- [ ] All CI checks pass on the PR and on `master`.

## Verification

- Run in `app/`:
  - `npm run lint`
  - `npm run format:check`
  - `npm run type-check`
  - `npm run test:unit`
  - `npm run build`
- Post-deploy live checks on the published GitHub Pages URL (Firefox desktop and Firefox Android):
  - Fresh visit: confirm welcome disclaimer → preferences setup → main view, and verify `/about` displays the release version and valid GitHub links.
  - Reload directly on a deep hash route (e.g., `#/graph`, `#/help/calculations`) and confirm zero 404s or broken asset paths.
  - Fetch the official drink list from `/favorites` over HTTPS to verify S3 CORS and feed import work from the live origin.
  - Install as a PWA, toggle offline, reload, log a drink, view the graph, and confirm full offline functionality.
  - Trigger a notification (with Alarms enabled) and tap it to confirm `sw-notifications.js` focuses/opens the live Pages URL.
