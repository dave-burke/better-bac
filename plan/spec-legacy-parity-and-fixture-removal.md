# Legacy parity verification and fixture removal

## Intent

Verify that the PWA's BAC calculations, drink-state engine, formatting, validation, favorites, and history cleanup match the legacy webOS Mojo app across normal flows and edge cases—documenting every intentional difference in `plan/decisions.md`—and then remove the temporary `legacy-parity.json` fixture and all remaining legacy references from `app/` so the domain test suite stands cleanly on its own.

## Context

- Legacy reference code lives in:
  - `mojo/src/javascript/` (`bac-utils.js`, `conversion-utils.js`, `defaults.js`, `format-utils.js`, `validator.js`, `timeout-utils.js`).
  - `mojo/src/app/assistants/` (`main-assistant.js`, `stage-assistant.js`, `custom-drink-assistant.js`, `prefs-assistant.js`, `fav-drinks-assistant.js`, `graph-assistant.js`).
- Current PWA domain modules live in `app/src/domain/` (`bac.ts`, `conversions.ts`, `defaults.ts`, `drinkTime.ts`, `engine.ts`, `favorites.ts`, `formatting.ts`, `history.ts`, `validation.ts`, `alarms.ts`, `graph.ts`), exercised through `app/src/stores/domain.ts`.
- Seven test files currently import `app/src/domain/fixtures/legacy-parity.json`:
  - `app/src/domain/bac.test.ts`
  - `app/src/domain/conversions.test.ts`
  - `app/src/domain/defaults.test.ts`
  - `app/src/domain/engine.test.ts`
  - `app/src/domain/formatting.test.ts`
  - `app/src/domain/history.test.ts`
  - `app/src/domain/validation.test.ts`
- Per `app/AGENTS.md`, `app/` source, comments, tests, and docs must not refer to the old webOS/Mojo app, `mojo/`, or "legacy behavior" once `legacy-parity.json` is removed (the `mojo` theme name is the only allowed exception). `app/src/domain/formatting.ts` also carries a comment referencing the approved midnight fix that should be rewritten to describe behavior directly.
- Known intentional differences accumulated across the rewrite so far (to audit and confirm during verification):
  - **Midnight formatting:** `formatTime` renders `00:00`–`00:59` as `12:xx AM` instead of legacy `0:xx AM`.
  - **Drink validation:** `validateDrink` rejects `null`, `undefined`, non-finite numbers, and invalid units (legacy `isValid(undefined)` fell through and returned `true`), and accepts `abv === 100` (`0 < abv <= 100`; legacy checked `abv >= 1` after dividing by 100).
  - **Favorite-drink imports and upserts:** Updating a favorite from a feed preserves the user's `vol`, `units`, `count`, and `lastTime` (`plan/decisions.md`); logging a brand-new favorite starts at `count: 1` (legacy `saveFavorite` initialized new entries at `count: 0`) and updates `updated` when `units` change as well as `abv`/`vol`.
  - **Default preferences:** Added `theme: 'system'`; changed `alarms` default from `true` to `false` for opt-in browser notification permission.
  - **Preference updates and validation:** `setPrefs` immediately runs `recalculateForPrefs` on existing drinks when calculation inputs change; `convertPrefsUnits` rounds imperial weight to whole pounds (`kgToLbsWhole`) while keeping one decimal in metric and clamps converted values to bounds; `validatePrefsField` validates inline without silent coercion.
  - **Drink time resolution:** `resolvePastTime` uses DST-safe `Temporal.ZonedDateTime` day subtraction rather than subtracting `86_400_000` ms.
  - **Alarms and persistence:** Best-effort web notifications with `visibilitychange` catch-up (opening `/` instead of a dashboard stage), single versioned `localStorage` envelope instead of `Mojo.Depot`/cookies, and no legacy data migration (`plan/decisions.md`).
  - **Equal-timestamp `formatTimeToProcess` fix (approved for this pass):** Both Mojo and the current `app/src/domain/history.ts` match drinks by `drink.time === current.time`, causing two drinks with the exact same millisecond timestamp to both show the older drink's cumulative `Time left in your system`. Fix `formatTimeToProcess` during this pass so each drink entry displays its own cumulative processing time.

