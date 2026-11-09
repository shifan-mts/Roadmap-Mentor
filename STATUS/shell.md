# STATUS shell
Updated: 2026-11-08 10:20
## Done
- Sprint 0: app package scaffold and first scripts created by the manager.
- D1 (partial): Electron main process + preload scaffold (contextIsolation, nodeIntegration:false, sandbox, single-instance lock).
- D2 (partial): https-only external URL allowlist with unit tests; secure window settings configured in main process.
- D3 (partial): FileSecretStore over safeStorage with tests (available/unavailable/weak backend/round-trip/delete).
- D4: Composition root (compose: Clock, core, ProviderRegistry, ResearchService, MentorService) + IPC register (one handler per AppApi method, channel "<group>:<method>", zod validation, Result wrapping, INTERNAL error conversion) with tests covering import fixture, today, setStatus, progress.overview, reports.build, settings.patch, mentor preview/run, and VALIDATION on invalid input.
- D5: Preload bridge exposing typed AppApi mapping each method to ipcRenderer.invoke("<group>:<method>").
- D7 (partial): reminder scheduler pure logic + autostart desktop file writer with tests.
- D8 (partial): dialogs module (pickMarkdownFile, pickFolder, saveFile, revealInFolder).
## In progress
- none
## Next
- D1 dev flow + build (electron-vite/tsup, pnpm dev/build), better-sqlite3 rebuild
- D2 security checklist in README + CSP
- D6 real app end-to-end (UI connects to window.api)
- D7 notifications + tray + powerMonitor resume
- D8 dialog handler tests with fake dialog module
- D9 packaging (.deb + AppImage, electron-builder.yml, scripts/release.sh)
- D10 e2e smoke test (playwright)
- D11 harden scripts (verify.sh, worktrees.sh, tmux-agents.sh)
## Blockers / change requests
- none
## Dependencies added
- electron: devDependency for shell
- zod: devDependency for IPC validation
