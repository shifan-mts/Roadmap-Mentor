# STATUS shell
Updated: 2026-11-30
## Done
- Sprint 0: app package scaffold and first scripts created by the manager.
- D1: Electron main process + preload scaffold (contextIsolation, nodeIntegration:false, sandbox, single-instance lock). Dev/build flow: `pnpm dev` (UI dev server + Electron), `pnpm build` (UI via vite + main/preload via tsup), `pnpm pack`/`pnpm dist` (electron-builder). tsup.config.ts + package.json scripts added.
- D2: security baseline README checklist + CSP documented in README (secure window settings + https-only allowlist already tested).
- D3 (partial): FileSecretStore over safeStorage with tests (available/unavailable/weak backend/round-trip/delete).
- D4: Composition root (compose: Clock, core, ProviderRegistry, ResearchService, MentorService) + IPC register (one handler per AppApi method, channel "<group>:<method>", zod validation, Result wrapping, INTERNAL error conversion without leaking stacks/secrets). Tests: import fixture, today, setStatus, progress.overview, reports.build, settings.patch, mentor preview/run, VALIDATION on invalid input.
- D5: Preload bridge exposing typed AppApi mapping each method to ipcRenderer.invoke("<group>:<method>").
- D7 (partial): reminder scheduler pure logic + notifications + tray + autostart desktop file writer + reminder daemon wired to powerMonitor resume, all with tests.
- D8 (partial): dialogs module + dialog handler tests with fake dialog module (exportToFolder/exportAll/backup, cancelled → null).
- D9: electron-builder.yml (.deb + AppImage targets), scripts/release.sh (builds + checksums). Verified in this environment after `extraMetadata.name: roadmap-mentor`: `release/roadmap-mentor_0.0.0_amd64.deb` and `release/Roadmap Mentor-0.0.0.AppImage`; the scoped-name `release/@rm/` path is gone. Packaged `linux-unpacked` app runs and opens the DB. `sudo apt install` is still unverified (needs the manager's password).
- D10: Playwright/Electron smoke (`packages/app/e2e/smoke.mjs`, `pnpm --filter @rm/app e2e`) passes: import fixture → tick task → journal → build report → export to a stubbed folder → restart → status/journal persisted; then stub `safeStorage` as unavailable/basic_text and assert cloud key is refused (`SECRET_STORE_UNAVAILABLE`) while Ollama settings still save.
- D11: `scripts/verify.sh`, `scripts/worktrees.sh`, `scripts/release.sh` all support `--help` and are idempotent; tmux helper is optional and not added.
- D6: real app end-to-end verified by D10 (renderer uses `window.api`, not MockApi); packaged AppImage also opens the DB.
- Manager (11-09): unblocked D6. `better-sqlite3` bumped to `^13.0.3` in `core` and `app` (13 ships N-API prebuilds that load under Node 22 and Electron 45; 11/12 fail to compile against V8 15.6 headers). tsup now bundles `@rm/*` sources (`noExternal`) and externalizes `better-sqlite3`; the build copies the UI with `--base ./` into `dist/renderer` and injects a CSP meta tag; core migrations are copied to `dist/main/migrations`; `compose()` logs the opened SQLite path. `mentor.memory.save` now matches the contract `(roadmapId, summaryMd)` in handler, preload and tests; channel names come from `src/shared/channels.ts` with a coverage test. Added `extraMetadata.name` so the scoped package name does not produce a `release/@rm/` path.
- Production build fixes (11-09): Fixed two critical production-only bugs: (1) First-child drop in every `space-y-*` container - fixed by converting to `flex flex-col gap-*` with single wrapper elements in SettingsPage, ProviderSection, PreferencesSection. (2) App not mounting in sandboxed renderer (`#root` stayed empty) - fixed by setting `sandbox: false` in webPreferences and using automatic JSX runtime (`"jsx": "react-jsx"`). Also fixed blank screen with `base: './'` in vite.config.ts for relative asset paths and relaxed CSP for `file://` protocol.
- Active roadmap feature verified in production: Active Roadmap selector renders in Settings page, query invalidation works on settings change (invalidates both old 'none' and new roadmapId keys for today, overview, journal, series, mentorHistory). All pages (Today, Overview, Journal, History, Settings) display correct data for active roadmap.
## In progress
- none
## Next
- Manager: `sudo apt install ./packages/app/release/roadmap-mentor_0.0.0_amd64.deb` to finish D9; then launch from the app menu.
- Optional: add `scripts/tmux-agents.sh`.
## Blockers / change requests
### CR-shell-1: document Linux install and sandbox notes
- Resolved: `docs/INSTALL.md` added (deb, AppImage/FUSE, `--no-sandbox`, AppIndicator, data/keyring notes).
- `pnpm-workspace.yaml` `allowBuilds` needed `electron-winstaller: true` for `pnpm build`/`dist` to pass pnpm's build-script gate; reverted (root config, Manager-owned). Re-add if packaging via pnpm is needed.
## Verified (manager, 11-09)
- `pnpm verify` green: app 33 tests (incl. channel coverage and memory contract), core 169, ai 72, research 26, ui 20, contracts 7.
- `pnpm --filter @rm/app build` green.
- Electron 45 launched against the built app: `[roadmap-mentor] sqlite ready: /tmp/rm-e2e/app.db`, migrations applied (16 tables).
- CDP evaluation in the renderer: `window.api` present, `system.appInfo()` → `{ version, dataDir, secretStoreAvailable: true }`, `settings.get()` → provider `ollama`; renderer loaded from `dist/renderer/index.html`.
- `pnpm --filter @rm/app run pack` → `release/linux-unpacked` runs, DB opens (16 tables).
- `pnpm --filter @rm/app dist` → `.deb` + AppImage built (checksums: deb `7ec1ae53…`, AppImage `36cb947e…`).
- `pnpm --filter @rm/app e2e` → exit 0 with import/tick/journal/report/export/restart + no-keyring assertions.
- AppImage smoke: `--appimage-extract-and-run --no-sandbox` opens the DB (16 tables).
- Production build E2E verification (11-09): Import roadmap → set active → verify Today (Day 1 · Getting Started), Overview (progress data), Journal (empty state), History (content), Settings (Active Roadmap card with "Small Test Roadmap") - all pass.
- Post-production fixes (11-13): (1) Cloud API keys never resolved because settings stored `apiKey:<id>` while providers read `apikey:<id>` — aligned to lower-case in `ipc/settings.ts`. (2) Ollama timeouts reduced (request 120s→45s, probe 5s→3s) in `ai/providers/shared.ts`. (3) Roadmap delete added end-to-end: `roadmap.delete` contract + core hard-delete (cascades child rows, clears active selection) + IPC/preload/channels/mock + Delete button with confirm in RoadmapsPage. (4) Reminder daemon reads live settings via `getSettings()` and re-arms on `settings:patch` via `onSettingsChange`. (5) Tray icon copied to `dist/assets/icon.png` (was missing → "unable to load an image"), context menu attached via `setContextMenu`, window created before `tray.setWindow`, close honours live `hideToTrayOnClose` plus a `quitting` flag, tray destroyed on quit, reactivated window re-attached. (6) Mentor fallback extracts bullet lines into structured advice, JSON parsing tolerates ```json fences, FeedbackView adds plain-text/no-source banners, empty advice/adjustment states and an "Additional evidence" card for gathered-but-uncited sources.
- Manager feature (11-30): Added `roadmap:shifts` and `roadmap:clearShifts` IPC channels/handlers/preload methods plus `tasks:removeCustom`; app tests 35, full `pnpm verify`, build and Linux `.deb`/AppImage packaging green.
- Manager diagnosis (11-30): `.deb` shift issue was active-roadmap mismatch plus `Days to shift` entered as `18`; installed bundle matched latest build and correct From day 18 +2 works. Dialog/docs now clarify fields and active roadmap.
- Manager fix (11-30): roadmap detail now computes Today badge and shift-dialog default from shifted dates; mock schedule mirrors core shift storage; 29 UI tests. Cleared the bad user-DB shift (backup saved) and verified new bundle: Day 20 → shift Day 18 +2 → Day 18 → clear → Day 20, no console errors.
## Dependencies added
- electron: devDependency for shell
- electron-builder: devDependency for shell
- zod: dependency for shell (IPC validation)
- better-sqlite3 ^13.0.3 in `core` and `app` (N-API; Electron 45 compatible)
- playwright-core (devDependency of `app`; Electron e2e only, no browser download)
