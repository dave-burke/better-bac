# AGENTS.md

## Repo reality
- Legacy Palm/HP **webOS 2.x Mojo** app (Palm Pre era); the README declares it defunct. `src/` is the app root, `bin/` holds prebuilt `.ipk` packages, `screencaptures/` holds screenshots.
- No `package.json`, build script, test suite, linter, or CI. The Palm webOS SDK/emulator is not installed here, so the app cannot be built, run, or tested in this environment; don't invent npm-style commands. `src/.project` is an Eclipse/Palm PDT project.

## Loading and structure
- `src/sources.json` is the runtime script manifest: every app JS file that should load must be listed there, and `scenes` entries associate an assistant with a scene. Register new assistants/utilities there or Mojo will not load them. Note the final entry duplicates the `first-time` assistant.
- Launch flow: `app/assistants/app-assistant.js` handles launches and alarm actions, then `stage-assistant.js` loads Depot state/prefs and pushes `main` (plus `prefs` when defaults were used, and `first-time` once via a Cookie). Scene assistants live in `src/app/assistants/`, their HTML in `src/app/views/<scene>/`, shared code in `src/javascript/`.
- `src/javascript/flot/` is vendored third-party jQuery/Flot. `sources.json` loads the non-minified `jquery.js` and `jquery.flot.js`; avoid editing vendored files.

## Data and BAC invariants
- `DbUtils` (`src/javascript/db-utils.js`) opens `Mojo.Depot` named `Mojo.appInfo.id + ".db"` with keys `state`, `prefs`, `favDrinks`; defaults are in `src/javascript/defaults.js`. Because the app ID is part of the DB name, changing `src/appinfo.json` `id` (e.g. beta vs App Catalog) abandons existing user data. Git history shows `id`/`title`/`version` toggled between `net.snew.betterbac-beta` and `net.snew.betterbac` for releases; current is beta `1.0.1`.
- `state.drinks` is kept newest-first. Each drink's `origBac`, `bac`, `bacWhenAdded`, and `time` are maintained together by `MainAssistant.recalculate()`/`soberUp()` in `main-assistant.js`; after mutating drinks, call `recalculate()` rather than patching BAC fields independently. BAC decay is fixed at 0.015/hour in `bac-utils.js`.
- Alarms use `palm://com.palm.power/timeout` with keys `<appid>.atLimit` / `<appid>.atZero` (`timeout-utils.js`). `{action: "atLimit"}` / `{action: "atZero"}` launch params are handled in `app-assistant.js`, which may open the separate `dashboard` stage.

## Conventions
- GPLv3 (`src/COPYING`); existing source files carry GPL headers—preserve that header on new files.
- Ignore committed editor backup files `src/app/views/**/.tmp_*.html~`; they are not source.