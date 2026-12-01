import type { MentorAdvice, MentorModelOutput, Source } from '@rm/contracts';
import { mentorModelOutputSchema } from '@rm/contracts';

const TOP_LEVEL_KEYS = ['summary', 'wins', 'gaps', 'advice', 'tomorrow', 'memoryUpdate'];
const ADVICE_KEYS = ['text', 'basis', 'sourceIds'];
const TOMORROW_KEYS = ['focus', 'adjustments'];
const ADJUSTMENT_KEYS = ['text', 'kind'];

export interface ParsedModelOutput {
  output: MentorModelOutput | null;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Models often wrap JSON in ```json fences even when asked not to. */
function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function hasOnlyKeys(value: unknown, keys: string[]): boolean {
  return isRecord(value) && Object.keys(value).every((key) => keys.includes(key));
}

function hasUnknownFields(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!hasOnlyKeys(value, TOP_LEVEL_KEYS)) return true;
  if (
    Array.isArray(value.advice) &&
    !value.advice.every((item) => hasOnlyKeys(item, ADVICE_KEYS))
  ) {
    return true;
  }
  if (isRecord(value.tomorrow)) {
    if (!hasOnlyKeys(value.tomorrow, TOMORROW_KEYS)) return true;
    if (
      Array.isArray(value.tomorrow.adjustments) &&
      !value.tomorrow.adjustments.every((item) => hasOnlyKeys(item, ADJUSTMENT_KEYS))
    ) {
      return true;
    }
  }
  return false;
}

export function parseMentorModelOutput(raw: string): ParsedModelOutput {
  let json: unknown;
  try {
    json = JSON.parse(stripCodeFences(raw));
  } catch (error: unknown) {
    return {
      output: null,
      error: error instanceof Error ? error.message : 'Response was not valid JSON',
    };
  }

  if (hasUnknownFields(json)) {
    return { output: null, error: 'Response contains fields outside the mentor schema' };
  }

  const parsed = mentorModelOutputSchema.safeParse(json);
  if (!parsed.success) return { output: null, error: parsed.error.message };
  return { output: parsed.data };
}

export function normalizeAdvice(
  advice: MentorModelOutput['advice'],
  sources: Source[],
): MentorAdvice[] {
  const validIds = new Set(sources.map((source) => source.id));

  return advice.map((item) => {
    if (item.basis !== 'source') {
      return { text: item.text, basis: 'interpretation', sourceIds: [] };
    }

    const sourceIds = item.sourceIds.filter((id) => validIds.has(id));
    if (sourceIds.length === 0) {
      return { text: item.text, basis: 'interpretation', sourceIds: [] };
    }

    return { text: item.text, basis: 'source', sourceIds };
  });
}

export function trimMemoryUpdate(text: string): string {
  return text.trim().split(/\s+/).filter(Boolean).slice(0, 150).join(' ');
}
