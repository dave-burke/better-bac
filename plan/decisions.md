# Decisions

## Legacy data migration is out of scope

The PWA will not import data from the legacy Mojo app. Users start fresh; there is no migration path for existing `state`, `prefs`, or `favDrinks` stored in `Mojo.Depot`.

## webOS integration mapping

- **Alarms/notifications:** In scope, best-effort via web notification APIs. Notification taps open the main scene; there is no separate dashboard page.
- **Email export:** Out of scope.
- **Support email:** Out of scope; omit "Get help via email". This is a private app with no user support.
- **File import/export:** Use browser file inputs for import and save/download dialogs for export, replacing the webOS USB-file flow.
- **Drink list web import:** Keep the official feed and custom-URL import. The official feed is owner-controlled.
- **Connectivity checks:** The legacy app pre-checks internet connectivity via `palm://com.palm.connectionmanager` before downloading the drink list (`MojoUtils.checkConnectivity`). No separate check in the PWA; attempt the `fetch` and handle offline/failure directly.
- **App-catalog links:** Out of scope; omit "Review this app" links.
- **First-launch flags:** Use a `localStorage` flag.

## Platform and data

- **Stack:** Vue, npm, and GitHub Pages. Detailed choices belong to the tech-stack task.
- **Browser targets:** Aim for all modern browsers. Primary testing is Firefox desktop and Android; iOS/Safari is best-effort and not personally tested.
- **Data:** No backend, accounts, or sync. All data stays on-device in `localStorage`, not IndexedDB; the data volume is small.

## Legacy behavior changes

Fix bugs and quirks rather than preserving them, but confirm each behavior change with the owner before implementing it.

Favorite-drink imports must not overwrite the user's volume. Volume is a user-specific serving size, not official data: a beer may come in 12oz or 16oz, and an import must not replace the user's usual serving.

## BAC calculation model

Keep the legacy profile and calculation model (male/female, Widmark/Watson, imperial/metric, editable limit, age) unless current research supports a worthwhile change. Review this before porting the core logic.

