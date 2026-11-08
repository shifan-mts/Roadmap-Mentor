import { describe, expect, it } from 'vitest';
import { fixedDate, makeServiceFixture, makeSource } from './test-helpers';

const input = { roadmapId: 'roadmap', date: fixedDate };

describe('MentorService.preview', () => {
  it('builds the prompt without calling the provider', async () => {
    const source = makeSource();
    const fixture = makeServiceFixture({ sources: [source] });

    const result = await fixture.service.preview(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.providerId).toBe('ollama');
    expect(result.data.sources).toEqual([source]);
    expect(result.data.promptText).toContain('SYSTEM:');
    expect(result.data.promptText).toContain('React hooks guide');
    expect(result.data.promptText).toContain('D12-T01');
    expect(fixture.provider.complete).not.toHaveBeenCalled();
    expect(fixture.mentorRepo.saved).toEqual([]);
  });

  it('respects an explicit provider override', async () => {
    const fixture = makeServiceFixture();

    const result = await fixture.service.preview({ ...input, providerId: 'gemini' });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.providerId).toBe('gemini');
  });

  it('does not fail when research fails', async () => {
    const fixture = makeServiceFixture({ researchError: new Error('offline') });

    const result = await fixture.service.preview(input);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.sources).toEqual([]);
  });

  it('returns NOT_FOUND when no report exists', async () => {
    const fixture = makeServiceFixture({ report: null });

    const result = await fixture.service.preview(input);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('NOT_FOUND');
    expect(fixture.research.gather).not.toHaveBeenCalled();
  });

  it('skips research when withResearch is false', async () => {
    const fixture = makeServiceFixture({ sources: [makeSource()] });

    const result = await fixture.service.preview({ ...input, withResearch: false });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.sources).toEqual([]);
    expect(fixture.research.gather).not.toHaveBeenCalled();
  });
});
