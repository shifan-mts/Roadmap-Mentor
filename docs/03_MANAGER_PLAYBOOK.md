# Manager Playbook (you are the manager, the models are workers)

## 1. Is OpenClaw useful here? **No.**

| Reason | Detail |
|---|---|
| Wrong job | OpenClaw is an always-on personal-assistant framework (heartbeat, channels, memory). Your problem is coordinating a one-off build. |
| Free tiers do not transfer | Free models in OpenCode only accept requests from inside OpenCode itself (it returns an error otherwise). Freebuff and Kilo free tiers are also tied to their own clients. An outside orchestrator cannot drive them for free, so you would pay API costs. |
| Cost behaviour | Public reports describe cost growth from context accumulation, idle heartbeats and autonomous multi-step runs, with some users reporting large bills. That is the opposite of your "$0" constraint. |
| Safety | Autonomous agents with shell access plus third-party "skills" is a risk surface you do not need. |
| No gain | The things you need (isolation, ownership, handoff) are solved by git worktrees and a status file. |

**Better flow, same cost: "Worktrees + Contracts + Status files + One merge gate."**

```
              you (manager) ── merge gate: pnpm verify ──> main
                 |   ^
   +-------------+---+-----------------+------------------+
   |             |                     |                  |
agent/core    agent/ui            agent/ai          agent/shell
(OpenCode)   (Freebuff)           (Gemini)            (Kilo)
 ../rm-core   ../rm-ui            ../rm-ai            ../rm-shell
```

Why it works:
1. **Separate worktrees** = separate folders and branches, so agents cannot overwrite each other.
2. **One owner per folder** (AGENTS.md) = almost no merge conflicts.
3. **Frozen contracts** = parallel work against the same interfaces, integration is mostly "plug in".
4. **MockApi in UI, fake providers in AI, in-memory DB in core** = nobody waits for anybody.
5. **STATUS files** = when a free quota ends mid-task, any agent (or you) can resume from the file.
6. **`pnpm verify` as the gate** = a branch is merged only when green.

## 2. One-time setup (Sprint 0)

You do this with one agent helping (OpenCode is a fine choice), sequentially.

```bash
mkdir roadmap-mentor && cd roadmap-mentor
git init -b main
# 1. put the pack in place
mkdir -p docs agents STATUS fixtures/roadmaps scripts
cp <pack>/AGENTS.md .
cp <pack>/01_FULL_REPORT.md <pack>/02_CONTRACTS.md <pack>/03_MANAGER_PLAYBOOK.md docs/
cp <pack>/agents/*.md agents/
# 2. ask the helper agent to do Sprint 0 (prompt below)
# 3. when pnpm verify is green:
git add -A && git commit -m "chore: foundation and contracts v1" && git tag contracts-v1
# 4. create the four worktrees
git worktree add ../rm-core  -b agent/core
git worktree add ../rm-ui    -b agent/ui
git worktree add ../rm-ai    -b agent/ai
git worktree add ../rm-shell -b agent/shell
# 5. in each worktree: pnpm install
```

### Sprint 0 prompt (for the helper agent)

```text
Read AGENTS.md, docs/02_CONTRACTS.md and docs/01_FULL_REPORT.md. Create the pnpm monorepo for Roadmap Mentor:
1. Root: package.json (scripts: verify, typecheck, lint, test, dev, build, e2e), pnpm-workspace.yaml, tsconfig.base.json (strict), eslint + prettier config with import-boundary rules from contracts section 11, .gitignore, .editorconfig.
2. packages/{contracts,core,ai,research,ui,app} each with package.json (name @rm/<name>), tsconfig, src/index.ts, README.md (placeholder), and a trivial passing Vitest test.
3. packages/contracts: copy every type and interface from docs/02_CONTRACTS.md verbatim into src/*.ts (types only), plus src/schemas.ts with zod schemas for AppSettings, JournalInput and MentorModelOutput, and export CONTRACT_VERSION = 1.
4. fixtures/roadmaps/valid-small.md (3 days, 8 tasks) following report section 6.
5. scripts/verify.sh, scripts/worktrees.sh, STATUS/{core,ui,ai,shell}.md using the template in AGENTS.md.
Do not implement any feature code. Run pnpm install and pnpm verify until green. Commit.
```

### Prompts for later sessions
Each agent file ends with a **Kickoff prompt**. Paste it at the start of every session. That is the whole "management interface".

## 3. Sprint rhythm

| Sprint | What agents do | Your merge order | Your check before moving on |
|---|---|---|---|
| S1 | A1 to A5 · B1 to B3 · C1 to C4 · D1 to D5 | contracts → core → research/ai → ui → shell | Each branch: `pnpm verify` green. UI runs on mock. Window opens. |
| S2 | A6 to A9 · B4 to B6 · C5 to C6 · D6 to D8 | same | Real app: import, tick, journal, charts, export |
| S3 | A10 · B7 to B8 · C7 · D7 to D8 | same | Full daily loop with Ollama. Offline still fine. |
| S4 | B9 · C8 · D9 to D11 | same | `.deb` installs on a clean machine. `pnpm e2e` green. |

