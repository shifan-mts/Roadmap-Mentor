# Agent B: UI (Freebuff + GLM)

**Id:** `ui` · **Branch/worktree:** `agent/ui` · **Tool:** Freebuff CLI (free, ad-supported)

## Mission

Build `packages/ui`: the React interface. Minimal, clean, pleasant, one page per feature. It talks to the backend **only** through the typed `AppApi` from `packages/contracts`. Until the real Electron bridge exists, it runs on a `MockApi` with realistic fake data, so you never wait for anyone.

## You own

- `packages/ui/**`
- `STATUS/ui.md`

Never edit other packages. The UI must not import `core`, `ai`, `research` or `electron`. No business logic in components (no progress math, no schedule math, no report building: ask the API).

## Read first

`AGENTS.md` → `docs/02_CONTRACTS.md` (all of sections 1 to 10, especially 10) → `docs/01_FULL_REPORT.md` section 11.

## Manager note — 2026-11-08 (read before B8/B9)

- **Immediate risk: uncommitted B8 work.** These files are untracked in `agent/ui`:
  `packages/ui/src/components/settings/{DataSection,PreferencesSection,ProviderSection}.tsx`,
  `packages/ui/src/components/ui/select.tsx`, `packages/ui/src/components/ui/toggle.tsx`.
  Before any new coding: run `git status`, typecheck/lint/tests for `@rm/ui`, then commit
  them (a `wip(ui): checkpoint settings sections` commit is acceptable if B8 is unfinished;
  record any failing command in `STATUS/ui.md`). Do not leave them untracked.
- Finish B8: create `SettingsPage`, wire the three sections, replace the `/settings`
  `PlaceholderPage` route, add a test proving the key field never displays a stored key and
  that patch calls match `AppSettings`, then commit `feat(ui): add settings page`.
- Then do B9 polish (`pnpm verify` green, no `console.log`, no unused exports), update
  `STATUS/ui.md`, and commit.
- Do not swap `MockApi` for the real Electron bridge yet; that is S2 integration, after the
  manager merges the shell branch. Core is already merged on `main`.

## Important: your tool has limited free sessions

Freebuff reportedly gives only a handful of free sessions per day, one tab at a time, and may silently switch to a weaker model when limits are reached. So:
- Work in **small, finished slices** (one page per session is ideal).
- **Commit after every slice** and update `STATUS/ui.md` before ending a session.
- Do not start a large refactor late in a session.
- Never paste API keys or personal journal text into the tool.

## Stack

React + TypeScript + Vite, Tailwind, shadcn/ui components, Recharts, TanStack Query, React Router (hash router, needed for `file://` in Electron), Vitest + Testing Library. Keep dependencies few.

## The API layer (build this first)

`src/api/index.ts` exports `api: AppApi`:
- If `window.api` exists (Electron preload) use it.
- Otherwise use `mockApi` from `src/api/mock.ts` (in-memory, implements **all** of `AppApi`, with believable data: a 30-day roadmap, some done/overdue tasks, a mentor feedback with sources, settings, delays of ~150ms).
- Declare `window.api` typing in `src/types/global.d.ts`.
- One TanStack Query hook per call in `src/api/hooks/` (`useToday`, `useProgress`, ...). Mutations invalidate the right queries.
- Always handle `Result`: show `error.message` in a friendly error state.

## Design system

- Neutral palette, **one** accent colour, 8px grid, 10px radius, system font stack, generous whitespace.
- Light, dark and system theme from CSS variables, switchable in Settings.
- Sidebar (Overview, Today, Roadmaps, Journal, Mentor, History, Settings) + wide content area.
- Every page has loading, empty and error states. Keyboard accessible, visible focus rings, labelled inputs.
- No heavy animation. Subtle transitions only.

## Tasks (do in order, one commit each)

### B1. Scaffold and theme
Vite + React + TS + Tailwind + shadcn/ui, theme tokens, app shell with sidebar and hash router, toast system, `ErrorState`/`EmptyState`/`Loading` components.
**Accept:** `pnpm --filter @rm/ui dev` shows the shell with all 7 routes (placeholders), light/dark works, `build` and `typecheck` pass.

