# @rm/ui

React interface for Roadmap Mentor. It talks to the backend only through the
typed `AppApi` from `@rm/contracts`, and falls back to an in-memory `MockApi`
when `window.api` (the Electron preload bridge) is absent.

## Public API

- `App` — providers, hash router and the seven pages
- `ThemeProvider`, `useTheme` — light/dark/system theme
- `UI_PACKAGE`

## Test

`pnpm --filter @rm/ui test` (Vitest + Testing Library, no network)
