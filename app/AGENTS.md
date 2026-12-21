# better-bac app

`app/` is a new Vue 3 PWA.

## Historical references

- Keep app source, comments, tests, and docs focused on current behavior. Do not refer to the predecessor platform, its source tree, or historical implementation details.
- Describe behavior directly. For example: "Normalize profile values and return structured issues," not a reference to the old validator implementation.
- Do not add fixtures that encode predecessor behavior. Domain tests should use explicit, self-contained expectations.
- The `mojo` theme name is an intentional UI easter egg and may remain.
- General web-platform terms such as "legacy browser" are fine; they do not refer to the predecessor app.

## Runtime and time

- Use Node 26 via the repo `.nvmrc`. Node 24 does not expose the native Temporal API; do not add a Temporal polyfill or V8 flags to work around it.
- Domain time uses the injected `Clock` in `src/domain/clock.ts`, which returns `Temporal.Instant`. Convert persisted epoch milliseconds at the storage boundary; do not use `Date` or call `Temporal.Now` throughout the engine.
- Vitest fake timers can control `Temporal.Now` under Node 26. Use them for UI/store timer tests, but keep domain logic on injected clocks.

## Runtime input and validation

- Treat form and persisted values as `unknown` at runtime. `input type="number"` improves UX but is not validation.
- Coerce values with the `toNumber` helper in `src/domain/validation.ts`. Reject non-finite numbers (`NaN`, `Infinity`) and unsupported types rather than relying on JavaScript coercion.

## Component size and boundaries

- Keep components as small as possible, but no smaller. "Carve them at the joints": split at logical boundaries where a piece has a clear, self-contained responsibility.
- A large component that handles a single logical function should stay whole. Do not artificially break it up just to reduce its size.
- Look for opportunities to split large components when it can be done cleanly and the resulting boundaries make the code easier to understand. Avoid shallow fragments that scatter one responsibility across files.

## Comments and constants

- Give non-trivial modules a short top-level comment and add function comments when the name alone does not make the behavior obvious.
- Prefer named constants over magic numbers.
