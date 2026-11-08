# Agent D: Desktop Shell, Integration and Release (Kilo Code CLI)

**Id:** `shell` · **Branch/worktree:** `agent/shell` · **Tool:** Kilo Code CLI (free for individual use, "Auto Free" model routing)

## Mission

Build `packages/app`: the Electron main process, secure preload bridge, composition root that wires `core` + `ai` + `research`, native Linux integration (tray, notifications, autostart, dialogs), packaging to `.deb` and AppImage, and the end-to-end smoke test. You are the integrator: when your work is done the app starts, the UI talks to real services, and the daily loop works.

## You own

- `packages/app/**`
- `scripts/**` (verify, worktrees, release)
- `e2e/**`
- `STATUS/shell.md`

You never edit `core`, `ai`, `research`, `ui` or `contracts`. When something in them blocks you, write a change request in your STATUS file and use a thin adapter in `app` meanwhile.

## Read first

`AGENTS.md` → `docs/02_CONTRACTS.md` (all, especially 7 SecretStore, 9 Settings, 10 AppApi, 11 dependency rules) → `docs/01_FULL_REPORT.md` sections 10 and 12.

## Manager note — 2026-11-08

- Core is complete and merged into `main` (`b3ed863`); `createCore` and all repositories are
  available. AI, UI and research branches are still unmerged, so keep thin adapters/mocks until
  the manager says they are integrated.
- Your worktree is clean; no uncommitted-work risk. Continue D1 then D2, one commit per task,
  and update `STATUS/shell.md` before stopping.
- Prioritise D4 (composition root + IPC using `createCore`) and D5 (preload `AppApi`) once D1/D2
  are green; they unblock real end-to-end work. Commit and update STATUS after every task.

## Tool note (Kilo)

Kilo's "Auto Free" mode (`kilo-auto/free` in the model picker) routes to whichever hosted models are currently free. The free list changes, so check `/models` at the start of each session. If quality drops or a limit appears: commit, update STATUS, stop. You can also point Kilo at a local Ollama model as a fallback.

## Package layout

```
packages/app/src/
  main/index.ts            app lifecycle, single-instance lock, window
  main/composition.ts      the ONLY place that creates core, ai, research, secret store
  main/ipc/                one file per AppApi group + register.ts (channel "group:method")
  main/secrets.ts          SecretStore over Electron safeStorage
  main/reminders/          scheduler.ts, notifications.ts, tray.ts, autostart.ts
  main/dialogs.ts          file and folder pickers
  preload/index.ts         contextBridge exposes window.api (typed AppApi)
electron-builder.yml, build/ (icons, .desktop template)
```

## Tasks (do in order, one commit each)

