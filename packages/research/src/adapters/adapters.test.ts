import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { HackerNewsAdapter } from './hackernews';
import { StackExchangeAdapter } from './stackexchange';
import { jsonResponse, makeSettings } from '../test-helpers';

type FetchMock = ReturnType<typeof vi.fn>;

const asFetch = (fetchFn: FetchMock): typeof globalThis.fetch =>
  fetchFn as unknown as typeof globalThis.fetch;

function fixture(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), 'utf8'),
  ) as unknown;
}

describe('StackExchangeAdapter', () => {
  it('parses the recorded fixture and strips HTML', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(fixture('stackexchange.json')));
    const adapter = new StackExchangeAdapter(makeSettings(), asFetch(fetchFn));

    const sources = await adapter.search({ topic: 'React hooks', keywords: ['state'] });

    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      id: 'SE-12345',
      title: 'How to use React hooks effectively?',
      site: 'stackoverflow',
      answered: true,
      score: 42,
      createdAt: '2023-11-14',
    });
    expect(sources[0].excerpt).not.toContain('<p>');
    expect(sources[0].excerpt).not.toContain('<b>');
    expect(sources[0].excerpt).toContain('React hooks');
    expect(fetchFn.mock.calls[0][0]).toContain('q=React%20hooks%20state');
  });

  it('decodes entities in titles and keeps excerpts within 600 chars', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [
          {
            question_id: 7,
            title: '<b>Tom &amp; Jerry</b>',
            link: 'https://stackoverflow.com/q/7',
            body: `<p>${'x'.repeat(900)}</p>`,
            score: 1,
            is_answered: false,
          },
        ],
      }),
    );
    const adapter = new StackExchangeAdapter(makeSettings(), asFetch(fetchFn));

    const sources = await adapter.search({ topic: 'cartoons', keywords: [] });

    expect(sources[0].title).toBe('Tom & Jerry');
    expect(sources[0].excerpt.length).toBe(600);
  });

  it('honours backoff and exhausted quota', async () => {
    const adapterWith = (payload: unknown): StackExchangeAdapter => {
      const fetchFn = vi.fn().mockResolvedValue(jsonResponse(payload));
      return new StackExchangeAdapter(makeSettings(), asFetch(fetchFn));
    };

    await expect(
      adapterWith({ items: [], backoff: 30 }).search({ topic: 'x', keywords: [] }),
    ).rejects.toThrow('backoff');
    await expect(
      adapterWith({ items: [], quota_remaining: 0 }).search({ topic: 'x', keywords: [] }),
    ).rejects.toThrow('quota');
  });

  it('returns nothing when disabled without calling fetch', async () => {
    const fetchFn = vi.fn();
    const adapter = new StackExchangeAdapter(
      makeSettings({ stackexchange: false }),
      asFetch(fetchFn),
    );

    expect(adapter.enabled()).toBe(false);
    await expect(adapter.search({ topic: 'x', keywords: [] })).resolves.toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('HackerNewsAdapter', () => {
  it('parses the recorded fixture', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(fixture('hackernews.json')));
    const adapter = new HackerNewsAdapter(makeSettings(), asFetch(fetchFn));

    const sources = await adapter.search({ topic: 'State management', keywords: ['React'] });

    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      id: 'HN-98765',
      title: 'Show HN: A new tool for state management',
      site: 'hackernews',
      score: 120,
      createdAt: '2026-11-01',
    });
    expect(sources[0].excerpt).toContain('React hooks');
    expect(fetchFn.mock.calls[0][0]).toContain('query=State%20management%20React');
  });

  it('strips HTML from titles and comment text', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        hits: [
          {
            objectID: '1',
            title: '<i>Ask HN</i>',
            comment_text: '<p>Use &quot;hooks&quot; &amp; keep state local.</p>',
            points: 3,
            created_at: '2026-10-02T10:00:00.000Z',
          },
        ],
      }),
    );
    const adapter = new HackerNewsAdapter(makeSettings(), asFetch(fetchFn));

    const sources = await adapter.search({ topic: 'React', keywords: [] });

    expect(sources[0].title).toBe('Ask HN');
    expect(sources[0].excerpt).toBe('Use "hooks" & keep state local.');
  });

  it('returns nothing when disabled without calling fetch', async () => {
    const fetchFn = vi.fn();
    const adapter = new HackerNewsAdapter(makeSettings({ hackernews: false }), asFetch(fetchFn));

    expect(adapter.enabled()).toBe(false);
    await expect(adapter.search({ topic: 'x', keywords: [] })).resolves.toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
