# Convert first-time scene

## Intent

Present Better BAC's one-time safety and warranty disclaimer on first launch so users explicitly acknowledge that the app produces BAC estimates—not legal or safety determinations—before entering their profile preferences or logging drinks.

## Context

- Legacy implementation: `mojo/src/app/assistants/first-time-assistant.js`, `mojo/src/app/views/first-time/first-time-scene.html`, and startup flow in `mojo/src/app/assistants/stage-assistant.js`.
- Existing app and persistence code in `app/src/`:
  - `stores/domain.ts` already persists `flags: Record<string, boolean>` inside the `better-bac:data` envelope and exposes `hasFlag(key)`, `setFlag(key, value)`, and `consumeFirstLaunchFlag(key)`.
  - `stores/persistence.ts` sets `needsProfileSetup = true` when storage is empty, unavailable, or reset via `confirmOverwriteWithDefaults()`, and clears it in `completeProfileSetup()`.
  - `App.vue` currently watches `[persistence.startupState, persistence.needsProfileSetup, route.name]` and replaces `'home'` with `'prefs'` when `needsProfileSetup` is `true`.
  - `test/fixtures.ts` (`makeDomainData`) currently returns `flags: {}`, and `views/PrefsView.test.ts` exercises empty-storage and corrupt-reset redirects to `/prefs`.
- `plan/decisions.md` constraints:
  - First-launch flags are stored in `localStorage` (already part of the `better-bac:data` envelope).
  - Vuetify 4 (Material Design 3, mobile-first) with shared top `v-app-bar` in `App.vue` and per-view `v-bottom-navigation` inside `v-main`.
  - Keep results clearly framed as estimates; keep the safety disclaimer prominent.
- Per `app/AGENTS.md`, keep legacy references out of `app/` source, comments, tests, and docs, and prefer named constants over magic numbers.

## Scope

### In scope

- Route `/welcome` (`name: 'welcome'`) rendering `WelcomeView.vue` inside the shared `v-app-bar` shell.
- Persisted first-launch flag constant `WELCOME_SEEN_FLAG = 'welcome-message'` (matching the existing `flags` storage convention).
- **Disclaimer content** presented in a clear, readable Vuetify card:
  - Heading (`h2`): *"This is important! Please read this message now since you will only see it once!"*
  - Estimate & driving-safety warning: *"This app will estimate your Blood Alcohol Content (BAC). This app cannot determine whether you are able to safely or legally operate a motor vehicle (or do anything else for that matter)."*
  - Warranty & GPLv3 notice linking to `https://www.gnu.org/licenses/gpl-3.0.html` (`target="_blank" rel="noopener noreferrer"`).
  - Pointer to the app menu: *"For more information, choose \"About\" or \"Help\" in the app menu."*
- **Timed acknowledgement button** (`CONTINUE_DELAY_MS = 5_000`):
  - Bottom action bar (`v-bottom-navigation`) or prominent primary action button labeled **"Ok, I've read this. Let's continue..."** with no **Back** button.
  - Button stays visible-but-disabled for 5 seconds on mount (avoiding layout shift while still encouraging reading) and enables once the timer completes; clean up the timer on unmount.
  - Clicking **Continue**:
    1. Records `domain.setFlag(WELCOME_SEEN_FLAG, true)` so the disclaimer is only marked seen after explicit acknowledgement (avoiding premature `localStorage` writes on initial load or skipping the disclaimer if the tab is closed early).
    2. Replaces the route with `/prefs` when `persistence.needsProfileSetup` is `true`, or `/` otherwise.
- **Startup and route gating in `App.vue`:**
  - When `persistence.startupState === 'ready'` and `!domain.hasFlag(WELCOME_SEEN_FLAG)`:
    - Redirect `/` (and `/prefs`, or any non-informational route) to `/welcome` via `router.replace({ name: 'welcome' })` so the onboarding sequence is **Welcome -> Preferences (if `needsProfileSetup`) -> Main**.
    - Allow visiting informational routes (`/about`, `/help`, `/help/:slug`) from the app bar menu while on `/welcome`, and returning to `/welcome` via their **Back** buttons.
    - Disable **Preferences** in `App.vue`'s overflow menu while on `/welcome` (while keeping **About** and **Help** available once wired by their respective specs).
  - Direct navigation to `/welcome` when the flag is already set lets the user read the message and return cleanly to `/` (with **Continue** enabled immediately when already acknowledged).
- Update test fixtures (`app/src/test/fixtures.ts`) so `makeDomainData` defaults `flags` to `{ [WELCOME_SEEN_FLAG]: true }` (overridable via `flags` option), and update existing first-run tests in `app/src/views/PrefsView.test.ts` to cover the full **Welcome -> Preferences -> Main** flow.
- Vitest + Vue Testing Library tests covering first-launch redirect, 5-second timer gating (via fake timers), timer cleanup on unmount, acknowledgement persisting `welcome-message`, routing to `/prefs` vs `/`, allowing `/about` & `/help` before acknowledgement, and skipping `/welcome` on subsequent launches.

### Out of scope

- Implementing the `/about` and `/help` views themselves (handled in `plan/spec-about-scene.md` and `plan/spec-user-manual.md`).
- Persisting a separate `profile-setup-complete` flag across reloads if the user reloads on `/prefs` after acknowledging `/welcome` (the URL is already `#/prefs`, so reload stays on `/prefs`).
- Re-showing the disclaimer automatically on version upgrades.

