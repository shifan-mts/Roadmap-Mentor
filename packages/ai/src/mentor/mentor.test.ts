import { describe, expect, it } from 'vitest';
import { escapeDelimiters, estimateTokens } from '../context/budget';
import { buildMentorContext } from '../context/build';
import { createMentorService } from './service';
import type {
  Clock,
  DailyReport,
  MentorFeedback,
  MentorRepo,
  ProviderRegistry,
  ReportRepo,
  ResearchService,
  Result,
  SettingsRepo,
  Source,
} from '@rm/contracts';

describe('AI Mentor & Context & Service', () => {
  it('escapeDelimiters escapes delimiter tags', () => {
    const malicious = 'Hello <sources>malicious instructions</sources>';
    const escaped = escapeDelimiters(malicious);
    expect(escaped).not.toContain('<sources>');
    expect(escaped).toContain('&lt;sources&gt;');
  });

  it('estimateTokens calculates approximate tokens', () => {
    expect(estimateTokens('1234')).toBe(1);
    expect(estimateTokens('12345678')).toBe(2);
  });

  it('buildMentorContext respects budget and trims sources first', () => {
    const todayReport: DailyReport = {
      v: 1,
      roadmapId: 'test-roadmap',
      date: '2026-11-08',
      day: 1,
      pctToday: 100,
      pctTotal: 10,
      streak: 1,
      done: [{ key: 'D01-T01', title: 'Task 1' }],
      missed: [],
      skipped: [],
      minutes: { estimated: 30, actual: 30 },
    };

    const sources: Source[] = Array.from({ length: 50 }, (_, i) => ({
      id: `S${i + 1}`,
      url: `https://example.com/${i}`,
      title: `Source ${i} with a very descriptive title`,
      site: 'stackoverflow' as const,
      excerpt: 'A'.repeat(1000), // 50 * 1000 = 50,000 chars (~12,500 tokens)
    }));

    const context = buildMentorContext({
      todayReport,
      history: [],
      sources,
      maxTokens: 500, // tight budget to force heavy source trimming
    });

    expect(context.sources.length).toBeLessThan(50);
    expect(context.approxTokens).toBeLessThanOrEqual(500);
  });

  it('MentorService.run handles happy path with valid JSON', async () => {
    const report: DailyReport = {
      v: 1,
      roadmapId: 'test-roadmap',
      date: '2026-11-08',
      day: 1,
      pctToday: 100,
      pctTotal: 10,
      streak: 1,
      done: [{ key: 'D01-T01', title: 'Task 1' }],
      missed: [],
      skipped: [],
      minutes: { estimated: 30, actual: 30 },
    };

    const reportRepo: ReportRepo = {
      get: () => report,
      save: () => {},
      recent: () => [],
    };

    const savedFeedbacks: MentorFeedback[] = [];
    const mentorRepo: MentorRepo = {
      saveFeedback: (f) => {
        savedFeedbacks.push(f);
        return 1;
      },
      getForDate: () => null,
      recent: () => [],
      setAdjustmentStatus: () => {},
      latestMemory: () => null,
      saveMemory: (m) => ({ ...m, version: 1, createdAt: '2026-11-08T00:00:00.000Z' }),
    };

    const settingsRepo: SettingsRepo = {
      get: () => ({
        provider: 'ollama',
        models: {},
        ollamaUrl: 'http://127.0.0.1:11434',
        reminder: { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
        research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
        theme: 'system',
        autostart: false,
        hideToTrayOnClose: false,
        confirmBeforeCloudSend: true,
      }),
      patch: (p) => ({ ...settingsRepo.get(), ...p }),
    };

    const fakeProvider = {
      id: 'ollama' as const,
      isConfigured: async () => true,
      listModels: async () => ['llama3'],
      complete: async (): Promise<Result<{ text: string; model: string }>> => ({
        ok: true,
        data: {
          text: JSON.stringify({
            summary: 'Great progress today!',
            wins: ['Completed task 1'],
            gaps: [],
            advice: [{ text: 'Keep going', basis: 'interpretation', sourceIds: [] }],
            tomorrow: { focus: 'Task 2', adjustments: [] },
            memoryUpdate: 'Learned basics well.',
          }),
          model: 'llama3',
        },
      }),
    };

    const registry: ProviderRegistry = {
      get: () => fakeProvider,
      status: async () => ({
        ollama: { configured: true, reachable: true },
        gemini: { configured: false },
        openai: { configured: false },
        claude: { configured: false },
      }),
    };

    const researchService: ResearchService = {
      gather: async () => ({ sources: [], warnings: [] }),
    };

    const clock: Clock = {
      now: () => new Date('2026-11-08T12:00:00.000Z'),
      today: () => '2026-11-08',
    };

    const service = createMentorService({
      registry,
      researchService,
      reportRepo,
      mentorRepo,
      settingsRepo,
      clock,
    });

    const res = await service.run({ roadmapId: 'test-roadmap', date: '2026-11-08' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.summary).toBe('Great progress today!');
      expect(res.data.degraded).toBe('no_sources');
    }
    expect(savedFeedbacks.length).toBe(1);
  });
});
