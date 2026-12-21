# Mojo-inspired light and dark themes

## Intent

Make the PWA feel spiritually similar to legacy Better BAC through color while keeping Vuetify's standard component structure and behavior. The default light theme should evoke the Mojo-era palette; the dark theme should be a deliberate, accessible riff on it. Do not recreate Mojo widget chrome or add a separate novelty theme.

## Context

- The legacy app's look comes almost entirely from the Mojo framework, not `mojo/src/stylesheets/betterbac.css`. Its buttons, headers, lists, dividers, and pickers use framework sprites and `-webkit-border-image`; reproducing that chrome in Vuetify would require custom widgets and image assets.
- Screenshots in `mojo/screencaptures/` provide the reference palette: warm gray background, near-white grouped rows, blue accents, and yellow highlights.
- `app/src/plugins/vuetify.ts` currently uses Vuetify's default theme after removal of the MD3 blueprint. `system`/`light`/`dark` switching and runtime `theme-color` synchronization already work.
- `decisions.md` UXP calls for Vuetify components and theming rather than a parallel design system. This task applies that decision to the app's palette only.

## Scope

### In scope

- Configure `light` and `dark` theme colors in `app/src/plugins/vuetify.ts`.
- Map the Mojo-inspired palette to Vuetify color roles, overriding generated `on-*` colors only where contrast requires it.
- Keep semantic colors (`error`, `warning`, `success`, `info`) accessible in both themes.
- Align the PWA manifest and static `theme-color` with the new light theme.
- Update theme-color tests and user-facing/planning documentation.

### Out of scope

- A named `mojo` theme, easter egg, or any theme beyond `system`/`light`/`dark`.
- Custom component CSS, scoped theme overrides, image assets, or Mojo/Enyo widget replication.
- Changes to domain logic, persistence, or theme-switching behavior.
- PWA icon changes.

## Implementation plan

- [ ] Add the light theme colors in `app/src/plugins/vuetify.ts`, starting from background `#E4E4E2`, surface `#F5F5F4`, primary `#1F75BF`, secondary `#6385B0`, and accent `#EDC240`. Keep Vuetify defaults for unspecified roles.
- [ ] Add the dark theme colors as a matching riff, starting from background `#121212`, surface `#1E1E1E`, primary `#7AA7D9`, secondary `#6385B0`, and accent `#EDC240`. Adjust only as needed for accessible contrast.
- [ ] Keep `defaultTheme: 'system'` and verify generated `on-*` colors meet WCAG AA for text and interactive elements.
- [ ] Update `app/index.html` static `theme-color` and `app/vite.config.ts` manifest `theme_color`/`background_color` to the new light primary/background (`#1F75BF` / `#E4E4E2`).
- [ ] Update `app/src/App.test.ts` and `app/src/views/PrefsView.test.ts` theme-color expectations to the new light/dark primaries (`#1F75BF` / `#7AA7D9`).
- [ ] Update `app/README.md` so it describes Mojo-inspired light/dark themes rather than Vuetify's default theme.
- [ ] Run the verification commands and manually check light, dark, and system modes.

## Acceptance criteria

- [ ] The light theme uses the Mojo-inspired palette and the dark theme is a coherent, accessible riff; `system` remains the default and existing theme switching still works.
- [ ] Vuetify's standard component structure and defaults remain in place, with no Mojo-specific CSS, assets, or registered `mojo` theme.
- [ ] The PWA manifest and static `theme-color` match the light theme, and the runtime meta color follows the active theme's `primary`.
- [ ] Text and interactive color combinations meet WCAG AA contrast in both themes.
- [ ] Unit tests, type checking, linting, formatting, and the production build all pass.

## Verification

From `app/`:

```sh
npm run test:unit
npm run type-check
npm run lint
npm run format:check
npm run build
```

Manual checks:

- Toggle Light, Dark, and System in Preferences; confirm the palette and browser `theme-color` update correctly.
- Inspect the built `dist/manifest.webmanifest` for `theme_color: "#1F75BF"` and `background_color: "#E4E4E2"`.
- Check contrast for primary buttons, body text, secondary text, error/warning states, and the BAC chart in both themes.