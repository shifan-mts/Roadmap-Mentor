# Roadmap Mentor: Frozen Contracts v1

> This file is the single source of truth for every boundary between modules.
> Sprint 0 copies it into `packages/contracts/src/` (TypeScript only, no runtime code except zod schemas where marked).
> **Only the manager changes this file.** Agents request changes in their own `STATUS/<id>.md` under "Blockers / change requests".

## 0. Conventions

- Dates are **local calendar dates** as `YYYY-MM-DD` strings (`ISODate`). Timestamps are ISO 8601 UTC strings (`ISODateTime`).
- Every cross-boundary call returns `Result<T>`. Nothing throws across a package boundary.
- Task keys are globally unique inside a roadmap: `D01-T01` (from the roadmap file) or `C-<n>` (custom task).
- Repositories are **synchronous** (better-sqlite3). Services that touch the network are **async**.
- `contracts` has no dependencies except `zod`.

## 1. Common

```ts
export type ISODate = string;      // "2026-11-09"
export type ISODateTime = string;  // "2026-11-09T14:03:00.000Z"

export type ErrorCode =
  | 'VALIDATION' | 'NOT_FOUND' | 'CONFLICT'
  | 'PROVIDER_UNAVAILABLE' | 'PROVIDER_AUTH' | 'RATE_LIMITED' | 'NETWORK'
  | 'SECRET_STORE_UNAVAILABLE' | 'IMMUTABLE' | 'INTERNAL';

export interface AppError { code: ErrorCode; message: string; details?: unknown }

export type Result<T, E = AppError> =
  | { ok: true; data: T }
  | { ok: false; error: E };

export interface Clock { now(): Date; today(): ISODate }   // injected everywhere; tests use a fake
```

## 2. Roadmap domain

```ts
export type TaskStatus = 'pending' | 'done' | 'skipped';
export type TaskType = 'learning' | 'practical' | 'revision' | 'project' | 'other';

export interface RoadmapMeta {
  id: string;               // slug, e.g. "fullstack-roadmap"
  title: string;
  description?: string;
  startDate: ISODate;
  durationDays: number;
  version: number;
  milestones: { day: number; title: string }[];
}

export interface TaskDef {
  key: string;              // "D01-T01"
  dayNumber: number;
  order: number;
  title: string;
  estimateMin?: number;
  type: TaskType;
  outcome?: string;
}

export interface DayDef {
  number: number;
  title: string;
  objectives?: string;
  resources: string[];
  completionCriteria?: string;
  tasks: TaskDef[];
}

export interface ParsedRoadmap { meta: RoadmapMeta; days: DayDef[] }

export interface ParseIssue {
  line: number;             // 1-based
  severity: 'error' | 'warning';
  code: string;             // e.g. "DUPLICATE_TASK_KEY"
  message: string;
}

export interface RoadmapParser {
  parse(markdown: string): { roadmap?: ParsedRoadmap; issues: ParseIssue[] };
  // roadmap is present only when there are zero errors
}

export interface RoadmapSummary {
  id: string; title: string; startDate: ISODate; durationDays: number;
  totalTasks: number; archived: boolean;
}
```

## 3. Task state, journal, views

```ts
export interface JournalEntry {
  taskKey: string;
  howDone?: string;
  blockers?: string;
  difficulty?: 1 | 2 | 3 | 4 | 5;
  actualMin?: number;
  updatedAt: ISODateTime;
}
export type JournalInput = Omit<JournalEntry, 'updatedAt'>;

export interface TaskView {
  key: string;
  origin: 'roadmap' | 'custom';
  dayNumber: number | null;     // null for custom tasks
  scheduledDate: ISODate;
  title: string;
  estimateMin?: number;
  type: TaskType;
  outcome?: string;
  status: TaskStatus;
  completedAt?: ISODateTime;
  overdue: boolean;             // scheduledDate < today && status === 'pending'
  journal?: JournalEntry;
}

export interface TodayView {
  date: ISODate;
  roadmapId: string;
  dayNumber: number | null;     // null before start / after end
  dayTitle?: string;
  objectives?: string;
  resources: string[];
  completionCriteria?: string;
  tasks: TaskView[];            // today's tasks incl. custom ones
  overdue: TaskView[];          // pending tasks from earlier days
  nextDay?: { number: number; date: ISODate; title: string; taskCount: number };
  milestone?: string;
}

export interface TaskOverride { title?: string; estimateMin?: number; hidden?: boolean }
export interface CustomTaskInput {
  roadmapId: string; date: ISODate; title: string; estimateMin?: number; fromFeedbackId?: number;
}
```

