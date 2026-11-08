import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResearchQuery, Source, SourceAdapter, SourceCacheRepo } from '@rm/contracts';
import { StandardResearchService, createResearchService } from './service';
import { fixedClock, makeCache, makeSource } from './test-helpers';

const query: ResearchQuery = { topic: 'React', keywords: ['hooks', 'state'] };

function adapter(
  id: string,
  search: (q: ResearchQuery, signal?: AbortSignal) => Promise<Source[]>,
): SourceAdapter {
  return { id, enabled: () => true, search };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('StandardResearchService', () => {
  it('turns adapter failures into warnings and still returns sources', async () => {
    const service = new StandardResearchService(
      [
        adapter('stackexchange', async () => {
          throw new Error('Network timeout');
        }),
        adapter('hackernews', async () => [makeSource({ url: 'https://example.com/hn' })]),
      ],
      makeCache(),
      fixedClock(),
    );

    const result = await service.gather(query);

    expect(result.sources).toHaveLength(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('stackexchange failed');
  });

  it('uses the cache and skips adapters on a hit', async () => {
    const search = vi.fn(async () => [makeSource()]);
    const service = new StandardResearchService(
      [adapter('custom', search)],
      makeCache(),
      fixedClock(),
    );

    const first = await service.gather(query);
    const second = await service.gather(query);

    expect(first.sources).toEqual(second.sources);
    expect(second.warnings).toEqual([]);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('uses a stable cache key regardless of keyword order', async () => {
    const search = vi.fn(async () => [makeSource()]);
    const service = new StandardResearchService(
      [adapter('custom', search)],
      makeCache(),
      fixedClock(),
    );

    await service.gather({ topic: 'React', keywords: ['state', 'hooks'] });
    await service.gather({ topic: 'React', keywords: ['hooks', 'state'] });

    expect(search).toHaveBeenCalledTimes(1);
  });

  it('returns a warning when no adapters are enabled', async () => {
    const disabled: SourceAdapter = {
      id: 'disabled',
      enabled: () => false,
      search: async () => [],
    };
    const service = new StandardResearchService([disabled], makeCache(), fixedClock());

    const result = await service.gather(query);

    expect(result.sources).toEqual([]);
    expect(result.warnings[0]).toContain('No research adapters enabled');
  });

  it('times out a hanging adapter without rejecting', async () => {
    vi.useFakeTimers();
    const service = new StandardResearchService(
      [
        adapter('hanging', () => new Promise<Source[]>(() => undefined)),
        adapter('fast', async () => [makeSource()]),
      ],
      makeCache(),
      fixedClock(),
    );

    const pending = service.gather(query);
    await vi.advanceTimersByTimeAsync(8_000);
    const result = await pending;

    expect(result.sources).toHaveLength(1);
    expect(result.warnings[0]).toContain('timed out');
  });

  it('filters old low-value sources using the injected clock', async () => {
    const service = new StandardResearchService(
      [
        adapter('custom', async () => [
          makeSource({ url: 'https://example.com/old', createdAt: '2010-01-01', score: 5 }),
          makeSource({ url: 'https://example.com/new', createdAt: '2026-01-01', score: 5 }),
        ]),
      ],
      makeCache(),
      fixedClock('2026-11-08T12:00:00.000Z'),
    );

    const result = await service.gather(query);

    expect(result.sources.map((source) => source.url)).toEqual(['https://example.com/new']);
  });

  it('survives cache read and write failures', async () => {
    const brokenCache: SourceCacheRepo = {
      get: () => {
        throw new Error('cache read failed');
      },
      put: () => {
        throw new Error('cache write failed');
      },
    };
    const service = new StandardResearchService(
      [adapter('custom', async () => [makeSource()])],
      brokenCache,
      fixedClock(),
    );

    const result = await service.gather(query);

    expect(result.sources).toHaveLength(1);
    expect(result.warnings).toEqual([]);
  });

  it('accepts a new adapter without changing the service', async () => {
    const service = createResearchService({
      adapters: [adapter('future-reddit', async () => [makeSource({ site: 'reddit' })])],
      cache: makeCache(),
      clock: fixedClock(),
    });

    const result = await service.gather(query);

    expect(result.sources[0].site).toBe('reddit');
  });
});
