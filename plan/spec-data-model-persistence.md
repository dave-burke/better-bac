# Data model and persistence

## Intent

Replace `Mojo.Depot` with a small, versioned on-device persistence layer for drink state, preferences, favorite drinks, and first-launch flags. Data must survive reloads without a backend, and the persisted format must not depend on the UI/store implementation.

## Context

- Legacy `DbUtils` (`mojo/src/javascript/db-utils.js`) stores `state`, `prefs`, and `favDrinks` in a Depot database named `<app-id>.db`. Defaults live in `mojo/src/javascript/defaults.js`; preference normalization lives in `mojo/src/javascript/validator.js`.
- Legacy first-launch flags use a `Mojo.Model.Cookie` in `MojoUtils.isFirstTime` (`mojo/src/javascript/mojo-utils.js`).
- `decisions.md` fixes the constraints: no legacy data migration, `localStorage` rather than IndexedDB, no backend/accounts/sync, and first-launch flags in `localStorage`.
- Use one app-prefixed key containing a versioned envelope of domain data. Do not serialize the whole store: UI/transient state must stay out of storage, and store refactors must not force data migrations.

## Scope

### In scope

- Storage key, envelope, and version-1 schema for `state`, `prefs`, `favDrinks`, and first-launch flags.
- Startup load/hydrate, default creation, and merging missing fields with defaults.
- Saving on domain mutations and handling storage failures without crashing.
- Schema versioning and a migration path for future PWA versions.
- A storage adapter so tests can use an in-memory implementation.

### Out of scope

- Importing or migrating legacy `Mojo.Depot` data.
- IndexedDB, backend storage, accounts, sync, and encryption.
- Cross-tab synchronization. Last write wins; a `storage` event may be handled later if this becomes a real problem.
- Full-app backup/restore. Favorite-drink import/export belongs to the favorite drinks scene spec.
- Persisting UI state, route state, dialogs, or in-progress form drafts.

## Schema

All values must be plain JSON. Times are epoch milliseconds, not `Date` or `Temporal` objects; runtime code uses `Temporal.Instant` and converts at the storage boundary. Drinks remain newest-first, matching the legacy invariant.

```ts
type Envelope = {
  schemaVersion: 1;
  state: {
    bac: number;
    lastUpdate: number; // epoch ms
    drinks: Drink[]; // newest first
  };
  prefs: {
    gender: "m" | "f";
    height: number;
    weight: number;
    age: number;
    limit: number;
    units: "imperial" | "metric";
    calc: "widmark" | "watson";
    theme: "system" | "light" | "dark" | "mojo";
    historyMaxDays: number;
    historyMaxLength: number;
    alarms: boolean;
    customDrinkUrl: string;
    importNew: boolean;
    importUpdated: boolean;
  };
  favDrinks: FavoriteDrink[];
  flags: Record<string, boolean>;
};

type Drink = {
  name: string;
  abv: number; // percent, e.g. 5 for 5%
  vol: number;
  units: "oz" | "ml";
  bac: number;
  origBac: number;
  bacWhenAdded: number;
  time: number; // epoch ms
};

type FavoriteDrink = {
  name: string;
  abv: number;
  vol: number;
  units: "oz" | "ml";
  count: number;
  lastTime: number; // epoch ms
  updated?: number; // epoch ms; absent on the legacy default beer, treat as 0
};
```

Defaults mirror `mojo/src/javascript/defaults.js`: `state` starts at zero BAC with an empty drink list and a freshly generated `lastUpdate`; prefs use the legacy defaults plus `theme: "system"`; favorites are the five generic drinks; `flags` starts empty. The normal prefs UI exposes `system`, `light`, and `dark`; `mojo` is reserved for the hidden easter egg. Default values and field validation rules are owned by the core BAC domain logic work; this spec owns their persisted shape and lifecycle.

## Dependencies

- Tech stack decisions in `decisions.md`: TypeScript, Vitest, Temporal, and latest-stable-browser targeting.
- Core BAC domain logic (`spec-core-bac-domain-logic.md`, planned) for defaults and validation/normalization rules.
- `decisions.md` platform/data decisions.

## Implementation plan

- [x] Define the storage key `better-bac:data` and the versioned envelope. The prefix avoids collisions on the shared `*.github.io` origin.
- [x] Implement a storage adapter with `read`, `write`, and `remove`, wrapping `localStorage` access and JSON parsing in error handling.
- [x] Implement `load()`: treat an absent key as a normal first run and return fresh defaults without a warning; parse and validate the envelope; merge missing fields with defaults; generate a fresh `lastUpdate` for a new state.
- [x] Implement startup recovery: if stored data is corrupt or unreadable, stop before hydrating and ask whether to overwrite it with defaults (explicitly warning that this erases all existing data) or stop. Overwrite only after explicit confirmation; otherwise leave the stored value untouched and halt startup. If storage itself is unavailable, skip the prompt, run from defaults in memory, and warn that persistence is unavailable.
- [x] Implement a migration runner keyed on `schemaVersion`, with version 1 as the baseline. If the stored version is newer than the app supports, do not overwrite it.
- [x] Implement `save()` and store integration: hydrate before the app mounts, subscribe only to domain mutations, skip writes while hydrating, and write the snapshot synchronously on each mutation. Do not rely on `beforeunload`.
- [x] After hydration, treat the in-memory store as authoritative: if storage becomes unreadable or a save fails, retry the save from memory. Keep the in-memory state usable and warn only if the retry also fails; unavailable storage and quota errors are non-fatal.
- [x] Store first-launch flags in `flags`, replacing the legacy cookie behavior.
- [x] Opportunistically request persistent storage with `navigator.storage.persist()` where available; do not depend on it being granted.
- [x] Add unit tests using the in-memory adapter: round-trip, empty-storage defaults without a warning, missing-field merge, startup corrupt JSON prompting before any write, confirmed overwrite replacing the data with defaults, stop leaving the data untouched and halting startup, unavailable storage running in memory with a warning, post-hydration re-save from memory, migration from a version-1 fixture, newer-version refusal, and write failure.
- [ ] Manually verify reload persistence, devtools inspection of the envelope, corrupt-key recovery, and blocked/private storage behavior.

## Acceptance criteria

- [x] A fresh install starts from the legacy defaults and is fully usable.
- [x] Reloading restores `state`, `prefs`, `favDrinks`, and `flags` exactly, including drink order and timestamps.
- [x] The only domain-data key is `better-bac:data`, and its value is the versioned envelope with no UI/transient store state.
- [x] Future schema changes have a tested migration path, and data written by a newer schema is not overwritten.
- [x] An absent key is a normal first run. Corrupt data at startup blocks hydration until the user chooses to overwrite it with defaults (with an explicit data-loss warning) or stop; stopping leaves the stored value untouched. Unavailable storage runs in memory with a warning. After hydration, read/write failures recover by re-saving the in-memory state when possible; failures never crash the app or discard that state.
- [x] No code reads or writes legacy `Mojo.Depot` data.

## Verification

- Run the Vitest unit suite covering the cases above.
- In a browser: add drinks, change prefs and favorites, reload, and confirm the values; inspect `localStorage` and confirm the envelope shape and key.
- Replace the stored value with invalid JSON and reload; confirm the overwrite-or-stop prompt appears before any write. Choose stop and confirm the bad value is untouched; repeat, choose overwrite, and confirm defaults are persisted and the app starts. After hydration, simulate a storage read/write failure and confirm the app re-saves the in-memory state.
- Block storage or use a private window; confirm the app remains usable and reports that persistence is unavailable.
- Confirm the key does not collide with other project sites on the same GitHub Pages origin.