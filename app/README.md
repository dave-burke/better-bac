# Better BAC (PWA)

Modern Progressive Web App rewrite of Better BAC, built with Vue 3, TypeScript, Vite, Vue Router, Pinia, Vuetify 4 (Material Design 3), and `vite-plugin-pwa`.

**Production:** [dave-burke.github.io/better-bac](https://dave-burke.github.io/better-bac/)

## Prerequisites

- **Node.js:** Current Node LTS (**Node.js 26 LTS**; `package.json` requires `>=26.0.0`, and the repository `.nvmrc` selects Node 26).
- **Browser target:** Latest stable modern browsers with native [`Temporal`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal) support (Baseline 2026). No legacy-browser transpilation or Temporal polyfill is included.

## Setup

From `app/`:

```sh
npm ci
```

## Scripts

Run all commands from `app/`:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server at `/` |
| `npm run build` | Type-check and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally at `/better-bac/` |
| `npm run test:unit` | Run unit and component tests once with Vitest, jsdom, and Vue Testing Library |
| `npm run lint` | Run Oxlint and ESLint checks without modifying files |
| `npm run lint:fix` | Run Oxlint and ESLint with auto-fix |
| `npm run format` | Format files in `src/` with Prettier |
| `npm run format:check` | Check Prettier formatting in `src/` without modifying files |
| `npm run type-check` | Run `vue-tsc --build` type checking |

## Production base path and routing

- Production builds (`npm run build`) and local previews (`npm run preview`) use the `/better-bac/` base path (`vite.config.ts`) to match GitHub Pages project hosting. Update `base` in `vite.config.ts` if deploying to a custom domain or different repository path.
- Vue Router uses hash history (`createWebHashHistory`), so reloads and deep links work on GitHub Pages without server-side SPA rewrites.
- `vite-plugin-pwa` emits the web manifest (`id`, `start_url`, and `scope` aligned to `base`) and a Workbox service worker that precaches the app shell. The app registers the worker itself and uses a prompt-based update flow so a waiting version activates only after the user chooses **Reload**.

## Source layout

- `src/domain/` — Plain TypeScript BAC/domain logic. Must remain free of Vue, Vuetify, Pinia, and browser-storage dependencies.
- `src/stores/` — Pinia stores.
- `src/views/` — Route-level views.
- `src/router/` — Vue Router configuration.
- `src/plugins/` — Framework plugins (Vuetify 4 with the MD3 blueprint and `system`/`light`/`dark` themes defaulting to `system`).
- `src/test/` — Vitest setup helpers. Unit and component tests are co-located alongside source files as `*.test.ts`.

## Release and deployment

1. Update `version` in `package.json` and `package-lock.json` (for example, `npm version 2.1.0 --no-git-tag-version`). The version appears on the app's About screen.
2. From `app/`, run `npm run lint`, `npm run format:check`, `npm run type-check`, `npm run test:unit`, and `npm run build`.
3. Merge to `master`. Pushes touching `app/**` or `.github/workflows/deploy-pages.yml` run the same checks and deploy `app/dist` to GitHub Pages automatically. Use the workflow's **Run workflow** action (`workflow_dispatch`) for a manual redeploy.
4. After deployment, smoke-check [the live app](https://dave-burke.github.io/better-bac/): load a deep hash route, confirm the About version, install or reload the service worker, toggle offline mode, log a drink, and verify an official drink-list update still succeeds when online.

GitHub Pages must use **GitHub Actions** as its publishing source. The site is a static client-only app; there is no backend to deploy.

## License

This application is licensed under the [GNU General Public License v3.0](LICENSE).