## Scope

### In scope

- **Parity audit against the Mojo app:**
  - Exercise BAC calculation (`widmark`/`watson`, `imperial`/`metric`, male/female, `oz`/`ml`), fixed `0.015`/hour decay, `calcTimeTo`, and `roundBac` against `mojo/src/javascript/bac-utils.js`.
  - Exercise drink-state engine behavior against `mojo/src/app/assistants/main-assistant.js` and `stage-assistant.js`:
    - Out-of-order drink insertion, newest-first ordering, and equal-timestamp insertion.
    - Multi-drink recalculation (`origBac`, `bac`, `bacWhenAdded`, `state.bac`, `state.lastUpdate`) after adds, deletes (oldest, middle, newest, and last remaining drink), refreshes, and clear-all.
    - Boundary behavior: zero BAC, trace BAC rounding to `0.0000` triggering the 60-second `soberUp` cleanup, drinks transitioning across `In your system` / `Being processed` / `Out of your system`, `formatBacDelta`, and `formatTimeToProcess`.
    - Fix the equal-timestamp bug in `formatTimeToProcess` (`app/src/domain/history.ts` and callers such as `DrinkHistoryList.vue`) so drinks sharing an identical timestamp each report their own cumulative time left in the system.
    - Startup history cleanup (`cleanHistory`): `historyMaxDays` boundary (`<` vs `===`), `historyMaxLength` boundary (including `0`), active (`bac > 0`) drinks never pruned even if older than `historyMaxDays`, and pruning everything from the first qualifying history item onward.
    - Profile/unit/calc-method changes and their effect on existing drinks and display rounding.
  - Identify any unintended discrepancy, confirm with the owner whether to fix it or approve it as an intentional difference, and apply any approved fixes.
  - Document all intentional differences from the Mojo app in `plan/decisions.md` (expanding the "Legacy behavior changes" section).
- **Fixture removal and standalone domain test rewrite:**
  - Replace all fixture-driven assertions in the 7 domain test files with clear, self-contained, readable test cases with explicit inline expected values—preserving meaningful coverage of formulas, conversions, defaults, validation, formatting, history helpers, and multi-drink engine scenarios rather than copying hundreds of mechanical fixture rows verbatim.
  - Delete `app/src/domain/fixtures/legacy-parity.json` (and remove the empty `app/src/domain/fixtures/` directory).
  - Audit `app/` for any remaining references to `mojo/`, "legacy", or "approved behavior change" (excluding valid web-platform terms like "legacy browser" and the `mojo` theme name) and rewrite them to describe current behavior directly.
  - Update `app/AGENTS.md` to remove the temporary exception for `legacy-parity.json`.

### Out of scope

- Changing the BAC calculation model or adding absorption modeling (`plan/decisions.md`).
- Modifying or fixing bugs in `mojo/` (the Mojo app continues to exist in-tree for Lunacy and webOS targets).
- Live manual testing on Lunacy/Luna DE (automated comparison against `mojo/src/` JS modules is sufficient).
- UI, PWA, accessibility, or deployment changes (covered by their own specs).

## Dependencies

- All core domain, persistence, core page, and secondary page tasks complete in `plan/overview.md`.
- `plan/decisions.md` rules on BAC calculation model and owner confirmation before changing legacy behavior.

## Implementation plan

- [ ] Build a temporary comparison script (outside the repo, e.g. under `/tmp/opencode`) that loads the legacy Mojo modules (`bac-utils.js`, `conversion-utils.js`, `format-utils.js`, `validator.js`, `defaults.js`, and the state methods from `main-assistant.js` / `stage-assistant.js`) and runs parity checks against `app/src/domain/` across:
  - Representative profiles, unit conversions, and Widmark/Watson edge cases (extreme ages, weights, heights, `oz`/`ml`, `0` limit).
  - Multi-drink timelines: out-of-order insertion, equal timestamps, partial and complete decay, deleting oldest/middle/newest drinks, clearing all drinks, and trace-BAC zero cleanup.
  - History cleanup boundaries: `historyMaxLength === 0`, exact `oldestHistoryTime` cutoff, mixed active + history drinks, and stale `bac > 0` drinks older than `historyMaxDays`.
  - Formatting, preference normalization/validation, drink validation, and favorite-drink upsert/import semantics.
