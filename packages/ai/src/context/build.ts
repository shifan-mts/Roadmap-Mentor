import type { DailyReport, MemorySummary, MentorFeedback, Source } from '@rm/contracts';
import { escapeDelimiters, estimateTokens } from './budget';
import { SYSTEM_PROMPT } from '../prompts/system';

export interface BuildContextInput {
  memory?: MemorySummary | null;
  history: Array<{ report: DailyReport; feedback?: MentorFeedback | null }>;
  todayReport: DailyReport;
  sources: Source[];
  maxTokens?: number; // default ~2500 tokens (approx 10000 chars)
}

export function buildMentorContext(input: BuildContextInput): {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  approxTokens: number;
  sources: Source[];
} {
  const maxTokens = input.maxTokens ?? 2500;

  const memoryText = input.memory?.summaryMd
    ? escapeDelimiters(input.memory.summaryMd)
    : 'No prior memory.';

  // Today's report (NEVER trimmed)
  const todayText = escapeDelimiters(JSON.stringify(input.todayReport, null, 2));

  // Recent history (last up to 3)
  const historyItems = input.history.slice(0, 3).map((item) => {
    return `Report: ${JSON.stringify(item.report)}\nFeedback: ${item.feedback ? JSON.stringify(item.feedback.summary) : 'None'}`;
  });

  // Sources (trimmed first if over budget)
  const activeSources = [...input.sources];

  let assembledUserContent = '';
  let sourcesText = '';

  while (true) {
    sourcesText = activeSources
      .map(
        (s) =>
          `[${s.id}] ${escapeDelimiters(s.title)} - ${escapeDelimiters(s.url)}\n${escapeDelimiters(s.excerpt)}`,
      )
      .join('\n\n');

    assembledUserContent = [
      `### Long-term Memory\n<memory>\n${memoryText}\n</memory>`,
      `### Recent History\n<history>\n${historyItems.join('\n---\n')}\n</history>`,
      `### Today's Report\n<today>\n${todayText}\n</today>`,
      `### Research Sources\n<sources>\n${sourcesText}\n</sources>`,
    ].join('\n\n');

    const totalChars = SYSTEM_PROMPT.length + assembledUserContent.length;
    const tokens = estimateTokens(totalChars);

    if (tokens <= maxTokens || activeSources.length === 0) {
      break;
    }

    // Trim sources from the end first
    activeSources.pop();
  }

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: assembledUserContent },
  ];

  return {
    messages,
    approxTokens: estimateTokens(SYSTEM_PROMPT + assembledUserContent),
    sources: activeSources,
  };
}
