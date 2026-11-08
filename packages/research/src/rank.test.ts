import { describe, expect, it } from 'vitest';
import { rankAndFilterSources } from './rank';
import { makeSource } from './test-helpers';

const now = new Date('2026-11-08T12:00:00.000Z');
const query = { topic: 'React', keywords: ['hooks', 'state'] };

describe('rankAndFilterSources', () => {
  it('deduplicates by normalized URL and keeps the stronger copy', () => {
    const result = rankAndFilterSources(
      [
        makeSource({ id: 'a', url: 'https://EXAMPLE.com/post/', score: 5, title: 'React' }),
        makeSource({ id: 'b', url: 'https://example.com/post', score: 20, title: 'React' }),
      ],
      query,
      5,
      now,
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'S1', score: 20 });
  });

  it('drops short excerpts, very low scores and old low-value posts', () => {
    const result = rankAndFilterSources(
      [
        makeSource({ url: 'https://example.com/short', excerpt: 'short' }),
        makeSource({ url: 'https://example.com/low', score: -6 }),
        makeSource({
          url: 'https://example.com/old',
          createdAt: '2010-01-01',
          score: 10,
        }),
        makeSource({
          url: 'https://example.com/old-gem',
          createdAt: '2010-01-01',
          score: 60,
        }),
        makeSource({ url: 'https://example.com/fresh', createdAt: '2026-01-01' }),
      ],
      query,
      10,
      now,
    );

    expect(result.map((source) => source.url)).toEqual([
      'https://example.com/old-gem',
      'https://example.com/fresh',
    ]);
  });

  it('ranks answered, keyword-matching and recent posts above weaker ones', () => {
    const result = rankAndFilterSources(
      [
        makeSource({
          url: 'https://example.com/answered',
          answered: true,
          title: 'React hooks question',
        }),
        makeSource({
          url: 'https://example.com/recent',
          createdAt: '2026-11-01',
          title: 'React state discussion',
        }),
        makeSource({
          url: 'https://example.com/old',
          createdAt: '2019-01-01',
          title: 'React state',
        }),
      ],
      query,
      5,
      now,
    );

    expect(result.map((source) => source.url)).toEqual([
      'https://example.com/answered',
      'https://example.com/recent',
      'https://example.com/old',
    ]);
  });

  it('assigns S ids in rank order and respects maxResults', () => {
    const sources = Array.from({ length: 7 }, (_, index) =>
      makeSource({
        url: `https://example.com/${index}`,
        excerpt: `A detailed excerpt number ${index}`,
        score: index,
      }),
    );

    const result = rankAndFilterSources(sources, query, 3, now);

    expect(result).toHaveLength(3);
    expect(result.map((source) => source.id)).toEqual(['S1', 'S2', 'S3']);
    expect(result[0].score).toBe(6);
  });

  it('uses URL as a deterministic tie-breaker', () => {
    const result = rankAndFilterSources(
      [
        makeSource({ url: 'https://example.com/b', score: 10 }),
        makeSource({ url: 'https://example.com/a', score: 10 }),
      ],
      query,
      5,
      now,
    );

    expect(result.map((source) => source.url)).toEqual([
      'https://example.com/a',
      'https://example.com/b',
    ]);
  });

  it('ignores sources without a URL', () => {
    const result = rankAndFilterSources(
      [makeSource({ url: '' }), makeSource({ url: 'https://example.com/ok' })],
      query,
      5,
      now,
    );

    expect(result).toHaveLength(1);
    expect(result[0].url).toBe('https://example.com/ok');
  });
});
