import type { MentorModelOutput } from '@rm/contracts';

export function fallbackModelOutput(raw: string): MentorModelOutput {
  const summary = raw.trim().slice(0, 400) || 'No valid mentor response.';

  return {
    summary,
    wins: [],
    gaps: [],
    advice: [],
    tomorrow: { focus: 'Continue roadmap', adjustments: [] },
    memoryUpdate: 'Progress recorded via fallback.',
  };
}
