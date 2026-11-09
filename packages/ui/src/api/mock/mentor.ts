import type {
  AppApi,
  MentorAdjustment,
  MentorAdvice,
  MentorFeedback,
  MentorRunInput,
  ProviderId,
} from '@rm/contracts';

import { SOURCES } from './data';
import { allTaskViews, dayForDate, isHidden, type MockState } from './state';
import { fail, ok } from './util';

const FALLBACK_MODELS: Record<ProviderId, string> = {
  ollama: 'llama3.1:8b',
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o-mini',
  claude: 'claude-3-5-haiku-latest',
};

export function createMentorApi(state: MockState): AppApi['mentor'] {
  const modelOf = (provider: ProviderId) =>
    state.settings.models[provider] ?? FALLBACK_MODELS[provider];

  const tasksFor = (date: string) =>
    allTaskViews(state).filter((task) => task.scheduledDate === date && !isHidden(state, task.key));

  const sourcesFor = (input: MentorRunInput) => {
    const enabled = input.withResearch ?? state.settings.research.enabled;
    return enabled ? SOURCES : [];
  };

  const promptFor = (input: MentorRunInput): string => {
    const day = dayForDate(state, input.date);
    const items = tasksFor(input.date)
      .map((task) => `- [${task.status}] ${task.title}`)
      .join('\n');
    return [
      `Roadmap: ${state.meta.title} (${state.meta.durationDays} days)`,
      `Date: ${input.date}${day ? ` — day ${day}` : ''}`,
      'Tasks:',
      items || '- no tasks scheduled',
      '',
      'You are a supportive but direct mentor. Return JSON with summary, wins, gaps, advice, tomorrow and memoryUpdate.',
    ].join('\n');
  };

  const buildFeedback = (input: MentorRunInput): MentorFeedback => {
    const day = dayForDate(state, input.date);
    const tasks = tasksFor(input.date);
    const done = tasks.filter((task) => task.status === 'done');
    const missed = tasks.filter(
      (task) => task.status === 'pending' && task.scheduledDate < state.today,
    );
    const skipped = tasks.filter((task) => task.status === 'skipped');
    const provider = input.providerId ?? state.settings.provider;
    const sources = sourcesFor(input);
    const nextDay = day ? state.days[day] : undefined;

    const advice: MentorAdvice[] = [
      {
        text: 'Timebox each task and stop when the timer ends; unfinished work moves to tomorrow.',
        basis: missed.length > 0 ? 'source' : 'interpretation',
        sourceIds: missed.length > 0 && sources.length > 0 ? [sources[0]?.id ?? 'S1'] : [],
      },
      {
        text: 'Write one sentence about what blocked you before closing the day.',
        basis: 'interpretation' as const,
        sourceIds: [],
      },
    ];

    const adjustments: MentorAdjustment[] = [
      {
        id: `adj-${state.feedback.length + 1}-1`,
        text: 'Reduce tomorrow to two must-do tasks and one optional stretch task.',
        kind: 'reduce_scope',
        status: 'proposed',
      },
    ];
    if (missed.length > 0) {
      adjustments.push({
        id: `adj-${state.feedback.length + 1}-2`,
        text: `Move "${missed[0]?.title ?? 'the missed task'}" to tomorrow morning.`,
        kind: 'move_task',
        status: 'proposed',
      });
    }

    return {
      v: 1,
      id: Math.max(0, ...state.feedback.map((item) => item.id ?? 0)) + 1,
      roadmapId: state.meta.id,
      date: input.date,
      summary:
        done.length === 0
          ? 'Nothing was completed on this day, so the priority is restarting with a smaller scope.'
          : `You completed ${done.length} of ${tasks.length} tasks${day ? ` on day ${day}` : ''}. Keep the pace, but protect time for revision.`,
      wins: done.slice(0, 3).map((task) => `Finished: ${task.title}`),
      gaps: [
        ...missed
          .slice(0, 2)
          .map((task) => `Still pending from ${task.scheduledDate}: ${task.title}`),
        ...skipped.slice(0, 1).map((task) => `Skipped: ${task.title}`),
      ],
      advice,
      tomorrow: {
        focus: nextDay ? nextDay.title : 'Consolidate what you have built so far.',
        adjustments,
      },
      memoryUpdate: `On day ${day ?? '–'} you completed ${done.length} of ${tasks.length} tasks. ${
        missed.length > 0
          ? 'Unfinished work is the main risk; keep tomorrow smaller.'
          : 'Momentum is good.'
      }`,
      sources,
      provider,
      model: modelOf(provider),
      promptVersion: 'v1',
      degraded: sources.length === 0 ? 'no_sources' : undefined,
      createdAt: new Date().toISOString(),
    };
  };

  return {
    async preview(input) {
      const promptText = promptFor(input);
      return ok({
        promptText,
        approxTokens: Math.ceil(promptText.length / 4),
        sources: sourcesFor(input),
        providerId: input.providerId ?? state.settings.provider,
      });
    },

    async run(input) {
      if (input.roadmapId !== state.meta.id) {
        return fail('NOT_FOUND', `Unknown roadmap "${input.roadmapId}"`);
      }
      const feedback = buildFeedback(input);
      state.feedback = [feedback, ...state.feedback.filter((item) => item.date !== feedback.date)];
      return ok(feedback);
    },

    async get(roadmapId, date) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      return ok(state.feedback.find((item) => item.date === date) ?? null);
    },

    async history(roadmapId, n = 5) {
      if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
      return ok([...state.feedback].sort((a, b) => b.date.localeCompare(a.date)).slice(0, n));
    },

    async decide(adjustmentId, decision) {
      for (const feedback of state.feedback) {
        const adjustment = feedback.tomorrow.adjustments.find((item) => item.id === adjustmentId);
        if (adjustment) {
          adjustment.status = decision;
          return ok(undefined);
        }
      }
      return fail('NOT_FOUND', `Unknown adjustment "${adjustmentId}"`);
    },

    memory: {
      async get(roadmapId) {
        if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
        return ok(state.memory);
      },
      async save(roadmapId, summaryMd) {
        if (roadmapId !== state.meta.id) return fail('NOT_FOUND', `Unknown roadmap "${roadmapId}"`);
        if (!summaryMd.trim()) return fail('VALIDATION', 'Memory summary cannot be empty');
        state.memory = {
          roadmapId,
          version: (state.memory?.version ?? 0) + 1,
          asOfDate: state.today,
          summaryMd: summaryMd.trim(),
          createdAt: new Date().toISOString(),
        };
        return ok(state.memory);
      },
    },
  };
}
