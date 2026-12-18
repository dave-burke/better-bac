---
name: Unit Tests
description: Write and organize Vitest unit and component tests with Vue Testing Library. Use when adding, updating, or reviewing tests.
---

# Unit tests

Write tests that are easy to read and that give confidence the app works for users. Prefer a few clear tests over exhaustive coverage.

## Files and layout

- Use Vitest with `describe` and `test`.
- Name test files `*.test.ts`, never `*.spec.ts` (for example, `DrinkForm.test.ts`).
- Co-locate tests with their source: `src/utils.ts` beside `src/utils.test.ts`, and `src/components/DrinkForm.vue` beside `src/components/DrinkForm.test.ts`.
- Test plain TypeScript domain and utility modules directly. Use Vue Testing Library (`@testing-library/vue`) for Vue components.

## User-centric tests

Write component tests in the spirit of Testing Library: render the component, interact with it the way a user would, and assert what the user can observe.

- Query by accessible role, label, placeholder, or visible text. Prefer `screen.getByRole(...)`.
- Use `user-event` for clicks, typing, keyboard interaction, and other user actions.
- Assert visible output, accessible state, and emitted behavior that a user or caller can observe.
- Avoid implementation details: component internals, `wrapper.vm`, private state, CSS/class selectors, and exact DOM structure. Do not assert that an internal method was called; assert the resulting behavior.
- Keep tests independent and deterministic. Avoid shared mutable state between tests.

## Given/when/then

Label the three phases of every test with `// given`, `// when`, and `// then` comments:

- `// given` — set up inputs, state, and preconditions.
- `// when` — perform the action under test.
- `// then` — assert the observable result.

Keep each phase small. If the `// when` phase needs several repeated interactions, move the mechanics into a helper (see below) so the test still reads clearly.

## Structure

- Use one top-level `describe` per module, named after the module. It encapsulates all tests for that module.
- Use nested `describe` blocks to group multiple tests of the same function or component behavior.
- Use `test` for individual cases, and name each test after the expected behavior.
- A function with only one test may live directly under the module `describe`.

```ts
describe('drink-utils', () => {
  describe('formatDrink', () => {
    test('formats a drink with a metric volume', () => {
      // given
      const drink = { name: 'Beer', volume: 355 }

      // when
      const result = formatDrink(drink, 'metric')

      // then
      expect(result).toBe('Beer, 355 ml')
    })

    test('falls back to the default volume when none is provided', () => {
      // given
      const drink = { name: 'Beer' }

      // when
      const result = formatDrink(drink, 'metric')

      // then
      expect(result).toBe('Beer, 355 ml')
    })
  })
})
```

## Repeated interactions

When several tests repeat the same complex interaction, encapsulate it in a small helper local to the test file. Prefer a `setup()` function that returns a `harness` object, including `user` from `userEvent.setup()`, and destructure the helpers each test needs.

```ts
function setup() {
  const user = userEvent.setup()
  render(DrinkForm)

  const harness = {
    user,
    async fillForm({ name, volume }: DrinkInput) {
      await user.type(screen.getByLabelText('Name'), name)
      await user.type(screen.getByLabelText('Volume'), String(volume))
    },
    async submit() {
      await user.click(screen.getByRole('button', { name: 'Save' }))
    },
  }

  return harness
}

test('saves a drink', async () => {
  // given
  const { fillForm, submit } = setup()

  // when
  await fillForm({ name: 'Beer', volume: 355 })
  await submit()

  // then
  expect(screen.getByText('Beer')).toBeInTheDocument()
})
```

- Call the object `harness` if it needs a name.
- Keep helpers in the same test file. Extract a shared test utility only when multiple test files genuinely need it.
- Do not hide the behavior under test inside a helper. Helpers should remove repetitive mechanics, not obscure the given/when/then.

## Coverage

- Aim for roughly 60–80% coverage, not 100%.
- Cover the happy path and important edge cases (empty input, boundaries, invalid data, error states), then stop.
- Do not add tests for trivial getters, framework behavior, or every possible permutation.
- Keep tests short and readable. If a test needs extensive setup or many assertions, split it or simplify the design.
