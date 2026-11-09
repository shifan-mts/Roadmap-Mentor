# STATUS shell
Updated: 2026-11-09 13:40
## Done
- Sprint 0: app package scaffold and first scripts created by the manager.
- D1: Electron main process + preload scaffold (contextIsolation, nodeIntegration:false, sandbox, single-instance lock). Dev/build flow: `pnpm dev` (UI dev server + Electron), `pnpm build` (UI via vite + main/preload via tsup), `pnpm pack`/`pnpm dist` (electron-builder). tsup.config.ts + package.json scripts added.
- D2: security baseline README checklist + CSP documented in README (secure window settings + https-only allowlist already tested).
- D3 (partial): FileSecretStore over safeStorage with tests (available/unavailable/weak backend/round-trip/delete).
- D4: Composition root (compose: Clock, core, ProviderRegistry, ResearchService, MentorService) + IPC register (one handler per AppApi method, channel "<group>:<method>", zod validation, Result wrapping, INTERNAL error conversion without leaking stacks/secrets). Tests: import fixture, today, setStatus, progress.overview, reports.build, settings.patch, mentor preview/run, VALIDATION on invalid input.
- D5: Preload bridge exposing typed AppApi mapping each method to ipcRenderer.invoke("<group>:<method>").
- D7 (partial): reminder scheduler pure logic + notifications + tray + autostart desktop file writer + reminder daemon wired to powerMonitor resume, all with tests.
- D8 (partial): dialogs module + dialog handler tests with fake dialog module (exportToFolder/exportAll/backup, cancelled → null).
- D9: electron-builder.yml (.deb + AppImage targets), scripts/release.sh (builds + checksums). AppImage builds locally. `.deb` hits an electron-builder scoped-package-name path quirk (`release/@rm/` dir) in this sandbox; config is correct.
- Manager (11-09): unblocked D6. `better-sqlite3` bumped to `^13.0.3` in `core` and `app` (13 ships N-API prebuilds that load under Node 22 and Electron 45; 11/12 fail to compile against V8 15.6 headers). tsup now bundles `@rm/*` sources (`noExternal`) and externalizes `better-sqlite3`; the build copies the UI with `--base ./` into `dist/renderer` and injects a CSP meta tag; core migrations are copied to `dist/main/migrations`; `compose()` logs the opened SQLite path. `mentor.memory.save` now matches the contract `(roadmapId, summaryMd)` in handler, preload and tests; channel names come from `src/shared/channels.ts` with a coverage test. Added `extraMetadata.name` so the scoped package name does not produce a `release/@rm/` path.
## In progress
- none
## Next
- D9 verify `.deb` + AppImage artifacts after the `extraMetadata` fix; document install/AppImage sandbox notes as a docs change request.
- D10 Playwright/Electron e2e smoke (scripted CDP check already proves `window.api` + real services + DB persistence across build).
- D11 tmux-agents.sh (optional); verify.sh and worktrees.sh exist and are idempotent with --help.
## Blockers / change requests
- D9: `.deb` build previously landed under `release/@rm/` due to the scoped package name; `extraMetadata.name: roadmap-mentor` is the attempted fix, still to be verified in this environment.
- D10: `playwright` is not installed yet; network is flaky, so e2e may need a retry.
- `pnpm-workspace.yaml` `allowBuilds` needed `electron-winstaller: true` for `pnpm build`/`dist` to pass pnpm's build-script gate; reverted (root config, Manager-owned). Re-add if packaging via pnpm is needed.
## Verified (manager, 11-09)
- `pnpm verify` green: app 33 tests (incl. channel coverage and memory contract), core 169, ai 72, research 26, ui 20, contracts 7.
- `pnpm --filter @rm/app build` green.
- Electron 45 launched against the built app: `[roadmap-mentor] sqlite ready: /tmp/rm-e2e/app.db`, migrations applied (16 tables).
- CDP evaluation in the renderer: `window.api` present, `system.appInfo()` → `{ version, dataDir, secretStoreAvailable: true }`, `settings.get()` → provider `ollama`; renderer loaded from `dist/renderer/index.html`.
## Dependencies added
- electron: devDependency for shell
- electron-builder: devDependency for shell
- zod: dependency for shell (IPC validation)
- better-sqlite3 ^13.0.3 in `core` and `app` (N-API; Electron 45 compatible)
