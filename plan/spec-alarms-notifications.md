# Implement alarms and notifications

## Intent

Notify users on a best-effort basis when their estimated BAC reaches their configured limit (`prefs.limit`) or zero (`0.00`), using standard Web Notifications and Service Worker notification click handling so tapping a notification opens or focuses Better BAC's main screen.

## Context

- Legacy implementation:
  - `mojo/src/javascript/timeout-utils.js`: two alarm keys (`atLimit`, `atZero`), cleared when time remaining is `0` or `<= 5` minutes, scheduled for `time` minutes when `> 5` minutes.
  - `mojo/src/app/assistants/main-assistant.js`: scheduled alarms inside `recalculate()` (not inside the 30s `refresh()` loop, so alarms don't cancel themselves when time remaining drops to `<= 5` minutes) and cleared alarms on `clearDrinks` or when `!prefs.alarms`.
  - `mojo/src/app/assistants/app-assistant.js`: delivered notifications with `"Your BAC is at <limit>"` and `"Your BAC is at zero"`.
- Existing app code in `app/src/`:
  - `domain/types.ts` defines `prefs.alarms: boolean`; `domain/defaults.ts` currently sets `alarms: true` (and `domain/defaults.test.ts` compares against `legacy-parity.json` with explicit overrides like `theme: 'system'`).
  - `domain/bac.ts` already provides `calcTimeTo(currentBac, targetBac, true)` returning rounded whole minutes and `BAC_DECREASE_PER_HOUR = 0.015`.
  - `views/PrefsView.vue` already renders the **Alarms** `v-switch` wired to `domain.setPrefs({ alarms })`.
  - `stores/domain.ts` manages all drink mutations (`addDrink`, `logDrink`, `removeDrinkAt`, `restoreDrink`, `clearDrinks`), `setPrefs`, and `refreshBac`.
  - `vite.config.ts` uses `vite-plugin-pwa` with `registerType: 'autoUpdate'` (Workbox `generateSW`).
- Owner-confirmed web behavior change:
  - Default `prefs.alarms` to `false` in `createDefaultPrefs()` (instead of legacy `true`) so fresh users do not start with an enabled toggle that lacks browser permission; toggling **Alarms** ON prompts the browser for notification permission (`Notification.requestPermission()`) as a direct user gesture.
- `plan/decisions.md` constraints:
  - **Alarms/notifications:** In scope, best-effort via web notification APIs. Notification taps open the main scene; there is no separate dashboard page.
  - **Platform & data:** No backend, accounts, or sync (so server-sent Web Push is out of scope). Primary targets are Firefox desktop and Firefox Android; iOS/Safari is best-effort.
  - **Date/time:** Native `Temporal` API only—no `Date` usage; keep pure scheduling math in `app/src/domain/` with injected `Clock`.
  - **Framing:** Notifications communicate estimates (never legal clearance to drive).
- Web platform constraints to design around:
  - Browsers require a user gesture to call `Notification.requestPermission()`; never prompt automatically on first load.
  - Mobile browsers (including Android PWAs) generally require `ServiceWorkerRegistration.showNotification(...)` rather than `new Notification(...)`, and require a Service Worker `notificationclick` handler to focus/open `/` on tap.
  - Without a push server, web timers (`setTimeout`) are best-effort: they run while the app/tab is open, may be throttled or suspended while backgrounded or when the device sleeps, and do not fire if the browser process is completely closed.
- Per `app/AGENTS.md`, keep legacy references out of `app/` source, comments, tests, and docs, and prefer named constants over magic numbers.

## Scope

### In scope

- **Default preference update:**
  - Change `createDefaultPrefs()` in `app/src/domain/defaults.ts` to default `alarms: false` (and update `app/src/domain/defaults.test.ts` and `app/src/views/PrefsView.test.ts` accordingly).
- **Pure alarm scheduling logic (`app/src/domain/alarms.ts`):**
  - Named constants: `MIN_ALARM_LEAD_MINUTES = 5`, `MS_PER_MINUTE = 60_000`.
  - `AlarmKind = 'atLimit' | 'atZero'`.
  - `AlarmPlan = { atLimitAt: number | null; atZeroAt: number | null }` (target epoch milliseconds).
  - `computeAlarmPlan(state, prefs, clock)`:
    - Returns `{ atLimitAt: null, atZeroAt: null }` when `!prefs.alarms` or `state.bac <= 0`.
    - For `atLimit`: when `prefs.limit > 0` and `calcTimeTo(state.bac, prefs.limit, true) > MIN_ALARM_LEAD_MINUTES`, computes the target epoch timestamp (`now + minutes * MS_PER_MINUTE`); otherwise `null`.
    - For `atZero`: when `calcTimeTo(state.bac, 0, true) > MIN_ALARM_LEAD_MINUTES`, computes the target epoch timestamp (`now + minutes * MS_PER_MINUTE`); otherwise `null`.
  - Pure notification copy builder (`buildAlarmNotification(kind, prefs)`):
    - `atLimit`: title `"Better BAC"`, body `"Your estimated BAC has reached <formatted limit>"` (with deterministic tag `'better-bac-at-limit'`).
    - `atZero`: title `"Better BAC"`, body `"Your estimated BAC has reached zero"` (with deterministic tag `'better-bac-at-zero'`).
- **Browser notification adapter & scheduler composable (`app/src/composables/useBacAlarms.ts` + thin browser adapter module):**
  - Mounted once at app level (`App.vue` when persistence is `ready`) so alarms stay active across all views (`/`, `/graph`, `/prefs`, etc.), not just `MainView.vue`.
  - Recomputes the `AlarmPlan` whenever the drink list, calculation/limit prefs, or `prefs.alarms` change—and does **not** recompute or cancel pending alarms on 30-second decay `refreshBac()` ticks (preventing an active alarm from being cleared as time remaining crosses `<= 5` minutes).
  - Schedules `window.setTimeout` timers for future `atLimitAt` and `atZeroAt` timestamps when `prefs.alarms` is enabled and `Notification.permission === 'granted'`, clearing superseded timers whenever the plan changes, drinks are cleared, or `prefs.alarms` is turned off.
  - **Visibility catch-up:** On `visibilitychange` back to `'visible'`, checks if a scheduled in-session alarm's target timestamp passed while throttled/backgrounded (and hasn't fired yet) and delivers it once, avoiding duplicate delivery via per-alarm fired tracking and deterministic notification `tag`s.
  - **Delivery:** Prefers `navigator.serviceWorker.ready.then(reg => reg.showNotification(...))` (required on Android), falling back to `new Notification(...)` when no service worker is active (e.g., dev server / tests), with a `notification.onclick` handler that focuses the window and navigates to `/`.
  - **In-app banner:** When the app is currently visible and an alarm fires, also surfaces a concise in-app snackbar/notice (so users looking at the screen get immediate feedback even if the OS suppresses foreground banners).
