import { randomUUID } from 'node:crypto';
import type {
  AppSettings,
  Clock,
  DailyReport,
  MentorFeedback,
  MentorModelOutput,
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
import type { BuiltContext } from '../context/build';
import { buildMentorContext } from '../context/build';
import { PROMPT_VERSION } from '../prompts/version';
import { fallbackModelOutput } from './fallback';
import { normalizeAdvice, parseMentorModelOutput, trimMemoryUpdate } from './validate';

export interface MentorServiceDeps {
  registry: ProviderRegistry;
  researchService: ResearchService;
  reportRepo: ReportRepo;
  mentorRepo: MentorRepo;
  settingsRepo: SettingsRepo;
  clock: Clock;
}

function notFound(input: MentorRunInput): Result<never> {
  return {
    ok: false,
    error: {
      code: 'NOT_FOUND',
      message: `No report found for ${input.roadmapId} on ${input.date}`,
    },
  };
}

function promptText(context: BuiltContext): string {
  return context.messages
    .map((message) => `${message.role.toUpperCase()}:\n${message.content}`)
    .join('\n\n');
}

export class StandardMentorService implements MentorService {
  constructor(private deps: MentorServiceDeps) {}

  private async gatherSources(
    report: DailyReport,
    input: MentorRunInput,
    settings: AppSettings,
  ): Promise<Source[]> {
    if (!settings.research.enabled || input.withResearch === false) return [];

    const missed = report.missed.map((task) => task.title);
    const keywords = missed.length > 0 ? missed : report.done.map((task) => task.title);

    try {
      const result = await this.deps.researchService.gather({
        topic: input.roadmapId,
        keywords,
        struggle: report.userNote,
      });
      return result.sources;
    } catch {
      return [];
    }
  }

  private buildContext(
    input: MentorRunInput,
    report: DailyReport,
    sources: Source[],
  ): BuiltContext {
    const memory = this.deps.mentorRepo.latestMemory(input.roadmapId);
    const history = this.deps.reportRepo.recent(input.roadmapId, 3, input.date).map((item) => ({
      report: item,
      feedback: this.deps.mentorRepo.getForDate(input.roadmapId, item.date),
    }));

    return buildMentorContext({ memory, history, todayReport: report, sources });
  }

  async preview(input: MentorRunInput): Promise<Result<MentorPreview>> {
    const report = this.deps.reportRepo.get(input.roadmapId, input.date);
    if (!report) return notFound(input);

    const settings = this.deps.settingsRepo.get();
    const providerId = input.providerId ?? settings.provider;
    const sources = await this.gatherSources(report, input, settings);
    const context = this.buildContext(input, report, sources);

    return {
      ok: true,
      data: {
        promptText: promptText(context),
        approxTokens: context.approxTokens,
        sources: context.sources,
        providerId,
      },
    };
  }

  async run(input: MentorRunInput): Promise<Result<MentorFeedback>> {
    const report = this.deps.reportRepo.get(input.roadmapId, input.date);
    if (!report) return notFound(input);

    const settings = this.deps.settingsRepo.get();
    const providerId = input.providerId ?? settings.provider;
    const provider = this.deps.registry.get(providerId);
    const sources = await this.gatherSources(report, input, settings);
    const context = this.buildContext(input, report, sources);
    const includedSources = context.sources;

    const completion = await provider.complete({
      messages: context.messages,
      json: true,
      temperature: 0.2,
    });
    if (!completion.ok) return { ok: false, error: completion.error };

    let rawText = completion.data.text;
    let model = completion.data.model;
    let parsed = parseMentorModelOutput(rawText);

    if (!parsed.output) {
      const repair = await provider.complete({
        messages: [
          ...context.messages,
          { role: 'assistant', content: rawText },
          {
            role: 'user',
            content: `Your previous JSON failed validation: ${parsed.error ?? 'invalid JSON'}. Return only corrected JSON matching the schema.`,
          },
        ],
        json: true,
        temperature: 0.1,
      });

      if (repair.ok) {
        rawText = repair.data.text;
        model = repair.data.model;
        parsed = parseMentorModelOutput(rawText);
      }
    }

    let degraded: MentorFeedback['degraded'];
    let output: MentorModelOutput;

    if (parsed.output) {
      output = parsed.output;
    } else {
      degraded = 'plain_text';
      output = fallbackModelOutput(rawText);
    }

    if (!degraded && includedSources.length === 0) degraded = 'no_sources';

    const adjustmentPrefix = randomUUID().slice(0, 8);
    const memoryUpdate = trimMemoryUpdate(output.memoryUpdate);
    const feedback: MentorFeedback = {
      v: 1,
      roadmapId: input.roadmapId,
      date: input.date,
      summary: output.summary,
      wins: output.wins,
      gaps: output.gaps,
      advice: normalizeAdvice(output.advice, includedSources),
      tomorrow: {
        focus: output.tomorrow.focus,
        adjustments: output.tomorrow.adjustments.map((adjustment, index) => ({
          id: `A-${adjustmentPrefix}-${index + 1}`,
          text: adjustment.text,
          kind: adjustment.kind,
          status: 'proposed',
        })),
      },
      memoryUpdate,
      sources: includedSources,
      provider: providerId,
      model,
      promptVersion: PROMPT_VERSION,
      createdAt: this.deps.clock.now().toISOString(),
      ...(degraded ? { degraded } : {}),
    };

    feedback.id = this.deps.mentorRepo.saveFeedback(feedback);
    if (memoryUpdate) {
      this.deps.mentorRepo.saveMemory({
        roadmapId: input.roadmapId,
        asOfDate: input.date,
        summaryMd: memoryUpdate,
      });
    }

    return { ok: true, data: feedback };
  }
}

export function createMentorService(deps: MentorServiceDeps): MentorService {
  return new StandardMentorService(deps);
}
