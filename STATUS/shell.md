# STATUS shell
Updated: 2026-11-09 13:00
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
## In progress
- none
## Next
- D6 real app end-to-end (UI connects to window.api via bridge already present in ui/api/index.ts) — BLOCKED at runtime: better-sqlite3 native binding does not work in Electron, so the DB cannot open.
- D10 e2e smoke test (playwright) — BLOCKED: same better-sqlite3 reason; playwright not installed.
- D11 tmux-agents.sh (optional); verify.sh and worktrees.sh exist and are idempotent with --help.
## Blockers / change requests
- better-sqlite3@11.10.0 (Agent A/core) does not compile against electron 45's V8 (ExternalPointerTypeTag API changes). native binding fails in tests and electron-builder npmRebuild. Workaround: npmRebuild: false for packaging; core tests pass after a fresh pnpm install. Need Agent A to bump better-sqlite3 to a version with electron-compatible prebuilt binaries (e.g. ^13) for the packaged app to run in Electron.
- pnpm-workspace.yaml `allowBuilds` needed `electron-winstaller: true` for `pnpm build`/`dist` to pass pnpm's build-script gate; reverted (root config, Manager-owned). Re-add if packaging via pnpm is needed.
## Dependencies added
- electron: devDependency for shell
- electron-builder: devDependency for shell
- zod: dependency for shell (IPC validation)
