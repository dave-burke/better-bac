# Better BAC

Better BAC is a blood alcohol concentration (BAC) calculator. This repository is in transition: it contains the original webOS application and the planning for its modern Progressive Web App replacement.

## Versions

### Legacy webOS app (`mojo/`)

The original Better BAC application for Palm/HP webOS 2.x, written with the Mojo framework. It remains the existing, working version and serves as the behavioral reference for the rewrite. Its source, prebuilt packages, and build/installation instructions are in [`mojo/`](mojo/), with details in the [Mojo README](mojo/README.md).

### Progressive Web App (`app/`)

The in-progress replacement for modern browsers and installable devices, using Vue 3, TypeScript, and Vite. The new version is not yet usable; development status and planned features are tracked in the [project overview](plan/overview.md). The application will live in [`app/`](app/) and will have its own README.

## Planning

Cross-version plans and implementation decisions live in [`plan/`](plan/). The legacy app remains in maintenance/reference status while the PWA is developed; no data migration from the webOS app is planned.

## License

The project's source code is licensed under the [GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.html):

- Legacy webOS app: [`mojo/src/COPYING`](mojo/src/COPYING)
- Progressive Web App: `app/LICENSE` (to be added with the application scaffold)

The app icon/logo by Chelsea Riedy is not covered by the GPL. It remains licensed under the [Creative Commons Attribution-NonCommercial-ShareAlike 3.0 United States License](https://creativecommons.org/licenses/by-nc-sa/3.0/us/).