- **Service Worker `notificationclick` handler:**
  - Extend the PWA service worker (via `workbox.importScripts` or custom SW script) to listen for `notificationclick`: close the notification, focus an existing Better BAC window client and navigate it to `/` (the app's base URL), or call `clients.openWindow(baseUrl)` if no window is open.
- **Preferences UI (`PrefsView.vue`) permission and status feedback:**
  - When toggling **Alarms** ON:
    - If `Notification.permission === 'granted'`, immediately save `domain.setPrefs({ alarms: true })`.
    - If `Notification.permission === 'default'`, call `Notification.requestPermission()` directly from the toggle gesture; persist `alarms: true` only if granted, otherwise keep `alarms: false` and reflect the resulting permission state.
    - If `Notification.permission === 'denied'` or the browser does not support `Notification`, keep `alarms: false` (and disable the switch).
  - If `prefs.alarms` was previously persisted as `true` but browser permission was later revoked (`'denied'` or reset to `'default'`), display clear inline status explaining that notifications are blocked/require permission rather than failing silently.
  - Show concise, honest inline status/helper text under the **Alarms** switch:
    - Browser unsupported: *"Notifications are not supported in this browser."* (switch disabled).
    - Permission `'denied'`: *"Notifications are blocked in your browser settings."* (switch disabled).
    - Permission `'default'` (switch off): brief note that notifications are best-effort while the app is open and enabling will ask for permission.
    - Enabled with `'granted'`: show active status (and next scheduled alarm time(s) if any are pending) with a brief note that notifications are best-effort while the app is open.
- Unit tests for `app/src/domain/alarms.ts` (with injected `Clock`), composable/scheduler tests using Vitest fake timers and mocked Notification/ServiceWorker APIs, and component tests for `PrefsView.vue` permission states and toggle behavior.

### Out of scope

- Backend server or Web Push (`PushManager`) delivery when the browser/app is completely closed.
- A separate dashboard view (per `plan/decisions.md`, notification taps open `/`).
- Custom alarm sounds, vibration patterns, or snooze actions.
- Deprecated/non-standard `TimestampTrigger` API.

## Dependencies

- Core BAC domain logic (`app/src/domain/bac.ts`, `app/src/domain/clock.ts`, `app/src/domain/defaults.ts`) and Pinia domain store (`app/src/stores/domain.ts`).
- `PrefsView.vue` (owns the **Alarms** toggle).
- `App.vue` (hosts the app-wide alarm scheduler lifecycle).
- `app/vite.config.ts` (`vite-plugin-pwa` service worker configuration).

## Implementation plan

- [x] Update `createDefaultPrefs()` in `app/src/domain/defaults.ts` to default `alarms: false`, and update `app/src/domain/defaults.test.ts` (keeping `legacy-parity.json` untouched, mirroring the existing `theme: 'system'` override).
- [x] Implement pure alarm domain logic in `app/src/domain/alarms.ts`:
  - `computeAlarmPlan(state, prefs, clock)` enforcing `MIN_ALARM_LEAD_MINUTES = 5`, `prefs.alarms`, and `prefs.limit > 0`.
  - `buildAlarmNotification(kind, prefs)` returning title, body, and deterministic `tag`.
- [x] Add a thin, testable browser notification service (e.g., `app/src/services/notifications.ts`) encapsulating:
  - Feature detection (`isNotificationSupported()`), permission reading (`getNotificationPermission()`), and gesture-triggered permission requests (`requestNotificationPermission()`).
  - Delivery via `navigator.serviceWorker.ready` -> `registration.showNotification(...)` with fallback to `new Notification(...)` and click-to-focus/navigate to `/`.
- [x] Add a Service Worker notification-click script (e.g., `app/public/sw-notifications.js` loaded via `workbox.importScripts` in `app/vite.config.ts`, or `injectManifest` if preferred) handling `notificationclick` to close the notification and focus/navigate an existing client or open `/`.
- [x] Build a lightweight Pinia store or composable (`app/src/composables/useBacAlarms.ts`) mounted in `App.vue`:
  - Watch structural changes (`drinks` additions/deletions/edits, calculation/limit prefs, `prefs.alarms`, and permission grant) to compute and schedule/clear timers without letting 30-second decay `refreshBac()` ticks cancel approaching alarms.
  - Handle `visibilitychange` catch-up for in-session alarms whose target passed while the tab was backgrounded/throttled, firing each alarm at most once.
  - Emit/expose an active in-app alert message so `App.vue` can show a non-intrusive snackbar when an alarm fires while the tab is visible.
  - Expose current scheduled alarm timestamps so `PrefsView.vue` can display helpful status.
- [x] Enhance the **Alarms** section of `app/src/views/PrefsView.vue`:
  - On toggling **Alarms** ON from `'default'`, request `Notification` permission; persist `alarms: true` only when granted, otherwise leave `alarms: false`.
  - Render contextual status/helper text for unsupported, `'denied'`, `'default'`, `'granted'`, and externally-revoked states.
- [x] Add unit tests in `app/src/domain/alarms.test.ts` covering:
  - `prefs.alarms === false` returning both `null`.
  - Sober state (`bac === 0`) returning both `null`.
  - `timeToLimit` / `timeToZero` at `0`, `<= 5` minutes (cleared/`null`), and `> 5` minutes (exact target epoch ms).
  - `bac <= prefs.limit` scheduling only `atZero` (when `> 5` min) and not `atLimit`.
  - `prefs.limit === 0` omitting `atLimit` while still scheduling `atZero`.
  - Notification title, body formatting, and deterministic tags.
- [x] Add composable and component tests using Vitest fake timers covering:
  - Adding a drink schedules `atLimit` and `atZero` timers; advancing timers fires each notification with expected title/body/tag.
  - Running 30-second `refreshBac()` ticks as time remaining drops below 5 minutes does **not** cancel an already-scheduled alarm.
  - Deleting a drink, clearing all drinks, changing `prefs.limit`, or toggling `prefs.alarms` off cancels/reschedules timers accurately.
  - Returning to `visible` after a timer's target timestamp passed while hidden delivers the missed in-session alarm once (not twice).
  - Service worker `showNotification` path and `new Notification` fallback path (including click focusing and navigating to `/`).
  - `PrefsView.vue` states: default `alarms: false`, toggling ON prompting permission (grant persists `true`; deny/dismiss keeps `false`), unsupported browser (disabled), `'denied'` blocked guidance (disabled), `'granted'` active status, and externally-revoked permission handling.

## Acceptance criteria

- [x] Fresh default preferences have `prefs.alarms === false`, and toggling **Alarms** ON in `/prefs` prompts for browser notification permission on first toggle—enabling alarms only if granted and keeping the switch off if denied or dismissed.
- [x] With `prefs.alarms` enabled and notification permission granted, adding drinks above `prefs.limit` (with `> 5` minutes to target) schedules notifications for reaching `prefs.limit` and `0.00`; 30-second decay updates do not cancel those approaching alarms.
- [x] No alarm is scheduled when `prefs.alarms` is off, when BAC is `0`, or when the time to target is `<= 5` minutes at scheduling time; deleting drinks, clearing all drinks, changing `prefs.limit`/profile prefs, or turning alarms off immediately reschedules or clears active timers.
- [x] When an alarm fires, a web notification is delivered (via `ServiceWorkerRegistration.showNotification` when available, with `Notification` fallback) and tapping it focuses or opens Better BAC at `/`; when the app is visible, an in-app notification banner is also shown.
- [x] Returning to a visible tab after a scheduled in-session alarm's target time passed while backgrounded catches up and fires the notification once without duplicates.
- [x] `PrefsView.vue` displays clear, accurate status for unsupported, default, granted, denied, and externally-revoked permission states, and never calls `Notification.requestPermission()` without a user gesture.
- [x] All unit/component tests, type-check, lint, format check, and production build pass (including verifying the built service worker includes the `notificationclick` handler).

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox desktop and Firefox Android (and installed PWA via `npm run preview` / HTTPS):
  - Clear `localStorage` and open `/prefs`: confirm **Alarms** defaults to OFF; toggle it ON and confirm the browser permission prompt appears, verifying both allow (stays ON) and block/dismiss (stays OFF with appropriate status).
  - Log a drink whose time to limit or zero is just over 5 minutes (e.g., ~6 minutes by adjusting volume/ABV or backdating the drink time), wait for the target time, and verify the notification fires even after multiple 30-second decay refreshes.
  - Switch to another tab/app before the alarm fires, tap the notification when it arrives, and verify it focuses/opens Better BAC at `/`.
  - Log a drink and then clear all drinks (or turn **Alarms** off) before the target time and verify no notification fires.

## Open questions

- **Service Worker customization approach:** Use `workbox.importScripts: ['sw-notifications.js']` with `generateSW` (minimal diff, keeps Workbox precaching config untouched) or switch `vite-plugin-pwa` to `strategies: 'injectManifest'` with a TypeScript `src/sw.ts`?
- **Notification wording:** Keep the legacy wording (`"Your BAC is at 0.08"` / `"Your BAC is at zero"`) or slightly soften it to match the estimate framing (`"Your estimated BAC has reached 0.08"` / `"Your estimated BAC has reached zero"`)?
