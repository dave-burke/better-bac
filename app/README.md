# Better BAC (PWA)

Modern Progressive Web App rewrite of Better BAC, built with Vue 3, TypeScript, Vite, Vue Router, Pinia, Vuetify 4 (Material Design 3), and `vite-plugin-pwa`.

## Prerequisites

- **Node.js:** Current Node LTS (**Node.js 26 LTS**; `package.json` supports `^22.18.0 || >=24.12.0`).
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
- `vite-plugin-pwa` emits the web manifest (`start_url` and `scope` aligned to `base`) and a Workbox service worker (`registerType: 'autoUpdate'`) that precaches the app shell.

## Source layout

- `src/domain/` — Plain TypeScript BAC/domain logic. Must remain free of Vue, Vuetify, Pinia, and browser-storage dependencies.
- `src/stores/` — Pinia stores.
- `src/views/` — Route-level views.
- `src/router/` — Vue Router configuration.
- `src/plugins/` — Framework plugins (Vuetify 4 with the MD3 blueprint and `system`/`light`/`dark` themes defaulting to `system`).
- `src/test/` — Vitest setup helpers. Unit and component tests are co-located alongside source files as `*.test.ts`.

## License

This application is licensed under the [GNU General Public License v3.0](LICENSE).
