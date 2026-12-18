# Core BAC domain logic

## Intent

Port the legacy BAC calculations and drink-state engine into plain TypeScript modules with legacy-parity tests. This gives the Pinia stores and page specs one UI-independent source of truth for BAC results, defaults, validation, and drink history behavior.

## Context

- Legacy behavior lives in `mojo/src/javascript/bac-utils.js`, `conversion-utils.js`, `format-utils.js`, `validator.js`, and `defaults.js`, plus the state engine embedded in `main-assistant.js` (`addDrink`, `recalculate`, `soberUp`, `getTimeSinceLastUpdate`, `formatTimeToProcess`, `divideHistory`, and the state portion of `updateStatus`) and `stage-assistant.js` (`cleanHistory`/`cleanHistoryAt`).
- `decisions.md` keeps the legacy model: male/female, Widmark/Watson, imperial/metric, editable limit, age, and fixed 0.015 BAC/hour decay. Do not add absorption modeling, adjustable elimination, or uncertainty ranges.
- `spec-data-model-persistence.md` owns the persisted envelope and the `Drink`, `Prefs`, and `FavoriteDrink` shapes. This spec owns their defaults and validation/normalization rules. The persistence layer must not import Vue or duplicate domain rules.
- Legacy invariants: `state.drinks` is newest-first; `origBac`, `bac`, `bacWhenAdded`, and `time` are maintained together; mutations are followed by `recalculate()`; BAC never drops below zero.
- Time-dependent code uses the built-in `Temporal` API and must be deterministic under test. Inject a clock returning `Temporal.Instant` (for example `Temporal.Now.instant()` in production) rather than calling `Date` or `Temporal.Now` throughout the engine. Convert persisted epoch milliseconds to/from `Temporal.Instant` at the storage boundary.
- Do not add handling for negative elapsed time from a backward-moving system clock; preserve legacy behavior and avoid extra complexity for that scenario. The zero-BAC cleanup in high-level operations is intentional and owner-confirmed.

## Scope

### In scope

- Volume, weight, and height conversions with the legacy constants and rounding.
- Widmark/Watson BAC increase, total body water, decay, time-to-target, and BAC rounding.
- Legacy formatting helpers, including BAC-delta and time-to-process text.
- Default `state`, `prefs` (including `theme: "system"`), and favorite drinks.
- Preference normalization/clamping and drink validation, returning structured results instead of showing Mojo dialogs.
- The drink-state engine: create a drink with its calculated BAC, insert it newest-first, recalculate, sober up, refresh, clear all drinks, clean history, and classify history status for dividers.
- Unit and legacy-parity tests for all of the above.

### Out of scope

- Vue components, Pinia stores, routing, the 30-second timer, and app lifecycle wiring.
- `localStorage`, schema migration, and hydration (`spec-data-model-persistence.md`).
- Alarm/notification scheduling. This spec only supplies the time-to-limit/time-to-zero values those features need.
- Favorite-drink list mutation, including the legacy `saveFavorite` upsert/count/`lastTime` behavior, plus import/export. Those belong with the add-drink/favorite-drinks work.
- Graph point generation and charting.
- UI presentation of validation errors.
- Importing legacy `Mojo.Depot` data.

## Approved behavior changes

These are intentional differences from legacy, approved by the owner:

- **Midnight formatting:** render 00:00–00:59 as `12:xx AM`; legacy produced `0:xx AM`. All other formatting stays at parity.
- **Malformed drinks:** reject `null`, `undefined`, and malformed drink input. Legacy `isValid(undefined)` fell through and returned `true`.

## Dependencies

- BAC calculation model and tech stack decisions in `decisions.md`.
- `spec-data-model-persistence.md` for the persisted domain types and the rule that this work owns defaults/validation.
- `spec-skeleton-project.md` for the `app/` TypeScript/Vitest environment.

## Implementation plan