## 4. Progress

```ts
export interface ProgressOverview {
  roadmapId: string;
  totalTasks: number; done: number; skipped: number; pending: number;
  pctDone: number;              // 0..100, done / (total - skipped), rounded to int
  streakDays: number;           // consecutive calendar days (ending today or yesterday) with >= 1 task done
  currentDay: number | null;
  behindByDays: number;         // 0 if on schedule
  overdueCount: number;
  nextMilestone?: { day: number; title: string; date: ISODate };
}
export interface DailyPoint { date: ISODate; planned: number; done: number }
export interface WeeklyPoint { week: number; planned: number; done: number; pct: number }
export interface ProgressSeries { daily: DailyPoint[]; weekly: WeeklyPoint[] }
```

## 5. Reports

```ts
export interface DailyReport {
  v: 1;
  roadmapId: string;
  date: ISODate;
  day: number | null;
  pctToday: number;
  pctTotal: number;
  streak: number;
  done: { key: string; title: string; how?: string; actualMin?: number }[];
  missed: { key: string; title: string; why?: string }[];
  skipped: { key: string; title: string }[];
  minutes: { estimated: number; actual?: number };
  userNote?: string;
}

export type ExportFormat = 'markdown' | 'json' | 'compact';

export interface ReportRepo {
  get(roadmapId: string, date: ISODate): DailyReport | null;
  save(report: DailyReport): void;         // overwrites same date only; past dates -> IMMUTABLE error
  recent(roadmapId: string, n: number, before?: ISODate): DailyReport[];
}

export interface ReportService {
  build(roadmapId: string, date: ISODate): Result<DailyReport>;
  render(report: DailyReport, format: ExportFormat): string;
  exportToFile(roadmapId: string, date: ISODate, format: ExportFormat, dir: string): Result<{ path: string }>;
  exportAll(roadmapId: string, dir: string): Result<{ path: string; files: number }>;
  backup(destFile: string): Result<{ path: string }>;     // SQLite online backup
}
```

### Compact format (what the AI reads). Hard limit: 400 tokens.

```
D12 2026-11-20 | fullstack-roadmap | today 67% | total 38% | streak 4
DONE D12-T01 "React hooks" (40m) how: built 3 examples
MISS D12-T02 "Custom hook" why: state reuse unclear
SKIP D12-T03 "Composition"
TIME est 125m act 170m
```

## 6. Mentor

```ts
export type ProviderId = 'ollama' | 'gemini' | 'openai' | 'claude';

export interface Source {
  id: string;                    // "S1", "S2" ... assigned per run
  url: string;
  title: string;
  site: 'stackoverflow' | 'stackexchange' | 'hackernews' | 'reddit' | 'other';
  excerpt: string;               // <= 600 chars, plain text, HTML stripped
  score?: number;
  answered?: boolean;
  createdAt?: ISODate;
}

export interface MentorAdvice {
  text: string;
  basis: 'source' | 'interpretation';   // 'source' requires >= 1 valid sourceIds entry
  sourceIds: string[];
}

export interface MentorAdjustment {
  id: string;
  text: string;
  kind: 'add_task' | 'reduce_scope' | 'move_task' | 'focus';
  status: 'proposed' | 'accepted' | 'rejected';
}

export interface MentorFeedback {
  v: 1;
  id?: number;                   // set after persistence
  roadmapId: string;
  date: ISODate;
  summary: string;
  wins: string[];
  gaps: string[];
  advice: MentorAdvice[];        // max 4
  tomorrow: { focus: string; adjustments: MentorAdjustment[] };
  memoryUpdate: string;          // <= 150 words, replaces the rolling summary
  sources: Source[];
  provider: ProviderId;
  model: string;
  promptVersion: string;
  degraded?: 'plain_text' | 'no_sources';   // set when fallbacks were used
  createdAt: ISODateTime;
}

export interface MemorySummary {
  roadmapId: string; version: number; asOfDate: ISODate; summaryMd: string; createdAt: ISODateTime;
}

export interface MentorRepo {
  saveFeedback(f: MentorFeedback): number;                       // returns id
  getForDate(roadmapId: string, date: ISODate): MentorFeedback | null;
  recent(roadmapId: string, n: number, before?: ISODate): MentorFeedback[];
  setAdjustmentStatus(adjustmentId: string, status: 'accepted' | 'rejected'): void;
  latestMemory(roadmapId: string): MemorySummary | null;
  saveMemory(m: Omit<MemorySummary, 'version' | 'createdAt'>): MemorySummary;   // auto-increments version
}

export interface MentorRunInput {
  roadmapId: string; date: ISODate; providerId?: ProviderId; withResearch?: boolean;
}
export interface MentorPreview { promptText: string; approxTokens: number; sources: Source[]; providerId: ProviderId }

export interface MentorService {
  preview(input: MentorRunInput): Promise<Result<MentorPreview>>;   // what WILL be sent. UI shows this before any cloud call.
  run(input: MentorRunInput): Promise<Result<MentorFeedback>>;
}
```

