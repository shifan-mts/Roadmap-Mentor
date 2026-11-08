import type {
  Clock,
  MentorFeedback,
  MentorPreview,
  MentorRunInput,
  MentorService,
  ProviderRegistry,
  ReportRepo,
  MentorRepo,
  ResearchService,
  Result,
  SettingsRepo,
  Source,
} from '@rm/contracts';
import { mentorModelOutputSchema } from '@rm/contracts';
import { buildMentorContext } from '../context/build';
import { PROMPT_VERSION } from '../prompts/version';

export interface MentorServiceDeps {
  registry: ProviderRegistry;
  researchService: ResearchService;
  reportRepo: ReportRepo;
  mentorRepo: MentorRepo;
  settingsRepo: SettingsRepo;
  clock: Clock;
}

interface ModelOutputParsed {
  summary: string;
  wins?: string[];
  gaps?: string[];
  advice?: Array<{ text: string; basis: 'source' | 'interpretation'; sourceIds?: string[] }>;
  tomorrow?: {
    focus?: string;
    adjustments?: Array<{
      text: string;
      kind: 'add_task' | 'reduce_scope' | 'move_task' | 'focus';
    }>;
  };
  memoryUpdate?: string;
}

export class StandardMentorService implements MentorService {
  constructor(private deps: MentorServiceDeps) {}

  async preview(input: MentorRunInput): Promise<Result<MentorPreview>> {
    const report = this.deps.reportRepo.get(input.roadmapId, input.date);
    if (!report) {
      return {
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: `No report found for ${input.roadmapId} on ${input.date}`,
        },
      };
    }

    const settings = this.deps.settingsRepo.get();
    const providerId = input.providerId || settings.provider;

    let sources: Source[] = [];
    if (settings.research.enabled && input.withResearch !== false) {
      const researchRes = await this.deps.researchService.gather({
        topic: input.roadmapId,
        keywords: report.done.map((d) => d.title),
        struggle: report.userNote,
      });
      sources = researchRes.sources;
    }

    const memory = this.deps.mentorRepo.latestMemory(input.roadmapId);
    const historyReports = this.deps.reportRepo.recent(input.roadmapId, 3, input.date);
    const history = historyReports.map((r) => ({
      report: r,
      feedback: this.deps.mentorRepo.getForDate(input.roadmapId, r.date),
    }));

    const context = buildMentorContext({
      memory,
      history,
      todayReport: report,
      sources,
    });

    const promptText = context.messages
      .map((m) => `${m.role.toUpperCase()}:\n${m.content}`)
      .join('\n\n');

