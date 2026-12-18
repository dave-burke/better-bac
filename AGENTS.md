# AGENTS.md

## Repo reality
- Legacy Palm/HP **webOS 2.x Mojo** app (Palm Pre era). `src/` is the app root, `bin/` holds prebuilt `.ipk` packages, `screencaptures/` holds screenshots. `README.md` documents building and installing on Lunacy, LuneOS, Luna DE, and webOS devices.
- No `package.json`, npm-style build, test suite, linter, or CI; don't invent npm commands. Build with webOS SDK Redux's `palm-package`. SDK Redux tools are available in this environment (`palm-package`, `palm-install`, `palm-launch`, `palm-log`, `novacom`, and `novacomd`).
- `src/.project` is an Eclipse/Palm PDT project.

## Build and install
- From the repo root: `palm-package -o bin src`. With the current `src/appinfo.json`, the output is `bin/net.snew.betterbac_1.0.1_all.ipk`.
- `novacomd` must be running before `novacom -l` or `palm-install`; on systemd, `sudo systemctl start novacomd`. For Lunacy, adb must list the Android device and Lunacy must be running. `novacom -l` should show `adb lunacy`, then use `palm-install -d lunacy <ipk>`.
- Lunacy's `--es install` intent is debug-build-only. Release installs use SDK Redux's `palm-install` through Lunacy's package-installer service.
- For Android wireless debugging, the pairing port and the later `adb connect` port are different; the latter is on the main Wireless debugging screen and can change.
- SDK Redux is not in Arch's official repos or the AUR. The AUR's old `palm-novacom-git` lacks `palm-install`/`palm-package` and Lunacy adb support. SDK Redux needs Java 8+, the libusb 0.1 compatibility API (`libusb-compat` on Arch), and adb for Android devices.

## Loading and structure
- `src/sources.json` is the runtime script manifest: every app JS file that should load must be listed there, and `scenes` entries associate an assistant with a scene. Register new assistants/utilities there or Mojo will not load them. Note the final entry duplicates the `first-time` assistant.
- Launch flow: `app/assistants/app-assistant.js` handles launches and alarm actions, then `stage-assistant.js` loads Depot state/prefs and pushes `main` (plus `prefs` when defaults were used, and `first-time` once via a Cookie). Scene assistants live in `src/app/assistants/`, their HTML in `src/app/views/<scene>/`, shared code in `src/javascript/`.
- `src/javascript/flot/` is vendored third-party jQuery/Flot; avoid editing it. jQuery and Flot are loaded from `src/index.html`, **not** `sources.json`, with `jQuery.noConflict()` between them. This preserves Prototype's global `$`, which Lunacy's Mojo 506 runtime needs. Loading Flot from `sources.json` previously let jQuery replace `window.$` and caused `Mojo.addElementToHead()` to fail with `root.querySelectorAll is not a function`. Graph code must use the `jQuery` global.

## Lunacy UI workarounds
- Age entry uses a `TextField` in `prefs-assistant.js`/`prefs-scene.html`, not Mojo's `IntegerPicker`: Lunacy's integer picker scrolls uncontrollably. The advanced history settings still use `IntegerPicker` and may have the same problem. Age is normalized to an integer in `validator.js`.
- Lunacy may map Android Back/edge gestures to Home rather than delivering webOS Back. Keep visible in-app navigation: the graph scene has a command-menu **Back** button, and the custom-drink scene has a **Cancel** button below **Add Drink**. Mojo's light gray `secondary` button style is for dismissal; red `negative` is for destructive actions.

## Data and BAC invariants
- `DbUtils` (`src/javascript/db-utils.js`) opens `Mojo.Depot` named `Mojo.appInfo.id + ".db"` with keys `state`, `prefs`, `favDrinks`; defaults are in `src/javascript/defaults.js`. Because the app ID is part of the DB name, changing `src/appinfo.json` `id` abandons existing user data. Git history shows `id`/`title`/`version` toggled between `net.snew.betterbac-beta` and `net.snew.betterbac` for releases; current is release `net.snew.betterbac` version `1.0.1`.
- `state.drinks` is kept newest-first. Each drink's `origBac`, `bac`, `bacWhenAdded`, and `time` are maintained together by `MainAssistant.recalculate()`/`soberUp()` in `main-assistant.js`; after mutating drinks, call `recalculate()` rather than patching BAC fields independently. BAC decay is fixed at 0.015/hour in `bac-utils.js`.
- Alarms use `palm://com.palm.power/timeout` with keys `<appid>.atLimit` / `<appid>.atZero` (`timeout-utils.js`). `{action: "atLimit"}` / `{action: "atZero"}` launch params are handled in `app-assistant.js`, which may open the separate `dashboard` stage.

## Conventions
- GPLv3 (`src/COPYING`); existing source files carry GPL headers—preserve that header on new files.
- Ignore committed editor backup files `src/app/views/**/.tmp_*.html~`; they are not source.
- Prebuilt IPKs in `bin/` are tracked. Rebuilding or changing `src/appinfo.json` can modify them; don't include binary package changes unless they are intended.