### B2. API layer and MockApi
As described above.
**Accept:** every `AppApi` method implemented in the mock; hooks exist for each; a Vitest test proves the mock returns `ok: true` shapes matching the contracts and that `setStatus` changes what `today` returns.

### B3. Today page (most important page)
Day header (title, objectives, resources, completion criteria), task checklist (done / skip / undo with optimistic update), overdue section, milestone banner, per-task **log drawer** (howDone, blockers, difficulty 1 to 5, actual minutes, save), "Build today's report" button.
**Accept:** Testing Library test: tick a task, see it done; open the drawer, save a log, see the log indicator.

### B4. Overview page
Cards: overall %, streak, today progress, behind-by badge, next milestone. Charts: daily planned vs done, weekly completion %. Latest mentor tip (from `mentor.get`).
**Accept:** renders with mock data, charts have accessible labels, empty state when no roadmap.

### B5. Roadmaps page
Import via file picker (`system.pickMarkdownFile`), paste box, and drag-drop. Always call `validate` first; show issues grouped by severity with **line numbers**; only enable Import when there are no errors. List roadmaps (archive action), roadmap detail view (days and tasks), "Shift schedule" dialog (from day, number of days).
**Accept:** test with a mock that returns issues; import button disabled on errors.

### B6. Journal and History pages
Journal: searchable list with date filter, click to edit. History: list of reports (date, % done, has-feedback badge), report viewer (rendered Markdown from `reports.render`), export buttons (Markdown, JSON, compact, Export all, Backup) with success toast showing the path.
**Accept:** tests for search filtering and for export buttons calling the API.

### B7. Mentor page
Flow: **Get feedback** → show **payload preview** (`mentor.preview`: exact text, approx tokens, sources) → **Confirm and send** (skip the confirm step if `confirmBeforeCloudSend` is false or the provider is Ollama) → show feedback: summary, wins, gaps, advice items each with a badge **Source** (clickable links with site, score, date) or **Interpretation**, a visible "No external evidence" badge when `degraded === 'no_sources'`, tomorrow's focus, adjustments with Accept / Reject (`mentor.decide`) and "Add as custom task" (`tasks.addCustom`) for accepted `add_task`. Memory editor (view, edit, save).
**Accept:** tests for source vs interpretation badges, degraded badge, and accept/reject calling the API. Links open via `system.openExternal`, never `window.open`.

### B8. Settings page
Provider and model pickers (`settings.listModels`), API key inputs that are **write-only** (show "saved" state, never read back, clear button), test connection (`providerStatus`), reminder toggles and times, theme, autostart, hide-to-tray, "confirm before cloud send", research toggles (Stack Exchange and Hacker News only; show a disabled "Reddit: coming later" row), data folder display (`system.appInfo`), warning banner if `secretStoreAvailable` is false (cloud keys disabled).
**Accept:** key field never displays a stored key; patch calls match `AppSettings` shape.

### B9. Polish pass
Consistent spacing, empty states copy, keyboard shortcuts (`g` then `t`/`o`/`r`/`j`/`m`/`h`/`s` optional), responsive down to ~900px width, remove dead code, README (<= 15 lines).
**Accept:** `pnpm verify` green, no `console.log`, no unused exports.

## Tool tips (Freebuff)

- Install and run: `npm install -g freebuff`, then `freebuff` inside your worktree (`../rm-ui`).
- If it announces a limit or drops to a weaker model, commit, update STATUS, and stop for the day.
- Tell it explicitly which files it may touch. Paste the allowed-paths line from the kickoff prompt.

## Kickoff prompt

```text
You are Agent B (id: ui) for the Roadmap Mentor project. Read AGENTS.md, docs/02_CONTRACTS.md and agents/AGENT_B_FREEBUFF_GLM_ui.md, then STATUS/ui.md. You may only edit packages/ui/** and STATUS/ui.md. The UI must use only the AppApi types from packages/contracts, falling back to a MockApi when window.api is missing. Continue with the first unfinished task. When a task meets its acceptance criteria, run pnpm verify, commit, update STATUS/ui.md, then continue with the next task. Stop when all tasks are done, when you hit a usage limit, or when blocked twice on the same problem (write the blocker into STATUS).
```

## Done when

B1 to B9 are accepted, the app runs fully on MockApi, `pnpm verify` is green, and switching to the real bridge needs **zero UI code changes** (only `window.api` being present).