- [ ] Add `app/src/domain/` modules for types, clock, conversions, BAC math, defaults, validation, formatting, and the drink engine, with a small public `index.ts`. Keep them free of Vue, Vuetify, Pinia, DOM, storage, timers, and notifications.
- [ ] Port `conversion-utils.js` exactly, including its one-decimal rounding and legacy constants.
- [ ] Port `bac-utils.js` exactly: Widmark/Watson formulas, TBW, 0.015/hour decay, time-to-target, and four-decimal BAC rounding. Replace legacy implicit globals with locals; this must not change results. Use Temporal for elapsed-time calculations, passing milliseconds to the legacy formulas.
- [ ] Port `defaults.js`, adding `theme: "system"` to prefs and generating fresh epoch-millisecond timestamps through the injected clock. Keep the five generic favorite drinks and the optional `updated` field behavior.
- [ ] Port `validator.js` normalization for height, weight, age, and limit, and `main-assistant.js` drink validation. Return normalized values plus issues; leave dialogs and field display to the UI. Preserve legacy handling of raw form-like values where practical, including empty age.
- [ ] Implement the drink engine: drink creation/BAC calculation, newest-first insertion, `recalculate`, `soberUp`, elapsed-time refresh, clear-all, and startup history cleanup with the legacy `historyMaxDays`/`historyMaxLength` boundary semantics.
- [ ] Keep low-level `recalculate`/`soberUp` faithful to legacy. High-level operations (`addDrink`, `removeDrink`, `refresh`) should also perform the state portion of legacy `updateStatus`: when rounded BAC is zero, sober up 60 seconds and set BAC to zero. DOM updates and saves stay out.
- [ ] Add pure helpers for history classification (`Out of your system` / `Being processed` / `In your system`), BAC-delta text, time-to-process text, and time-to-limit/time-to-zero values.
- [ ] Port date/time formatting with Temporal: convert instants to the system zone and format from `ZonedDateTime` fields to preserve exact legacy `m/d`, `h:mm AM/PM`, and combined output, including the approved midnight fix. Avoid locale-dependent formatting and ICU whitespace differences.
- [ ] Build parity fixtures from the legacy implementation for conversions, both calc methods, both unit systems, both genders, representative profile boundaries, formatting, validation, and multi-drink sequences covering insertion order, recalculation, decay, deletion, and history cleanup.
- [ ] Add Vitest coverage for the fixtures and edge cases: no drinks, zero BAC, drinks reaching zero during decay, equal timestamps, and history limits of zero. Keep any approved behavior-change tests separate from parity tests.
- [ ] Record any owner-approved intentional differences in this spec as they are decided.

## Acceptance criteria

- [ ] Domain modules import and run without Vue, Vuetify, a DOM, storage, timers, or notification APIs.
- [ ] Domain date/time code uses Temporal; no `Date` usage or Temporal polyfill is introduced.
- [ ] Parity tests match legacy results for conversions, BAC increase/decay/time-to/rounding, defaults, validation/normalization, and formatting, except for the approved behavior changes listed above.
- [ ] Multi-drink tests match legacy `recalculate`, `soberUp`, and history cleanup, including newest-first ordering, `origBac`/`bac`/`bacWhenAdded`/`time` consistency, and non-negative BAC.
- [ ] High-level add/remove/refresh operations reproduce the legacy main-scene state, including the zero-BAC cleanup, without performing UI or persistence work.
- [ ] All time-dependent functions accept an injected `Temporal.Instant` clock and produce identical results for a fixed instant.
- [ ] The Vitest suite passes locally and in CI.

## Verification

- From `app/`: `npm run test:unit`, `npm run type-check`, and `npm run lint`.
- Generate expected fixture values by executing the legacy modules from `mojo/src/javascript/` in a scratch harness with a stubbed `Mojo` global (for example under `/tmp/opencode`). Do not modify `mojo/` or commit the harness; commit only the resulting fixtures/tests.
- Spot-check at least one multi-drink scenario against the running Mojo app (Lunacy or another supported target): add drinks at different times, refresh, delete one, and compare current BAC, per-drink BAC, time-to-limit, and time-to-zero.
- Review the final diff for accidental behavior changes; every intentional difference must have an owner-approved entry in this spec.