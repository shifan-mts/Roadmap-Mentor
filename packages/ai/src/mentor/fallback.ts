import type { MentorAdvice, MentorModelOutput } from '@rm/contracts';

const BULLET = /^(?:[-*•]|\d+[.)])\s+/;

/**
 * Last-resort structuring of a plain-text model response. Models that ignore
 * the JSON contract still often use bullet lists, so surface those as advice
 * instead of leaving the Advice section empty.
 */
export function fallbackModelOutput(raw: string): MentorModelOutput {
  const text = raw.trim();
  const summary = text.slice(0, 400) || 'No valid mentor response.';

  const advice: MentorAdvice[] = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => BULLET.test(line))
    .map((line) => line.replace(BULLET, '').trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((item) => ({ text: item.slice(0, 300), basis: 'interpretation', sourceIds: [] }));

  return {
    summary,
    wins: [],
    gaps: [],
    advice,
    tomorrow: { focus: 'Continue roadmap', adjustments: [] },
    memoryUpdate: 'Progress recorded via fallback.',
  };
}
