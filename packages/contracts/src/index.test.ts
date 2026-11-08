import { describe, expect, it } from 'vitest';

import {
  CONTRACT_VERSION,
  appSettingsSchema,
  journalInputSchema,
  mentorModelOutputSchema,
} from './index';

describe('contracts', () => {
  it('exposes contract version 1', () => {
    expect(CONTRACT_VERSION).toBe(1);
  });

  it('accepts a complete AppSettings object', () => {
    const settings = {
      activeRoadmapId: 'small-roadmap',
      provider: 'ollama',
      models: { ollama: 'llama3.1' },
      ollamaUrl: 'http://127.0.0.1:11434',
      reminder: { enabled: true, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
      research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
      theme: 'system',
      autostart: false,
      hideToTrayOnClose: true,
      confirmBeforeCloudSend: true,
    } as const;

    expect(appSettingsSchema.parse(settings)).toEqual(settings);
  });

  it('rejects an invalid reminder time', () => {
    const result = appSettingsSchema.safeParse({
      provider: 'ollama',
      models: {},
      ollamaUrl: 'http://127.0.0.1:11434',
      reminder: { enabled: true, time: '25:99', eveningCheck: false, eveningTime: '20:00' },
      research: { enabled: false, stackexchange: false, hackernews: false, reddit: false },
      theme: 'dark',
      autostart: false,
      hideToTrayOnClose: false,
      confirmBeforeCloudSend: true,
    });

    expect(result.success).toBe(false);
  });

  it('accepts a journal input with difficulty and actual minutes', () => {
    const input = { taskKey: 'D01-T01', difficulty: 4, actualMin: 45 } as const;

    expect(journalInputSchema.parse(input)).toEqual(input);
  });

  it('rejects journal difficulty outside 1 to 5', () => {
    expect(journalInputSchema.safeParse({ taskKey: 'D01-T01', difficulty: 6 }).success).toBe(false);
  });

  it('accepts a mentor model output with at most four advice items', () => {
    const output = {
      summary: 'Solid progress today.',
      wins: ['Finished the parser'],
      gaps: ['Skipped tests'],
      advice: [{ text: 'Write a failing test first.', basis: 'interpretation', sourceIds: [] }],
      tomorrow: { focus: 'Tests', adjustments: [{ text: 'Add 30m for tests', kind: 'add_task' }] },
      memoryUpdate: 'The parser is done; testing is the next focus.',
    };

    expect(mentorModelOutputSchema.parse(output)).toEqual(output);
  });

  it('rejects more than four advice items', () => {
    const advice = Array.from({ length: 5 }, () => ({
      text: 'Do something',
      basis: 'interpretation' as const,
      sourceIds: [],
    }));

    const result = mentorModelOutputSchema.safeParse({
      summary: 'Summary',
      wins: [],
      gaps: [],
      advice,
      tomorrow: { focus: 'Focus', adjustments: [] },
      memoryUpdate: 'Short memory.',
    });

    expect(result.success).toBe(false);
  });
});
