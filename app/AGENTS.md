# better-bac app

`app/` is a new Vue 3 PWA. Write it as a standalone application, not as a port.

## Legacy references

- Do not refer to the old webOS/Mojo app, `mojo/`, or "legacy behavior" in app source, comments, tests, or docs. Once `mojo/` is removed, those references will have no meaning.
- Describe behavior directly. For example: "Normalize profile values and return structured issues," not "Port of Validator.validatePrefs."
- The temporary `src/domain/fixtures/legacy-parity.json` and the tests that consume it may mention legacy behavior until the fixture is removed (tracked in `plan/overview.md`). Do not add new legacy fixtures or references.
- The `mojo` theme name is an intentional UI easter egg and may remain.
- General web-platform terms such as "legacy browser" are fine; they do not refer to the old app.
