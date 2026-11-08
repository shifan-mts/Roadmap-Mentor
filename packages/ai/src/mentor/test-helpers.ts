import { vi } from 'vitest';
import type {
  AiProvider,
  AppSettings,
  Clock,
  CompletionResult,
  DailyReport,
  MemorySummary,
  MentorFeedback,
  MentorModelOutput,
  MentorRepo,
  ProviderRegistry,
  ReportRepo,
  ResearchService,
  Result,
  SettingsRepo,
  Source,
} from '@rm/contracts';
import { createMentorService } from './service';

export const fixedDate = '2026-11-08';
export const fixedNow = '2026-11-08T12:00:00.000Z';

export function makeClock(): Clock {
  const now = new Date(fixedNow);
  return { now: () => now, today: () => fixedDate };
}

export function makeSettings(overrides: Partial<AppSettings> = {}): SettingsRepo {
  const settings: AppSettings = {
    provider: 'ollama',
    models: { ollama: 'auto-model' },
    ollamaUrl: 'http://127.0.0.1:11434',
    reminder: { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
    research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
    theme: 'system',
    autostart: false,
    hideToTrayOnClose: false,
    confirmBeforeCloudSend: true,
    ...overrides,
  };
  return {
    get: () => settings,
    patch: (patch) => ({ ...settings, ...patch }),
  };
}

export function makeReport(overrides: Partial<DailyReport> = {}): DailyReport {
  return {
    v: 1,
    roadmapId: 'roadmap',
    date: fixedDate,
    day: 12,
    pctToday: 50,
    pctTotal: 40,
    streak: 3,
    done: [{ key: 'D12-T01', title: 'React hooks', actualMin: 40 }],
    missed: [{ key: 'D12-T02', title: 'Custom hook', why: 'state reuse unclear' }],
    skipped: [],
    minutes: { estimated: 60, actual: 55 },
    userNote: 'Hooks are starting to click.',
    ...overrides,
  };
}

export interface ReportFixture {
  repo: ReportRepo;
  save: ReturnType<typeof vi.fn>;
}

export function makeReportRepo(
  report: DailyReport | null,
  recent: DailyReport[] = [],
): ReportFixture {
  const save = vi.fn();
  return {
    save,
    repo: {
      get: (roadmapId, date) =>
        report && report.roadmapId === roadmapId && report.date === date ? report : null,
      save,
      recent: (roadmapId, count) =>
        recent.filter((item) => item.roadmapId === roadmapId).slice(0, count),
    },
  };
}

export interface MentorRepoFixture {
  repo: MentorRepo;
  saved: MentorFeedback[];
  memories: Array<Omit<MemorySummary, 'version' | 'createdAt'>>;
  setAdjustmentStatus: ReturnType<typeof vi.fn>;
}

export function makeMentorRepo(
  options: {
    feedback?: MentorFeedback[];
    memory?: MemorySummary | null;
  } = {},
): MentorRepoFixture {
  const saved: MentorFeedback[] = [...(options.feedback ?? [])];
  const memories: Array<Omit<MemorySummary, 'version' | 'createdAt'>> = [];
  const setAdjustmentStatus = vi.fn();

  return {
    saved,
    memories,
    setAdjustmentStatus,
    repo: {
      saveFeedback: (feedback) => {
        saved.push(feedback);
        return saved.length;
      },
      getForDate: (roadmapId, date) =>
        saved.find((item) => item.roadmapId === roadmapId && item.date === date) ?? null,
      recent: (roadmapId, count, before) =>
        saved
          .filter((item) => item.roadmapId === roadmapId && (!before || item.date < before))
          .slice(-count),
      setAdjustmentStatus,
      latestMemory: () => options.memory ?? null,
      saveMemory: (memory) => {
        memories.push(memory);
        return {
          ...memory,
          version: memories.length,
          createdAt: fixedNow,
        };
      },
    },
  };
}

export interface ProviderFixture {
  provider: AiProvider;
  complete: ReturnType<typeof vi.fn>;
}

export function makeProvider(completions: Array<Result<CompletionResult>>): ProviderFixture {
  const complete = vi.fn();
  for (const completion of completions) complete.mockResolvedValueOnce(completion);

  return {
    complete,
    provider: {
      id: 'ollama',
      isConfigured: async () => true,
      listModels: async () => ['auto-model'],
      complete,
    },
  };
}

export function makeRegistry(provider: AiProvider): ProviderRegistry {
  return {
    get: () => provider,
    status: async () => ({
      ollama: { configured: true, reachable: true },
      gemini: { configured: false },
      openai: { configured: false },
      claude: { configured: false },
    }),
  };
}

export interface ResearchFixture {
  service: ResearchService;
  gather: ReturnType<typeof vi.fn>;
}

export function makeResearch(sources: Source[] = [], error?: Error): ResearchFixture {
  const gather = vi.fn(async () => {
    if (error) throw error;
    return { sources, warnings: [] };
  });
  return { gather, service: { gather } };
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  return {
    id: 'S1',
    url: 'https://example.com/hooks',
    title: 'React hooks guide',
    site: 'stackoverflow',
    excerpt: 'A detailed guide to React hooks and state.',
    score: 20,
    answered: true,
    createdAt: '2026-10-01',
    ...overrides,
  };
}

export function validOutput(overrides: Partial<MentorModelOutput> = {}): MentorModelOutput {
  return {
    summary: 'Solid progress today.',
    wins: ['Finished hooks'],
    gaps: ['Custom hooks still unclear'],
    advice: [{ text: 'Try one small custom hook.', basis: 'interpretation', sourceIds: [] }],
    tomorrow: {
      focus: 'Practice custom hooks',
      adjustments: [{ text: 'Add a custom-hook exercise', kind: 'add_task' }],
    },
    memoryUpdate: 'Learned hooks; custom hooks need practice.',
    ...overrides,
  };
}

export function completion(text: string, model = 'auto-model'): Result<CompletionResult> {
  return { ok: true, data: { text, model } };
}

export function providerError(): Result<CompletionResult> {
  return {
    ok: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests' },
  };
}

export interface ServiceFixture {
  service: ReturnType<typeof createMentorService>;
  provider: ProviderFixture;
  research: ResearchFixture;
  reportRepo: ReportFixture;
  mentorRepo: MentorRepoFixture;
}

export function makeServiceFixture(
  options: {
    completions?: Array<Result<CompletionResult>>;
    sources?: Source[];
    researchError?: Error;
    settings?: Partial<AppSettings>;
    report?: DailyReport | null;
    recent?: DailyReport[];
    memory?: MemorySummary | null;
    feedback?: MentorFeedback[];
  } = {},
): ServiceFixture {
  const provider = makeProvider(options.completions ?? []);
  const research = makeResearch(options.sources ?? [], options.researchError);
  const report = options.report === undefined ? makeReport() : options.report;
  const reportRepo = makeReportRepo(report, options.recent);
  const mentorRepo = makeMentorRepo({ memory: options.memory, feedback: options.feedback });

  return {
    provider,
    research,
    reportRepo,
    mentorRepo,
    service: createMentorService({
      registry: makeRegistry(provider.provider),
      researchService: research.service,
      reportRepo: reportRepo.repo,
      mentorRepo: mentorRepo.repo,
      settingsRepo: makeSettings(options.settings),
      clock: makeClock(),
    }),
  };
}
