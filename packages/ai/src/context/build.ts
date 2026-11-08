import type {
  ChatMessage,
  DailyReport,
  MemorySummary,
  MentorFeedback,
  Source,
} from '@rm/contracts';
import { escapeDelimiters, estimateTokens } from './budget';
import { formatCompactReport } from './compact';
import { SYSTEM_PROMPT } from '../prompts/system';

const MAX_HISTORY_ITEMS = 3;
const DEFAULT_MAX_TOKENS = 2500;

export interface BuildContextInput {
  memory?: MemorySummary | null;
  history: Array<{ report: DailyReport; feedback?: MentorFeedback | null }>;
  todayReport: DailyReport;
  sources: Source[];
  maxTokens?: number;
}

export interface BuiltContext {
  messages: ChatMessage[];
  approxTokens: number;
  sources: Source[];
}

function renderHistory(history: BuildContextInput['history']): string {
  if (history.length === 0) return 'No recent history.';

  return history
    .map((item) => {
      const report = escapeDelimiters(formatCompactReport(item.report));
      const feedback = item.feedback
        ? `Feedback: ${escapeDelimiters(item.feedback.summary)}\nFocus: ${escapeDelimiters(item.feedback.tomorrow.focus)}`
        : 'Feedback: none';
      return `${report}\n${feedback}`;
    })
    .join('\n---\n');
}

function renderSources(sources: Source[]): string {
  if (sources.length === 0) return 'No external sources.';

  return sources
    .map(
      (source) =>
        `[${source.id}] ${escapeDelimiters(source.title)} - ${escapeDelimiters(source.url)}\n${escapeDelimiters(source.excerpt)}`,
    )
    .join('\n\n');
}

function assemble(
  memory: MemorySummary | null | undefined,
  includeMemory: boolean,
  history: BuildContextInput['history'],
  todayText: string,
  sources: Source[],
): string {
  const sections: string[] = [];

  if (includeMemory) {
    const memoryText = memory?.summaryMd ? escapeDelimiters(memory.summaryMd) : 'No prior memory.';
    sections.push(`### Long-term Memory\n<memory>\n${memoryText}\n</memory>`);
  }

  sections.push(`### Recent History\n<history>\n${renderHistory(history)}\n</history>`);
  sections.push(`### Today's Report\n<journal>\n${todayText}\n</journal>`);
  sections.push(`### Research Sources\n<sources>\n${renderSources(sources)}\n</sources>`);

  return sections.join('\n\n');
}

export function buildMentorContext(input: BuildContextInput): BuiltContext {
  const maxTokens = Math.max(1, input.maxTokens ?? DEFAULT_MAX_TOKENS);
  const activeSources = [...input.sources];
  const activeHistory = input.history.slice(0, MAX_HISTORY_ITEMS);
  let includeMemory = true;
  const todayText = escapeDelimiters(formatCompactReport(input.todayReport));

  while (true) {
    const userContent = assemble(
      input.memory,
      includeMemory,
      activeHistory,
      todayText,
      activeSources,
    );
    const approxTokens = estimateTokens(SYSTEM_PROMPT + userContent);
    const canTrim = activeSources.length > 0 || activeHistory.length > 0 || includeMemory;

    if (approxTokens <= maxTokens || !canTrim) {
      return {
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
        approxTokens,
        sources: activeSources,
      };
    }

    if (activeSources.length > 0) {
      activeSources.pop();
    } else if (activeHistory.length > 0) {
      activeHistory.pop();
    } else {
      includeMemory = false;
    }
  }
}
