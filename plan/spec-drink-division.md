# Improve drink division

## Intent

Make it obvious at a glance which drinks still count toward the current BAC. Remove "Being processed", which adds clutter and implies the body processes drinks one at a time.

## Context

- The legacy main scene used Mojo's `palm-divider labeled`: a bold blue uppercase label set into a thick blue rule. See `mojo/screencaptures/betterbac_2010-23-12_185325.png`.
- `DrinkHistoryList.vue` uses a plain `v-list-subheader`, which blends into the rows.
- `divideHistory` returns three statuses. "Being processed" means `0 < bac < origBac`, a result of the engine deducting BAC from the oldest drink first.
- Drinks are stored newest first, so active drinks always precede finished ones.

## Scope

### In scope

- Two groups: "In your system" (`bac > 0`) and "Out of your system" (`bac === 0`)
- A prominent labeled divider above each non-empty group
- Muted text for finished drinks
- Manual copy explaining the oldest-first simplification

### Out of scope

- BAC calculations, decay order, and stored data
- A per-drink progress or queue indicator
- Changes to "Time left in your system"
- The webOS app

## Implementation plan

- [ ] Remove "Being processed" from `HistoryStatus` and `divideHistory`; update domain tests
- [ ] Render each group as a heading and its own labeled list, preserving original drink indexes for deletion
- [ ] Style the headings as bold, theme-colored labels set into a thick rule
- [ ] Mute finished drinks' text without dimming their action buttons
- [ ] Update `MainScreenTopic.vue` to explain that oldest-first is a simplification, not how the body works
- [ ] Update main view tests, including deletion from the second group

## Acceptance criteria

- [ ] "Being processed" no longer appears in the app
- [ ] A partly processed drink appears under "In your system" with its time left
- [ ] The boundary is easy to spot in light and dark themes at phone width
- [ ] Empty groups have no divider
- [ ] Group membership is conveyed by text, not only color
- [ ] Divider labels and muted text meet WCAG AA contrast
- [ ] Add again, Delete, and Undo work in both groups

## Verification

- In `app/`: `npm run test:unit`, `npm run lint`, `npm run type-check`, `npm run format:check`, `npm run build`
- Manually check active-only, finished-only, and mixed lists in both themes at phone and desktop widths
- Confirm a drink moves between groups when its BAC reaches zero