    return {
      ok: true,
      data: {
        promptText,
        approxTokens: context.approxTokens,
        sources: context.sources,
        providerId,
      },
    };
  }

  async run(input: MentorRunInput): Promise<Result<MentorFeedback>> {
    const report = this.deps.reportRepo.get(input.roadmapId, input.date);
    if (!report) {
      return {
        ok: false,
        error: {
          code: 'NOT_FOUND',
          message: `No report found for ${input.roadmapId} on ${input.date}`,
        },
      };
    }

    const settings = this.deps.settingsRepo.get();
    const providerId = input.providerId || settings.provider;
    const provider = this.deps.registry.get(providerId);

    let sources: Source[] = [];
    try {
      if (settings.research.enabled && input.withResearch !== false) {
        const researchRes = await this.deps.researchService.gather({
          topic: input.roadmapId,
          keywords: report.done.map((d) => d.title),
          struggle: report.userNote,
        });
        sources = researchRes.sources;
      }
    } catch {
      sources = [];
    }

    const memory = this.deps.mentorRepo.latestMemory(input.roadmapId);
    const historyReports = this.deps.reportRepo.recent(input.roadmapId, 3, input.date);
    const history = historyReports.map((r) => ({
      report: r,
      feedback: this.deps.mentorRepo.getForDate(input.roadmapId, r.date),
    }));

    const context = buildMentorContext({
      memory,
      history,
      todayReport: report,
      sources,
    });

    const modelName = settings.models[providerId] || providerId;

    const completionRes = await provider.complete({
      messages: context.messages,
      json: true,
      temperature: 0.2,
    });

    if (!completionRes.ok) {
      return {
        ok: false,
        error: completionRes.error,
      };
    }

    let rawText = completionRes.data.text;
    let parsedData: ModelOutputParsed | null = null;
    let degraded: 'plain_text' | 'no_sources' | undefined = undefined;

    if (sources.length === 0) {
      degraded = 'no_sources';
    }

    try {
      const json: unknown = JSON.parse(rawText);
      const valRes = mentorModelOutputSchema.safeParse(json);
      if (valRes.success) {
        parsedData = valRes.data as ModelOutputParsed;
      } else {
        const repairMessages = [
          ...context.messages,
          { role: 'assistant' as const, content: rawText },
          {
            role: 'user' as const,
            content: `Your previous JSON output failed validation: ${valRes.error.message}. Please fix the JSON to strictly match the required schema.`,
          },
        ];

        const repairRes = await provider.complete({
          messages: repairMessages,
          json: true,
          temperature: 0.1,
        });

        if (repairRes.ok) {
          rawText = repairRes.data.text;
          const repairJson: unknown = JSON.parse(rawText);
          const repairVal = mentorModelOutputSchema.safeParse(repairJson);
          if (repairVal.success) {
            parsedData = repairVal.data as ModelOutputParsed;
          }
        }
      }
    } catch {
      parsedData = null;
    }

    if (!parsedData) {
      degraded = 'plain_text';
      parsedData = {
        summary: rawText.slice(0, 400),
        wins: [],
        gaps: [],
        advice: [],
        tomorrow: { focus: 'Continue roadmap', adjustments: [] },
        memoryUpdate: 'Progress recorded via fallback.',
      };
    }

    const validSourceIds = new Set(sources.map((s) => s.id));

    const processedAdvice = (parsedData.advice || []).map((adv) => {
      let basis = adv.basis;
      let sourceIds = adv.sourceIds || [];
      if (basis === 'source') {
        const hasValidSources = sourceIds.some((id) => validSourceIds.has(id));
        if (!hasValidSources) {
          basis = 'interpretation';
          sourceIds = [];
        }
      } else {
        sourceIds = [];
      }
      return {
        text: adv.text,
        basis,
        sourceIds,
      };
    });

    const feedbackUuidPrefix = Math.random().toString(36).slice(2, 8);
    const processedAdjustments = (parsedData.tomorrow?.adjustments || []).map((adj, idx) => ({
      id: `A-${feedbackUuidPrefix}-${idx + 1}`,
      text: adj.text,
      kind: adj.kind,
      status: 'proposed' as const,
    }));

    const memoryUpdateWords = (parsedData.memoryUpdate || '')
      .trim()
      .split(/\s+/)
      .slice(0, 150)
      .join(' ');

    const feedback: MentorFeedback = {
      v: 1,
      roadmapId: input.roadmapId,
      date: input.date,
      summary: parsedData.summary,
      wins: parsedData.wins || [],
      gaps: parsedData.gaps || [],
      advice: processedAdvice,
      tomorrow: {
        focus: parsedData.tomorrow?.focus || '',
        adjustments: processedAdjustments,
      },
      memoryUpdate: memoryUpdateWords,
      sources,
      provider: providerId,
      model: modelName,
      promptVersion: PROMPT_VERSION,
      degraded,
      createdAt: this.deps.clock.now().toISOString(),
    };

    const savedId = this.deps.mentorRepo.saveFeedback(feedback);
    feedback.id = savedId;

    if (memoryUpdateWords) {
      this.deps.mentorRepo.saveMemory({
        roadmapId: input.roadmapId,
        asOfDate: input.date,
        summaryMd: memoryUpdateWords,
      });
    }

    return {
      ok: true,
      data: feedback,
    };
  }
}

export function createMentorService(deps: MentorServiceDeps): MentorService {
  return new StandardMentorService(deps);
}
