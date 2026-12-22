# Edit a drink in place

## Intent

Let the user correct a logged drink's name, A.B.V., volume, units, or time without deleting and re-adding it. BAC, time estimates, the graph, and alarms should then reflect the correction.

## Context

- `DrinkHistoryList.vue` already shows a disabled **Edit** menu item, and `router/index.ts` has a comment reserving a route.
- `DrinkForm.vue` is reusable, but it always starts at the current time and has no date. `resolvePastTime` places any edited time within the past 24 hours, which would move older drinks to the wrong day.
- Drinks have no ID, and timestamps can collide because edited times have minute precision. The list index identifies a drink instead, as it does for deletion.
- `insertDrink` places a drink after others with the same timestamp, so removing and re-inserting an unchanged drink could reorder it.
- `useBacAlarms` watches drink fields, so it reschedules without changes.
- `useBacRefresh` prunes history when the main screen mounts. A drink moved past the retention limit is removed under that existing rule.

## Scope

### In scope

- Editing any drink in history, including those out of the user's system
- A date field, shown only when editing
- User manual updates

### Out of scope

- Changing saved drinks (favorites) when a history entry is edited
- Undo after saving
- Adding drink IDs or changing the persisted schema
- Adding a date field to the add-drink form

## Implementation plan

- [ ] **Engine:** add `updateDrink(state, prefs, index, draft, clock)` to `engine.ts`.
  - Ignore invalid indices.
  - Recompute `origBac` from the current preferences.
  - Keep the list position if the time is unchanged; otherwise remove and re-insert the drink in order.
  - Run `recalculate` and `updateStatus`.
- [ ] **Store:** add `updateDrinkAt(index, draft, clock)`, using one `$patch` and leaving `favDrinks` alone.
- [ ] **Time handling:** add a helper to `drinkTime.ts` that resolves a local date and time to an instant and rejects future values.
- [ ] **Form:** accept an optional `time` in `DrinkFormValues`. When present:
  - Pre-fill date and time, and show the date field.
  - Keep the original millisecond timestamp unless the date or time is edited.
  - Validate the date and time, and focus the first invalid field.
  - Omit the "Yesterday" hint.
- [ ] **View and route:** add `EditDrinkView.vue` at `/drinks/:index(\d+)/edit`, named `drink-edit`.
  - Use the heading "Edit drink" and submit label "Save".
  - Return with `navigateBack` on save, cancel, or Back.
  - Redirect home if the index does not exist.
- [ ] **Entry point:** enable **Edit**, emit `edit` with the index, and navigate from `MainView.vue`.
- [ ] **Manual:** describe Edit in `MainScreenTopic.vue`, and point to it from "Have another" in `AddingADrinkTopic.vue`.
- [ ] **Tests:** cover the cases below, replace the two assertions in `CustomDrinkView.test.ts` that Edit is disabled, and add the route to `App.a11y.test.ts`.

## Acceptance criteria

- [ ] Edit opens a form pre-filled with the drink's name, A.B.V., volume, units, date, and time.
- [ ] Saving updates that entry, leaves the drink count unchanged, and persists after a reload.
- [ ] Current BAC and all affected drinks match a history originally logged with the corrected values.
- [ ] Changing the time re-sorts the list. Leaving it unchanged preserves the exact timestamp and position, even among drinks with equal timestamps.
- [ ] A drink more than 24 hours old keeps its date unless the user changes it.
- [ ] Invalid values and future times show an error and save nothing.
- [ ] Cancel and Back change nothing.
- [ ] Editing does not change favorites or their usage counts.
- [ ] An edit URL with a nonexistent index redirects home.
- [ ] Adding a drink and **Add again** behave as before.

## Verification

- From `app/`: `npm run test:unit`, `npm run type-check`, `npm run lint`, `npm run format:check`, and `npm run build-only`
- Engine tests: changed serving, reordering, equal timestamps, invalid index
- Component and view tests: pre-fill, save, cancel, validation, old drinks, missing index
- Manual check in Firefox on desktop and Android: edit an active drink and an old one, move a drink across midnight, and confirm the graph updates