## Dependencies

- Persistence envelope and `flags` store (`app/src/stores/domain.ts`, `app/src/stores/persistence.ts`).
- `App.vue` shared navigation shell and startup redirect logic.
- `PrefsView.vue` first-run profile setup completion flow.

## Implementation plan

- [ ] Define `WELCOME_SEEN_FLAG = 'welcome-message'` in a small shared constants location (e.g., `app/src/domain/flags.ts` or alongside `stores/domain.ts`) so `App.vue`, `WelcomeView.vue`, and tests share one constant.
- [ ] Build `app/src/views/WelcomeView.vue`:
  - Render the disclaimer card with clear typography, emphasized *estimate*, and HTTPS GPLv3 link (`target="_blank" rel="noopener noreferrer"`).
  - Manage the `CONTINUE_DELAY_MS = 5_000` timer on mount (skipped when `domain.hasFlag(WELCOME_SEEN_FLAG)` is already `true`) and clear it in `onBeforeUnmount`.
  - Render the **"Ok, I've read this. Let's continue..."** action, disabled until ready, which sets `domain.setFlag(WELCOME_SEEN_FLAG, true)` and replaces the route with `{ name: 'prefs' }` (if `persistence.needsProfileSetup`) or `{ name: 'home' }`.
- [ ] Register `/welcome` (`name: 'welcome'`) in `app/src/router/index.ts`.
- [ ] Update `app/src/App.vue`:
  - Prioritize the `!domain.hasFlag(WELCOME_SEEN_FLAG)` redirect ahead of `needsProfileSetup`, exempting `welcome` and informational routes (`about`, `help`, `manual-entry`).
  - Disable the **Preferences** overflow menu item while on `welcome` (or while `!domain.hasFlag(WELCOME_SEEN_FLAG)`).
- [ ] Update `app/src/test/fixtures.ts` (`makeDomainData`) to accept `flags?: Flags` defaulting to `{ [WELCOME_SEEN_FLAG]: true }`, and update first-run setup tests in `app/src/views/PrefsView.test.ts` to step through the disclaimer before profile setup.
- [ ] Add `app/src/views/WelcomeView.test.ts` (and route-gating coverage in `app/src/App.test.ts`) using Vitest fake timers and Vue Testing Library:
  - Empty storage opens `/welcome`, does not write to storage before acknowledgement, disables **Preferences** in the app menu, and keeps **Continue** disabled for 5 seconds.
  - Advancing timers by 5 seconds enables **Continue**; clicking it persists `flags['welcome-message'] === true` and routes to `/prefs` when `needsProfileSetup` is true.
  - Completing `/prefs` routes to `/`, and a subsequent reload opens `/` directly without showing `/welcome`.
  - Corrupt-data recovery ("Overwrite with defaults") shows `/welcome`, then `/prefs`, then `/`.
  - Seeded storage with `flags: {}` (no `needsProfileSetup`) shows `/welcome` and routes directly to `/` after acknowledgement.
  - Navigating to `/about` or `/help` (once enabled) from `/welcome` does not bounce back to `/welcome`, and **Back** returns to `/welcome`.
  - Unmounting before 5 seconds clears the pending timeout cleanly.

## Acceptance criteria

- [ ] On a fresh launch with empty `localStorage` (or after confirming a corrupt-data reset), the app opens `/welcome` before `/prefs` or `/`, and does not write to `localStorage` until the user acknowledges the disclaimer.
- [ ] The disclaimer text clearly states that BAC values are estimates, not proof of ability to drive safely or legally, includes the GPLv3 no-warranty notice with an HTTPS link, and references **About** and **Help** in the app menu.
- [ ] The **"Ok, I've read this. Let's continue..."** button cannot be triggered until 5 seconds have elapsed; after clicking it, `flags['welcome-message']` is persisted as `true` and the app transitions to `/prefs` (when `needsProfileSetup` is true) or `/` (otherwise).
- [ ] Subsequent launches with `flags['welcome-message'] === true` open `/` directly and never show `/welcome` again.
- [ ] While on `/welcome`, there is no **Back** button and **Preferences** is disabled in the overflow menu, while informational routes (**About** / **Help**) remain reachable without triggering a redirect loop.
- [ ] All unit/component tests, type-check, lint, format check, and production build pass.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Manual checks in Firefox (desktop and mobile/responsive viewport):
  - Clear `localStorage` and open `/`: confirm `/welcome` appears immediately, `better-bac:data` is not yet written, **Continue** is disabled for 5 seconds, and **Preferences** is disabled in the overflow menu.
  - Wait 5 seconds and tap **Continue**: confirm `better-bac:data` is written with `flags["welcome-message"]: true` and the app advances to `/prefs`.
  - Tap **Done** on `/prefs`, reload the page, and confirm the app opens `/` directly.
  - Open **About** or **Help** from `/welcome` (once those views are implemented) and tap **Back** to confirm returning to `/welcome`.

## Open questions

- **Reloading on `/prefs` after acknowledging `/welcome`:** Acknowledging `/welcome` writes `better-bac:data` to `localStorage`. If the user reloads on `/prefs` before tapping **Done**, `localStorage` is no longer empty (though the hash URL remains `#/prefs`). Is that acceptable, or should profile setup completion also be tracked via a flag?