### Model output schema (zod, lives in `contracts/src/schemas.ts`)

The model returns JSON with exactly these fields; the service adds ids, provider, model, sources, timestamps.

```ts
// summary: string(<=400 chars)
// wins: string[] (<=4), gaps: string[] (<=4)
// advice: { text: string(<=300), basis: 'source'|'interpretation', sourceIds: string[] }[] (<=4)
// tomorrow: { focus: string(<=200), adjustments: { text: string(<=200), kind: ... }[] (<=3) }
// memoryUpdate: string (<=150 words)
```

## 7. AI providers and secrets

```ts
export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface CompletionRequest {
  messages: ChatMessage[]; json?: boolean; temperature?: number; maxTokens?: number; signal?: AbortSignal;
}
export interface CompletionResult {
  text: string; model: string; usage?: { inputTokens?: number; outputTokens?: number };
}

export interface AiProvider {
  readonly id: ProviderId;
  isConfigured(): Promise<boolean>;
  listModels(): Promise<string[]>;              // [] if the API cannot list
  complete(req: CompletionRequest): Promise<Result<CompletionResult>>;
}

export interface SecretStore {
  available(): boolean;                          // false when no OS keyring (never fall back to plaintext)
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
  delete(name: string): Promise<void>;
}

export interface ProviderRegistry {
  get(id: ProviderId): AiProvider;
  status(): Promise<Record<ProviderId, { configured: boolean; reachable?: boolean; message?: string }>>;
}
```

## 8. Research

```ts
export interface ResearchQuery {
  topic: string;                 // roadmap title or day title
  keywords: string[];            // derived from missed/slow tasks
  struggle?: string;             // short text from journal blockers
  maxResults?: number;           // default 5
}
export interface SourceAdapter {
  readonly id: string;
  enabled(): boolean;
  search(q: ResearchQuery, signal?: AbortSignal): Promise<Source[]>;   // may throw; the service catches
}
export interface SourceCacheRepo {
  get(key: string, maxAgeMs: number): Source[] | null;
  put(key: string, sources: Source[]): void;
}
export interface ResearchService {
  gather(q: ResearchQuery): Promise<{ sources: Source[]; warnings: string[] }>;   // never rejects
}
```

## 9. Settings

```ts
export interface AppSettings {
  activeRoadmapId?: string;
  provider: ProviderId;                          // default 'ollama'
  models: Partial<Record<ProviderId, string>>;
  ollamaUrl: string;                             // default "http://127.0.0.1:11434"
  reminder: { enabled: boolean; time: string; eveningCheck: boolean; eveningTime: string };   // "HH:mm"
  research: { enabled: boolean; stackexchange: boolean; hackernews: boolean; reddit: boolean };
  theme: 'system' | 'light' | 'dark';
  autostart: boolean;
  hideToTrayOnClose: boolean;
  confirmBeforeCloudSend: boolean;               // default true
}
export interface SettingsRepo { get(): AppSettings; patch(p: Partial<AppSettings>): AppSettings }
```

## 10. The IPC API (UI <-> main process)

The UI only ever talks to `AppApi`. In dev without Electron the UI uses `MockApi`. Channel name = `"<group>:<method>"`.