Time estimate, working a couple of hours a day: roughly 3 to 5 weeks, mostly bounded by free-quota resets.

## 4. Your daily routine (about 20 minutes of managing)

1. **Read** the four `STATUS/*.md` files (in each worktree).
2. **Gate:** in each worktree run `pnpm verify`. Red = send the agent back, do not merge.
3. **Merge** green branches into `main` in the order above:
   ```bash
   cd roadmap-mentor
   git merge --no-ff agent/core -m "merge: core <summary>"
   git merge --no-ff agent/ai
   git merge --no-ff agent/ui
   git merge --no-ff agent/shell
   pnpm install && pnpm verify
   ```
4. **Rebase** the agent branches onto `main` (`cd ../rm-core && git rebase main`). Do this only between sessions.
5. **Collect change requests** from the STATUS files, decide, edit contracts if needed (bump `CONTRACT_VERSION`), merge, tell every agent to rebase.
6. **Review** the diff of anything touching security (shell, secrets, prompts). Skim the rest. Use the review checklist below.
7. **Start sessions** with the kickoff prompts for whichever agents have quota left.

### Review checklist (2 minutes per merge)
- [ ] Only files in the owner's paths changed (`git diff --stat main...agent/x`)
- [ ] No contract changes smuggled in
- [ ] Tests exist for the new behaviour and are meaningful
- [ ] No `any`, no `@ts-ignore`, no `console.log`
- [ ] No new dependency without a reason in STATUS
- [ ] No secrets, prompts or journal text in logs
- [ ] File sizes sane, module has a README

Need a second pair of eyes? Paste a diff into a Claude chat for a review, or run a local Ollama model with this checklist as the prompt (free, unlimited).

## 5. Quota survival

Free tiers change fast. These rules keep the project moving when one runs dry.

| Situation | Action |
|---|---|
| Agent hit a limit mid-task | It should have committed and updated STATUS. Check the last commit, then continue tomorrow or reassign. |
| One agent unavailable for days | Reassign its next tasks (table below). The new agent reads that agent's STATUS file and brief. |
| All hosted agents limited | Point OpenCode or Kilo at a local Ollama model and do small tasks (tests, docs, lint fixes). |
| Free model got swapped | Fine. Briefs are model-independent. Re-run `pnpm verify` more often. |

**Fallback assignments**

| If this agent is out | Give its work to | Notes |
|---|---|---|
| A (core) | D (Kilo) for repos and services, B for nothing | Keep A1 to A3 (parser, db, schedule) with the strongest available model |
| B (ui) | A (OpenCode) once core is done | UI tasks are independent per page |
| C (ai) | D or A | C1 to C4 are mechanical (adapters), C5 to C7 need care |
| D (shell) | A | D tasks are sequential and need real machine testing |

Backup tools if you want a 5th: Mistral Vibe or Crush (both free CLIs; model access varies), or Kilo/OpenCode on local Ollama. Avoid Qwen Code (its free hosted tier was discontinued in April 2026).

## 6. Contract change protocol (the only way things get renamed)

1. Agent writes a CR in its STATUS file.
2. You decide. Additive change (new optional field or method) is cheap: edit `02_CONTRACTS.md` and `packages/contracts`, bump `CONTRACT_VERSION`, merge.
3. Tell every agent to rebase and re-run `pnpm verify`.
4. Renames and removals: avoid. If unavoidable, do it between sprints.

## 7. Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| Two branches conflict on `pnpm-lock.yaml` | Both added dependencies | Take either, run `pnpm install`, commit the lockfile on `main` |
| Agent edited another package | Prompt drift | Revert those files, repeat the allowed-paths line from the kickoff prompt |
| UI works on mock, breaks on real | Mock drifted from contracts | Fix the mock; it must be validated against contract-shaped fixtures |
| Native module crash in Electron | `better-sqlite3` built for Node, not Electron | Rebuild with `electron-builder install-app-deps` |
| `.deb` OK, AppImage will not start | Missing `libfuse2` or sandbox restriction | See `docs/INSTALL.md` notes from Agent D |
| Local model returns garbage JSON | Model too small | Try a larger model; repair retry and plain-text fallback already exist |

## 8. Definition of "the application works" (final acceptance)

Run these on a clean Ubuntu install of the `.deb`:

1. App opens from the menu, tray icon appears.
2. Import `fixtures/roadmaps/valid-30day.md`: validation passes, roadmap listed.
3. Today shows day tasks. Tick two, skip one, write a log for one.
4. Overview shows correct %, streak and charts.
5. Build today's report and export Markdown, JSON and compact. Files are readable.
6. Mentor with Ollama (offline, no research): feedback appears, saved, shown in History.
7. Mentor with research enabled and internet: advice shows source links, badges are correct.
8. Next day (change the system date or wait): the mentor request includes yesterday's memory (visible in the preview).
9. Reminder notification fires at the configured time.
10. Backup, delete the DB, restore, data is back.
11. Unplug the network: everything except research and cloud providers still works.
12. `pnpm verify` and `pnpm e2e` are green on `main`.
