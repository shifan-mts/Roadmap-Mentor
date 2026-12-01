# @rm/app

Electron main process, secure preload bridge, composition root, Linux desktop
integration, packaging and the end-to-end smoke test.

## Public API

- The shell wires `@rm/core`, `@rm/ai`, `@rm/research` together through their
  public APIs and exposes them to the renderer over a typed IPC bridge
  (`window.api: AppApi`). 

## Test

`pnpm --filter @rm/app test`

## Dev / build

- `pnpm dev` — builds the main process, starts the UI dev server, opens
  Electron against `http://localhost:5173`.
- `pnpm build` — builds the UI (vite) and the main/preload processes (tsup)
  into `dist/`. Production loads the renderer via `file://` with hash routing.
- `pnpm pack` / `pnpm dist` — electron-builder output (`.deb` + AppImage).

## Security baseline

The following settings are enforced in `packages/app/src/main/index.ts` and the
preload bridge, and verified by unit tests:

| Setting                        | Where configured                                                |
| ------------------------------ | --------------------------------------------------------------- |
| `contextIsolation: true`       | `src/main/index.ts` BrowserWindow webPreferences                |
| `nodeIntegration: false`       | `src/main/index.ts` BrowserWindow webPreferences                |
| `sandbox: true`                | `src/main/index.ts` BrowserWindow webPreferences                |
| No remote scripts / strict CSP | renderer has no remote content; preload is local file           |
| `setWindowOpenHandler` → deny  | `src/main/index.ts`                                             |
| `will-navigate` blocked        | `src/main/index.ts`                                             |
| `openExternal` https-only      | `src/main/security.ts` + `src/main/ipc/system.ts` (unit-tested) |
| Single-instance lock           | `src/main/index.ts` (`app.requestSingleInstanceLock`)           |
| No telemetry                   | none                                                            |
| Secrets never plaintext        | `src/main/secrets.ts` (refuses when keyring unavailable/weak)   |

## Packaging

`electron-builder.yml` targets `.deb` and `AppImage` for Linux. Run
`scripts/release.sh` to build and print SHA-256 checksums.