```ts
export interface AppApi {
  roadmap: {
    validate(markdown: string): Promise<Result<{ issues: ParseIssue[]; summary?: RoadmapSummary }>>;
    import(markdown: string): Promise<Result<RoadmapSummary & { addedTasks: number; archivedTasks: number }>>;
    list(): Promise<Result<RoadmapSummary[]>>;
    get(id: string): Promise<Result<{ meta: RoadmapMeta; days: DayDef[] }>>;
    archive(id: string): Promise<Result<void>>;
    shiftSchedule(id: string, fromDay: number, days: number): Promise<Result<void>>;
  };
  tasks: {
    today(roadmapId: string): Promise<Result<TodayView>>;
    forDay(roadmapId: string, dayNumber: number): Promise<Result<TaskView[]>>;
    setStatus(roadmapId: string, taskKey: string, status: TaskStatus): Promise<Result<TaskView>>;
    override(roadmapId: string, taskKey: string, o: TaskOverride): Promise<Result<void>>;
    addCustom(input: CustomTaskInput): Promise<Result<TaskView>>;
  };
  journal: {
    save(roadmapId: string, input: JournalInput): Promise<Result<JournalEntry>>;
    get(roadmapId: string, taskKey: string): Promise<Result<JournalEntry | null>>;
    list(roadmapId: string, opts?: { from?: ISODate; to?: ISODate; query?: string }): Promise<Result<(JournalEntry & { title: string; date: ISODate })[]>>;
  };
  progress: {
    overview(roadmapId: string): Promise<Result<ProgressOverview>>;
    series(roadmapId: string, range?: { from?: ISODate; to?: ISODate }): Promise<Result<ProgressSeries>>;
  };
  reports: {
    build(roadmapId: string, date: ISODate): Promise<Result<DailyReport>>;
    render(roadmapId: string, date: ISODate, format: ExportFormat): Promise<Result<string>>;
    list(roadmapId: string): Promise<Result<{ date: ISODate; pctToday: number; hasFeedback: boolean }[]>>;
    exportToFolder(roadmapId: string, date: ISODate, format: ExportFormat): Promise<Result<{ path: string } | null>>; // null = user cancelled dialog
    exportAll(roadmapId: string): Promise<Result<{ path: string; files: number } | null>>;
    backup(): Promise<Result<{ path: string } | null>>;
  };
  mentor: {
    preview(input: MentorRunInput): Promise<Result<MentorPreview>>;
    run(input: MentorRunInput): Promise<Result<MentorFeedback>>;
    get(roadmapId: string, date: ISODate): Promise<Result<MentorFeedback | null>>;
    history(roadmapId: string, n?: number): Promise<Result<MentorFeedback[]>>;
    decide(adjustmentId: string, decision: 'accepted' | 'rejected'): Promise<Result<void>>;
    memory: {
      get(roadmapId: string): Promise<Result<MemorySummary | null>>;
      save(roadmapId: string, summaryMd: string): Promise<Result<MemorySummary>>;   // user edits
    };
  };
  settings: {
    get(): Promise<Result<AppSettings>>;
    patch(p: Partial<AppSettings>): Promise<Result<AppSettings>>;
    setApiKey(provider: Exclude<ProviderId, 'ollama'>, key: string): Promise<Result<void>>;
    clearApiKey(provider: Exclude<ProviderId, 'ollama'>): Promise<Result<void>>;
    providerStatus(): Promise<Result<Awaited<ReturnType<ProviderRegistry['status']>>>>;
    listModels(provider: ProviderId): Promise<Result<string[]>>;
  };
  system: {
    pickMarkdownFile(): Promise<Result<{ name: string; content: string } | null>>;
    openExternal(url: string): Promise<Result<void>>;      // https only
    revealInFolder(path: string): Promise<Result<void>>;
    appInfo(): Promise<Result<{ version: string; dataDir: string; secretStoreAvailable: boolean }>>;
  };
}
```

## 11. Dependency rules (enforced by lint)

```
contracts   <- nothing
core        <- contracts
research    <- contracts
ai          <- contracts            (uses core ONLY through MentorRepo / ReportRepo / SettingsRepo interfaces)
ui          <- contracts            (never imports core, ai, research, electron)
app         <- contracts, core, ai, research
```

## 12. Change protocol

1. Agent writes a request in its `STATUS/<id>.md` (what, why, which task is blocked). The manager collects them.
2. Manager edits this file, bumps `CONTRACT_VERSION` at the top of `packages/contracts/src/index.ts`, merges to `main`.
3. Every agent rebases and re-runs `pnpm verify`.
4. Additive changes (new optional field, new method) are cheap. Renames and removals need a migration note.
