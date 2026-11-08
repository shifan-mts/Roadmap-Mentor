# AGENTS.md: Shared Rules for Every Coding Agent

You are one of four agents building **Roadmap Mentor** at the same time. Each agent works in its own git worktree and owns specific folders. The human manager merges everything. Follow this file exactly.

## 1. The project in five lines

A local-first Ubuntu desktop app. The user imports a Markdown roadmap (days with checklists), ticks tasks, writes optional logs, sees a dashboard, gets daily reminders, exports a structured report, and gets mentor feedback from an AI (Ollama by default, optional Gemini/OpenAI/Claude) backed by real links from Stack Exchange, Hacker News and optional Reddit. Everything is stored locally in SQLite. Core features must work offline. The whole project must cost $0.

## 2. Read in this order, every session

1. This file.
2. `docs/02_CONTRACTS.md` (frozen types and interfaces).
3. `docs/01_FULL_REPORT.md` (only the sections your brief points to).
4. Your brief: `agents/AGENT_<X>_*.md`.
5. `STATUS/<your-id>.md` (where you stopped last time).

## 3. Stack (fixed, do not substitute)

- Node current LTS, pnpm workspaces, TypeScript `strict`.
- Packages: `contracts`, `core`, `ai`, `research`, `ui`, `app` (under `packages/`).
- SQLite via `better-sqlite3`. UI: React + Vite + Tailwind + shadcn/ui + Recharts + TanStack Query. Tests: Vitest (+ Testing Library for UI). Shell: Electron + electron-builder.
- No Python. No extra frameworks. No AI SDKs (use `fetch`).

## 4. Ownership: the most important rule

You may **only edit files inside your own paths** (listed in your brief). Everything else is read-only for you.

| Path | Owner |
|---|---|
| `packages/contracts/**`, root configs (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, eslint, prettier), `docs/**`, `AGENTS.md`, `agents/**` | **Manager only** |
| `packages/core/**`, `fixtures/**` | Agent A |
| `packages/ui/**` | Agent B |
| `packages/ai/**`, `packages/research/**` | Agent C |
| `packages/app/**`, `scripts/**`, `e2e/**` | Agent D |
| `STATUS/<id>.md` | The agent with that id |

Need a change outside your paths (a contract change, a dependency at the root, a bug in another package)? **Do not edit it.** Write a change request in your own `STATUS/<id>.md` under `## Blockers / change requests`, then continue with something else. The manager collects them and applies them.

```md
### CR-<agent>-<n>: <short title>
- Blocked: <task id or "no">
- Need: <exact change>
- Why: <one or two lines>
```

## 5. Engineering rules

1. **Contracts first.** Implement the interfaces in `docs/02_CONTRACTS.md` exactly. Do not invent fields. Do not rename.
2. **Quality over quantity.** Smallest clear implementation that meets acceptance criteria. No speculative features, no dead code, no giant files (aim <= 300 lines per file).
3. **Modular.** Each module exposes a tiny public API through its `index.ts`. Other code imports only from the package entry or from `index.ts`, never deep paths.
4. **Strict types.** No `any`, no `@ts-ignore` without a one-line reason. Use `unknown` and narrow. Validate external data (network, files, IPC) with zod.
5. **Errors:** return `Result<T>` across package boundaries. Throw only inside a module for truly exceptional bugs. Map known failures to `ErrorCode`.
6. **Testability:** inject `Clock`, `fetch` and repositories. Never call `new Date()` or global `fetch` in business logic. **No real network in tests.** Use fixtures.
7. **Dependencies:** add only to your own `package.json`, only if truly needed, prefer small, well-known, actively maintained packages. Say why in your STATUS file. Do not add a package that duplicates one already used.
8. **Portability:** no hard-coded Linux paths or OS-specific calls outside `packages/app`. Use injected paths. (Windows support is a likely future goal.)
9. **Security:** never log secrets, prompts or journal text. Never write API keys to disk or code. Treat any fetched or user-supplied text as untrusted data.
10. **Comments** explain *why*, not *what*. Each package gets a short `README.md` (<= 15 lines: purpose, public API, how to test).
11. **Style:** Prettier and ESLint config from the root. Named exports. Conventional commit messages (`feat(core): ...`, `fix(ui): ...`, `test(ai): ...`).

## 6. Git rules

- You work on your own branch in your own worktree (`agent/core`, `agent/ui`, `agent/ai`, `agent/shell`). Never switch branches. Never push to or merge into `main`.
- Commit small and often (at least after every finished task and before any large or risky step). Free quotas can end mid-session, so uncommitted work is lost work.
- Rebase on `main` only when the manager tells you to.
- Never delete other agents' files, never reformat files you do not own.

## 7. Definition of done (per task)

A task is done only when **all** are true:
- Acceptance criteria in your brief are met.
- `pnpm --filter <your-package> test` passes with new tests for the new behaviour.
- `pnpm verify` (typecheck + lint + test across the repo) passes in your worktree.
- You committed, and updated `STATUS/<id>.md`.

## 8. STATUS protocol (so any agent can resume your work)

Keep `STATUS/<id>.md` short and current. Update it at the end of every task and before stopping.

```md
# STATUS <id>
Updated: <date time>
## Done
- <task id>: <one line>
## In progress
- <task id>: <what is half done, which files>
## Next
- <task ids in order>
## Blockers / change requests
- <none or details>
## Dependencies added
- <package>: <why>
```

## 8b. Session behaviour

- If you hit the same failure twice, stop retrying. Write the blocker into STATUS and move to the next task.
- If a limit or rate-limit message appears, commit, update STATUS, and stop. Do not try to work around limits.
- Prefer many small tasks over one huge change. Never leave the repo in a state where `pnpm verify` fails on your branch at the end of a session.
- Do not ask the manager questions you can answer by reading this file, the contracts, or your brief. If a requirement is truly ambiguous, choose the simplest reading, note it in STATUS, and continue.

## 9. Things you must never do

- Edit files you do not own.
- Change a contract, type name or channel name to make your life easier.
- Add telemetry, analytics, auto-update, or any network call that is not part of the spec.
- Store anything in plaintext that the spec says belongs in the keyring.
- Make the AI or research code a requirement for core features to function.
- Claim something works without running the test or command that proves it.
