# @rm/ui

React interface. Talks to the backend only through the typed `AppApi` from
`@rm/contracts`, with a `MockApi` fallback when `window.api` is absent.

## Public API

- App shell and pages (implemented in Sprint 1).

## Test

`pnpm --filter @rm/ui test`
