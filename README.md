# Better BAC

Better BAC is a blood alcohol concentration (BAC) calculator. The modern Progressive Web App is available at **[dave-burke.github.io/better-bac](https://dave-burke.github.io/better-bac/)**.

## Versions

### Progressive Web App (`app/`)

The current Better BAC for modern browsers and installable devices, built with Vue 3, TypeScript, Vite, and Vuetify. It works offline after the first load and stores drinks and preferences on the device. Open the [live app](https://dave-burke.github.io/better-bac/) in a supported browser, or use the browser's install action to add it to a desktop, phone, or tablet. Source and development instructions are in [`app/`](app/) and the [PWA README](app/README.md).

### webOS app (`mojo/`)

The original Better BAC application for Palm/HP webOS 2.x, written with the Mojo framework. It remains available for Lunacy, LuneOS, Luna DE, and webOS users. Its source, prebuilt packages, and build/installation instructions are in [`mojo/`](mojo/), with details in the [Mojo README](mojo/README.md).

## Planning

Cross-version plans and implementation decisions live in [`plan/`](plan/). The webOS app remains in maintenance/reference status alongside the PWA; no data migration from the webOS app is planned.

## License

The project's source code is licensed under the [GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.html):

- webOS app: [`mojo/src/COPYING`](mojo/src/COPYING)
- Progressive Web App: [`app/LICENSE`](app/LICENSE)

The app icon/logo by Chelsea Riedy is not covered by the GPL. It remains licensed under the [Creative Commons Attribution-NonCommercial-ShareAlike 3.0 United States License](https://creativecommons.org/licenses/by-nc-sa/3.0/us/).