- [ ] Fix `formatTimeToProcess` in `app/src/domain/history.ts` (and its usage in `app/src/components/DrinkHistoryList.vue` if signature changes) so drinks with equal timestamps each calculate their own cumulative time remaining rather than colliding on `drink.time === current.time`.
- [ ] Review every discrepancy found with the owner: fix unintended regressions in `app/` and record all confirmed intentional differences in `plan/decisions.md` under "Legacy behavior changes".
- [ ] Rewrite each of the 7 fixture-dependent test files in `app/src/domain/` to use standalone inline test cases and expected values while keeping strong behavioral and edge-case coverage:
  - [ ] `bac.test.ts` (Widmark & Watson across genders and imperial/metric units, `oz`/`ml` drinks, `calcTbw`, `calcBacDecrease`, `calcTimeTo` string & integer modes, `roundBac`).
  - [ ] `conversions.test.ts` (all conversion helpers, zero/fractional/large inputs, one-decimal rounding, `kgToLbsWhole`).
  - [ ] `defaults.test.ts` (initial state with injected clock, default prefs, 5 default favorites, immutability across calls).
  - [ ] `engine.test.ts` (multi-drink add/order/recalculate/refresh/delete/clear lifecycle, equal timestamps, `soberUp` non-negativity, trace-BAC zero cleanup, `cleanHistory` boundaries, `recalculateForPrefs`).
  - [ ] `formatting.test.ts` (AM/PM/noon/midnight times, single/double-digit dates with and without year, date-time, name/ABV/volume/BAC formatting).
  - [ ] `history.test.ts` (`divideHistory` across all 3 states, `formatBacDelta`, `formatTimeToProcess` including active/sober/missing/equal-timestamp drinks, `timeToLimit`, `timeToZero`, `statusTimes`).
  - [ ] `validation.test.ts` (`normalizePrefs` clamping/defaults/issues for raw inputs alongside existing `validateDrink`, `validatePrefsField`, `convertPrefsUnits` tests).
- [ ] Delete `app/src/domain/fixtures/legacy-parity.json` (and remove `app/src/domain/fixtures/`).
- [ ] Clean up all remaining legacy/Mojo references in `app/` (comments, test names, descriptions—including `app/src/domain/formatting.ts`) and remove the temporary fixture note from `app/AGENTS.md`.
- [ ] Run the full `app/` verification suite (`test:unit`, `type-check`, `lint`, `format:check`, `build`).

## Acceptance criteria

- [ ] Recalculation, decay, history cleanup, conversions, formatting, validation, and edge cases have been verified against the Mojo implementation, and any unintended discrepancies are fixed.
- [ ] Every intentional behavior difference from the Mojo app (including the `formatTimeToProcess` equal-timestamp fix) is documented in `plan/decisions.md` and owner-approved.
- [ ] `app/src/domain/fixtures/legacy-parity.json` is deleted, and no file in `app/` imports it.
- [ ] All 7 rewritten domain test suites pass with standalone inline expectations and retain full coverage of formulas, boundaries, and multi-drink engine invariants.
- [ ] `grep -ri` for `legacy-parity`, `mojo/`, and old-app "legacy" references across `app/` finds zero leftover references (excluding valid platform phrases like "legacy browser" and the `mojo` theme name), and `app/AGENTS.md` reflects that the fixture is gone.
- [ ] `npm run test:unit`, `npm run type-check`, `npm run lint`, `npm run format:check`, and `npm run build` all pass cleanly in `app/`.

## Verification

- Run in `app/`:
  - `npm run test:unit`
  - `npm run type-check`
  - `npm run lint`
  - `npm run format:check`
  - `npm run build`
- Run the temporary parity comparison script against `mojo/src/` (kept in `/tmp/opencode`, not committed) and confirm every reported difference is accounted for in the documented intentional-differences list.
- Search `app/` for remaining references to `legacy` or `mojo` (`grep` / ripgrep) to confirm compliance with `app/AGENTS.md`.
