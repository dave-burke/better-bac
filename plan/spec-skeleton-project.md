# Skeleton project

## Intent

Create a deployable empty PWA in `app/` with the agreed tooling, routing, UI baseline, PWA plumbing, tests, and CI. Feature specs should be able to add domain logic and pages without revisiting build, deploy, or test infrastructure.

## Context

- `decisions.md` fixes the stack: Vue 3, TypeScript, Vite, npm, Vue Router, Pinia, Vuetify 4, `vite-plugin-pwa`, Vitest/Vue Testing Library/jsdom, ESLint/Prettier, and GitHub Actions deploying to GitHub Pages.
- The app is deployed on GitHub Pages under the `/better-bac/` base path, so production assets, routes, and PWA scope must work there.
- `app/` does not exist yet. The legacy app in `mojo/` has no build step and is not a source of tooling conventions.
- Only latest stable browsers are targeted. Temporal is Baseline 2026 and is used directly; do not add a Temporal polyfill or legacy-browser transpilation.
- PWA polish (final icons, update flow, installability, and offline behavior beyond the app shell) is a separate release-readiness task. The hidden `mojo` theme is also later work and must not drive the skeleton.

## Scope

### In scope

- `app/` scaffolded with Vue 3, TypeScript, Vue Router, Pinia, Vitest, ESLint, and Prettier.
- Vuetify 4 with its Material Design 3 baseline, mobile-first layout, and `system`/`light`/`dark` themes defaulting to `system`.
- A minimal app shell with a placeholder route and a not-found route.
- `vite-plugin-pwa` manifest and service worker that precache the built app shell.
- A source layout that keeps plain TypeScript domain code separate from Vue/Vuetify code.
- Unit-test setup with jsdom and user-centric smoke tests, plus CI for lint, format check, type-check, tests, and build.
- A GitHub Actions workflow that can publish `app/dist` to GitHub Pages.
- A GPLv3 `app/LICENSE`.
- A project-specific `app/README.md`, based on or replacing the default `create-vue` README, with local development/build/test documentation.

### Out of scope

- BAC/domain logic, persistence, store hydration, and real page conversions.
- Final PWA icons, update prompts/flow, runtime caching strategies, and installability work.
- The hidden `mojo` theme and any pixel-level legacy styling.
- An end-to-end test runner; add one only when a spec needs it.
- The final release process, legacy-app links, and retirement plan.

## Dependencies

- Tech stack and UXP decisions in `decisions.md`.
- GitHub Pages enabled for the repository with GitHub Actions as the publishing source.
- The production base path `/better-bac/` (change if a custom domain or different repository name is used).

## Implementation plan

- [ ] Scaffold `app/` with `create-vue`, selecting TypeScript, Router, Pinia, Vitest, ESLint, and Prettier; do not add an E2E runner.
- [ ] Target native Temporal and latest-stable browsers; do not add a Temporal polyfill or legacy-browser build plugin.
- [ ] Set the Vite production base to `/better-bac/` and make npm scripts for `dev`, `build`, `preview`, `test:unit`, `lint`, `format`, `format:check`, and `type-check`. CI lint/format commands must check rather than rewrite files.
- [ ] Add Vuetify 4 with the MD3 baseline and `system`/`light`/`dark` themes. Build a minimal `v-app`/`v-main`/`router-view` shell and a placeholder home view; do not add a theme switcher or `mojo` theme.
- [ ] Configure Vue Router with hash history so GitHub Pages never needs SPA fallback rewrites. Add a placeholder `/` route and a catch-all not-found route; leave scene routes to their page specs.
- [ ] Establish `src/domain/`, `src/stores/`, `src/views/`, `src/router/`, and `src/plugins/`. `src/domain/` starts empty and must remain free of Vue, Vuetify, Pinia, and browser-storage imports.
- [ ] Add `vite-plugin-pwa` with a manifest (`name`, `short_name`, `description`, theme/background colors, `display: standalone`, and base-aware `start_url`/`scope`) and a generated service worker that precaches the built shell. Use simple placeholder icons and automatic update registration; defer update UX and final assets.
- [ ] Configure Vitest with jsdom and Vue Testing Library. Add smoke tests that render the app shell and exercise the placeholder/not-found routes through user-facing queries (roles and text), not component internals.
- [ ] Add a CI workflow on pushes and pull requests: `npm ci`, lint, format check, type-check, unit tests, and production build from `app/`.
- [ ] Add a Pages deploy workflow that builds `app/` and publishes `app/dist` with the GitHub Pages actions. Support manual dispatch so the skeleton can be verified before merge; the final automatic release trigger belongs to the deployment spec.
- [ ] Add the full GPLv3 license text as `app/LICENSE` and update the root README's license section to link to it.
- [ ] Replace or customize the default `create-vue` `app/README.md` for Better BAC, documenting local setup and commands, the current Node LTS, and the production base path.

## Acceptance criteria

- [ ] From a clean checkout, `npm ci` in `app/` followed by `dev`, `build`, `preview`, `test:unit`, `lint`, `format:check`, and `type-check` all succeed.
- [ ] The shell renders a Vuetify placeholder page and a not-found page without console errors, and Vuetify follows the OS light/dark preference by default.
- [ ] The production build uses the `/better-bac/` base, and assets and hash routes work when loaded from the GitHub Pages project URL, including on reload.
- [ ] The build emits a web manifest and service worker; after one successful load, the empty shell loads offline. No update prompt or installability work is required.
- [ ] CI runs the checks above on pull requests, and the deploy workflow has successfully published the shell to GitHub Pages at least once.
- [ ] `app/LICENSE` contains the full GPLv3 text, and `app/README.md` contains project-specific documentation rather than unmodified `create-vue` boilerplate.
- [ ] `src/domain/` exists and contains no UI or storage dependencies; no domain, persistence, or page behavior is implemented.

## Verification

- From `app/`: `npm ci`, `npm run dev`, `npm run build`, `npm run preview`, `npm run test:unit`, `npm run lint`, `npm run format:check`, `npm run type-check`.
- In the browser: load the dev server, verify the placeholder and an unknown route, and emulate light/dark `prefers-color-scheme` to confirm the Vuetify baseline follows it.
- In the built preview: inspect DevTools Application for the manifest and active service worker, then reload offline and confirm the shell still loads.
- In GitHub Actions: confirm CI passes on a pull request, run the deploy workflow, and load the published Pages URL with a hard reload on a hash route.
- Inspect `app/LICENSE` and `app/README.md` to confirm the GPLv3 text and project-specific documentation are present.