import { describe, expect, it } from 'vitest';
import type { MentorModelOutput } from '@rm/contracts';
import {
  completion,
  fixedDate,
  makeServiceFixture,
  makeSource,
  providerError,
  validOutput,
} from './test-helpers';

const input = { roadmapId: 'roadmap', date: fixedDate };
const validJson = (overrides: Partial<MentorModelOutput> = {}): string =>
  JSON.stringify(validOutput(overrides));

describe('MentorService.run', () => {
  it('persists a happy-path feedback with valid source citations', async () => {
    const source = makeSource();
    const fixture = makeServiceFixture({
      completions: [
        completion(
          validJson({
            advice: [{ text: 'Use the hook guide.', basis: 'source', sourceIds: ['S1'] }],
            tomorrow: {
              focus: 'Practice',
              adjustments: [
                { text: 'Add exercise', kind: 'add_task' },
                { text: 'Reduce scope', kind: 'reduce_scope' },
              ],
            },
          }),
          'resolved-model',
        ),
      ],
      sources: [source],
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.summary).toBe('Solid progress today.');
    expect(result.data.model).toBe('resolved-model');
    expect(result.data.degraded).toBeUndefined();
    expect(result.data.sources).toEqual([source]);
    expect(result.data.advice).toEqual([
      { text: 'Use the hook guide.', basis: 'source', sourceIds: ['S1'] },
    ]);
    expect(result.data.tomorrow.adjustments).toHaveLength(2);
    expect(result.data.tomorrow.adjustments[0]).toMatchObject({
      text: 'Add exercise',
      kind: 'add_task',
      status: 'proposed',
    });
    expect(result.data.tomorrow.adjustments[0].id).toMatch(/^A-[0-9a-f]{8}-1$/);
    expect(result.data.tomorrow.adjustments[1].id).toMatch(/^A-[0-9a-f]{8}-2$/);
    expect(fixture.mentorRepo.saved).toEqual([result.data]);
    expect(fixture.mentorRepo.saved[0].id).toBe(1);
    expect(fixture.mentorRepo.memories[0].summaryMd).toBe(
      'Learned hooks; custom hooks need practice.',
    );
    expect(fixture.research.gather).toHaveBeenCalledWith({
      topic: 'roadmap',
      keywords: ['Custom hook'],
      struggle: 'Hooks are starting to click.',
    });
    expect(fixture.provider.complete).toHaveBeenCalledWith(
      expect.objectContaining({ json: true, temperature: 0.2 }),
    );
  });

  it('repairs invalid JSON once and stores the repaired output', async () => {
    const fixture = makeServiceFixture({
      completions: [
        completion('this is not json', 'first-model'),
        completion(validJson(), 'repair-model'),
      ],
      sources: [makeSource()],
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.summary).toBe('Solid progress today.');
    expect(result.data.model).toBe('repair-model');
    expect(result.data.degraded).toBeUndefined();
    expect(fixture.provider.complete).toHaveBeenCalledTimes(2);

    const repairMessages = fixture.provider.complete.mock.calls[1][0].messages;
    expect(repairMessages.at(-1).content).toContain('failed validation');
    expect(repairMessages.at(-2)).toEqual({ role: 'assistant', content: 'this is not json' });
  });

  it('falls back to raw plain text after a second invalid response', async () => {
    const fixture = makeServiceFixture({
      completions: [
        completion('not json', 'first-model'),
        completion('still not json', 'second-model'),
      ],
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.degraded).toBe('plain_text');
    expect(result.data.summary).toBe('still not json');
    expect(result.data.model).toBe('second-model');
    expect(result.data.advice).toEqual([]);
    expect(fixture.mentorRepo.saved).toHaveLength(1);
    expect(fixture.mentorRepo.memories).toHaveLength(1);
  });

  it('downgrades source advice with unknown ids and filters invalid ids', async () => {
    const fixture = makeServiceFixture({
      completions: [
        completion(
          validJson({
            advice: [
              { text: 'Unknown', basis: 'source', sourceIds: ['S9'] },
              { text: 'Mixed', basis: 'source', sourceIds: ['S1', 'S9'] },
            ],
          }),
        ),
      ],
      sources: [makeSource()],
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.advice).toEqual([
      { text: 'Unknown', basis: 'interpretation', sourceIds: [] },
      { text: 'Mixed', basis: 'source', sourceIds: ['S1'] },
    ]);
  });

  it('marks a run without sources as degraded no_sources', async () => {
    const fixture = makeServiceFixture({
      completions: [completion(validJson())],
      sources: [],
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.degraded).toBe('no_sources');
    expect(result.data.sources).toEqual([]);
  });

  it('returns provider errors and writes nothing', async () => {
    const fixture = makeServiceFixture({ completions: [providerError()] });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('RATE_LIMITED');
    expect(fixture.mentorRepo.saved).toEqual([]);
    expect(fixture.mentorRepo.memories).toEqual([]);
    expect(fixture.reportRepo.save).not.toHaveBeenCalled();
    expect(fixture.mentorRepo.setAdjustmentStatus).not.toHaveBeenCalled();
  });

  it('continues when research fails', async () => {
    const fixture = makeServiceFixture({
      completions: [completion(validJson())],
      researchError: new Error('research down'),
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.degraded).toBe('no_sources');
    expect(result.data.sources).toEqual([]);
    expect(fixture.mentorRepo.saved).toHaveLength(1);
  });

  it('skips research when disabled', async () => {
    const fixture = makeServiceFixture({
      completions: [completion(validJson())],
      settings: {
        research: { enabled: false, stackexchange: true, hackernews: true, reddit: false },
      },
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    expect(fixture.research.gather).not.toHaveBeenCalled();
  });

  it('returns NOT_FOUND without calling the provider when no report exists', async () => {
    const fixture = makeServiceFixture({ report: null });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('NOT_FOUND');
    expect(fixture.provider.complete).not.toHaveBeenCalled();
    expect(fixture.mentorRepo.saved).toEqual([]);
  });

  it('keeps memory updates at or below 150 words', async () => {
    const words = Array.from({ length: 150 }, (_, index) => `word${index}`).join(' ');
    const fixture = makeServiceFixture({
      completions: [completion(validJson({ memoryUpdate: words }))],
    });

    const result = await fixture.service.run(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.memoryUpdate.split(/\s+/)).toHaveLength(150);
    expect(fixture.mentorRepo.memories[0].summaryMd.split(/\s+/)).toHaveLength(150);
  });
});