### D1. Scaffold and dev flow
Electron main + preload build (esbuild/tsup or electron-vite, your choice, keep it small). `pnpm dev` runs the UI dev server and opens Electron against it; `pnpm build` produces production output that loads the built UI via `file://` with hash routing. Verify `better-sqlite3` loads inside Electron (rebuild for Electron's ABI using `electron-builder install-app-deps` or the equivalent).
**Accept:** `pnpm dev` opens a window showing the UI (even if still on MockApi); `pnpm build` works; a startup log proves `better-sqlite3` opened a database in the user data dir.

### D2. Security baseline
`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP (no remote scripts), block `will-navigate` and `setWindowOpenHandler` (deny), `system.openExternal` only for `https:` URLs, single-instance lock, no remote content, no telemetry.
**Accept:** unit tests for the URL allowlist; a short checklist in `packages/app/README.md` showing each setting and where it is configured.

### D3. Secret store
`SecretStore` over `safeStorage`. Before storing, check `safeStorage.isEncryptionAvailable()` and, on Linux, `getSelectedStorageBackend()`: if the backend is the weak/plaintext one (`basic_text`) or unavailable, `available()` returns `false` and `set` refuses. Persist only ciphertext in a file under the user data dir. Keys never appear in logs.
**Accept:** tests with a fake `safeStorage` for: available, unavailable, weak backend, round trip, delete.

### D4. Composition root and IPC
`composition.ts` builds `Clock`, `createCore({dbPath, clock})`, `ProviderRegistry`, `ResearchService`, `MentorService`. `ipc/register.ts` registers one handler per `AppApi` method with the channel name `"<group>:<method>"`. Every handler: validates inputs with zod, calls the service, returns `Result`, and converts thrown errors to `{ ok: false, error: { code: 'INTERNAL', ... } }` without leaking stack traces or secrets. Reports/mentor/settings handlers that need dialogs call `dialogs.ts`.
**Accept:** a test harness invokes handlers directly with an in-memory core and fake providers: import a fixture, `today`, `setStatus`, `progress.overview`, `reports.build`, `settings.patch` all return correct `Result`s; a handler given invalid input returns `VALIDATION`.

### D5. Preload bridge
`window.api` implements the exact `AppApi` type by mapping each method to `ipcRenderer.invoke("<group>:<method>", ...args)`. Generate it from a single channel list so names cannot drift. Expose nothing else.
**Accept:** a type-level test (compile) that `window.api` is assignable to `AppApi`; a runtime test that every `AppApi` method has a registered handler (iterate the channel list).

### D6. Real app end to end
Load the built UI, confirm it detects `window.api` and uses the real services. Fix integration bugs by writing change requests for other packages (do not edit them).
**Accept:** manual and scripted check: import `fixtures/roadmaps/valid-small.md`, tick tasks, journal a task, view overview charts, build and export a report, restart the app, data persists. Record results in STATUS.

### D7. Reminders, tray, autostart
- `scheduler.ts`: pure logic that computes the next fire time from `AppSettings.reminder` and `Clock`, fires **once per day per slot**, recalculates after suspend/resume (`powerMonitor`).
- `notifications.ts`: morning notification with today's plan (title count and first tasks from `tasks.today`), optional evening nudge listing unfinished tasks. Clicking focuses the window on the Today page.
- `tray.ts`: tray icon with menu (Open, Today's tasks count, Quit). When `hideToTrayOnClose` is on, closing the window **destroys the window and its renderer** (do not just hide it) so only the small main process stays resident; the window is recreated on demand from the tray or a notification click. This keeps idle RAM low.
- `autostart.ts`: writes or removes `~/.config/autostart/roadmap-mentor.desktop` according to `autostart`.
**Accept:** scheduler unit tests with a fake clock (before time, after time, already fired, resume after sleep, setting changed); autostart file test in a temp home dir.

### D8. System dialogs and files
`pickMarkdownFile`, export folder picker, backup save dialog, `revealInFolder`. Cancelled dialogs return `ok: true, data: null`.
**Accept:** handlers tested with a fake dialog module.

### D9. Packaging
`electron-builder.yml` producing `.deb` and AppImage. App id, name, category, icon, `.desktop` entry. Rebuild native modules. `scripts/release.sh` builds both and prints checksums.
- Write down in `docs/INSTALL.md` **(send as a change request, manager owns docs)** what you learned about: AppImage needing `libfuse2` (`libfuse2t64` on Ubuntu 24.04), the sandbox restriction on newer Ubuntu releases and the `--no-sandbox` workaround for AppImage, and the tray/AppIndicator requirement.
**Accept:** `.deb` installs on the manager's machine (`sudo apt install ./file.deb`), launches from the app menu, sandbox works; AppImage behaviour documented with the real result.

### D10. E2E smoke test
Playwright with Electron: launch with a temp user data dir, import the fixture, tick a task, save a log, build and export a report to a temp folder, close, relaunch, assert persistence. Also: simulate "no keyring" and assert cloud keys are refused while Ollama settings still save.
**Accept:** `pnpm e2e` passes locally; runtime under a few minutes.

### D11. Scripts
`scripts/verify.sh` (`pnpm -r typecheck && pnpm -r lint && pnpm -r test`), `scripts/worktrees.sh` (creates the four worktrees and branches), `scripts/tmux-agents.sh` (optional: opens one tmux pane per worktree).
The manager provides first versions in Sprint 0; you make them robust.
**Accept:** scripts are idempotent and documented with `--help`.

## Kickoff prompt

```text
You are Agent D (id: shell) for the Roadmap Mentor project. Read AGENTS.md, docs/02_CONTRACTS.md and agents/AGENT_D_KILO_shell-release.md, then STATUS/shell.md. You may only edit packages/app/**, scripts/**, e2e/** and STATUS/shell.md. Wire core, ai and research only through their public APIs and the contracts. Security rules in the brief are mandatory. Continue with the first unfinished task. When a task meets its acceptance criteria, run pnpm verify, commit, update STATUS/shell.md, then continue with the next task. Stop when all tasks are done, when you hit a usage limit, or when blocked twice on the same problem (write the blocker into STATUS).
```

## Done when

D1 to D11 accepted, `pnpm verify` and `pnpm e2e` green, the `.deb` installs and runs the daily loop, and STATUS lists what the manager must document in `docs/INSTALL.md`.
