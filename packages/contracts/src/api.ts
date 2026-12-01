import type { ISODate, Result } from './common';
import type { MentorFeedback, MentorPreview, MentorRunInput, MemorySummary } from './mentor';
import type { DailyReport, ExportFormat } from './reports';
import type {
  DayDef,
  ParseIssue,
  RoadmapMeta,
  RoadmapSummary,
  ScheduleShift,
  TaskStatus,
} from './roadmap';
import type { ProviderId, ProviderRegistry } from './providers';
import type { AppSettings } from './settings';
import type {
  CustomTaskInput,
  JournalEntry,
  JournalInput,
  TaskOverride,
  TaskView,
  TodayView,
} from './tasks';
import type { ProgressOverview, ProgressSeries } from './progress';

export interface AppApi {
  roadmap: {
    validate(markdown: string): Promise<Result<{ issues: ParseIssue[]; summary?: RoadmapSummary }>>;
    import(
      markdown: string,
    ): Promise<Result<RoadmapSummary & { addedTasks: number; archivedTasks: number }>>;
    list(): Promise<Result<RoadmapSummary[]>>;
    get(id: string): Promise<Result<{ meta: RoadmapMeta; days: DayDef[] }>>;
    archive(id: string): Promise<Result<void>>;
    delete(id: string): Promise<Result<void>>;
    shiftSchedule(id: string, fromDay: number, days: number): Promise<Result<void>>;
    shifts(id: string): Promise<Result<ScheduleShift[]>>;
    clearShifts(id: string): Promise<Result<void>>;
  };
  tasks: {
    today(roadmapId: string): Promise<Result<TodayView>>;
    forDay(roadmapId: string, dayNumber: number): Promise<Result<TaskView[]>>;
    setStatus(roadmapId: string, taskKey: string, status: TaskStatus): Promise<Result<TaskView>>;
    override(roadmapId: string, taskKey: string, o: TaskOverride): Promise<Result<void>>;
    addCustom(input: CustomTaskInput): Promise<Result<TaskView>>;
    removeCustom(roadmapId: string, taskKey: string): Promise<Result<void>>;
  };
  journal: {
    save(roadmapId: string, input: JournalInput): Promise<Result<JournalEntry>>;
    get(roadmapId: string, taskKey: string): Promise<Result<JournalEntry | null>>;
    list(
      roadmapId: string,
      opts?: { from?: ISODate; to?: ISODate; query?: string },
    ): Promise<Result<(JournalEntry & { title: string; date: ISODate })[]>>;
  };
  progress: {
    overview(roadmapId: string): Promise<Result<ProgressOverview>>;
    series(
      roadmapId: string,
      range?: { from?: ISODate; to?: ISODate },
    ): Promise<Result<ProgressSeries>>;
  };
  reports: {
    build(roadmapId: string, date: ISODate): Promise<Result<DailyReport>>;
    render(roadmapId: string, date: ISODate, format: ExportFormat): Promise<Result<string>>;
    list(
      roadmapId: string,
    ): Promise<Result<{ date: ISODate; pctToday: number; hasFeedback: boolean }[]>>;
    exportToFolder(
      roadmapId: string,
      date: ISODate,
      format: ExportFormat,
    ): Promise<Result<{ path: string } | null>>; // null = user cancelled dialog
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
      save(roadmapId: string, summaryMd: string): Promise<Result<MemorySummary>>; // user edits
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
    openExternal(url: string): Promise<Result<void>>; // https only
    revealInFolder(path: string): Promise<Result<void>>;
    appInfo(): Promise<Result<{ version: string; dataDir: string; secretStoreAvailable: boolean }>>;
  };
}
