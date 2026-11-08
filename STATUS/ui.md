# STATUS ui
Updated: 2026-11-08 18:41
## Done
- Sprint 0: package scaffold created by the manager.
- B1: Vite + React + Tailwind v4 + shadcn-style primitives, theme tokens (light/dark/system), app shell with sidebar, hash router with 7 routes, toast provider, Loading/EmptyState/ErrorState. `typecheck`, `test`, `build` and eslint pass; dev server serves on :5175.
- B2: `window.api` bridge with mock fallback, deterministic 30-day mock (tasks, journal, progress, reports, mentor, settings, system), one query/mutation hook per API call with cache invalidation; 6 mock tests. No `core`/`ai` imports.
- B3: Today page — day header, milestone banner, checklist with optimistic done/skip/undo, overdue list, next-day and focus cards, log drawer (howDone, blockers, difficulty, minutes), report build + preview dialog. Two Testing Library tests pass.
## In progress
- none
## Next
- B4 Overview page
- B4 Overview, B5 Roadmaps, B6 Journal and History, B7 Mentor, B8 Settings, B9 polish
## Blockers / change requests
- none
## Dependencies added
- react, react-dom, react-router-dom, @tanstack/react-query, recharts, lucide-react, clsx, tailwind-merge, class-variance-authority, @radix-ui/react-dialog, @radix-ui/react-switch (shadcn/ui stack; dialog + switch replace copied radix source).
- Dev: vite ^7 (vitest 3 in the workspace resolves vite 7; vite 8 breaks @vitejs/plugin-react 6), @vitejs/plugin-react ^5, tailwindcss + @tailwindcss/vite, jsdom, Testing Library.
- Note: `pnpm-lock.yaml` is updated by install; it is manager-owned but unavoidable. No root package.json change.
