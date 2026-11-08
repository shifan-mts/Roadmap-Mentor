import { describe, expect, it, vi } from 'vitest';
import { StackExchangeAdapter } from './adapters/stackexchange';
import { HackerNewsAdapter } from './adapters/hackernews';
import { stripHtml } from './normalize';
import { StandardResearchService } from './service';
import type { SettingsRepo, Source, SourceCacheRepo } from '@rm/contracts';
import fs from 'node:fs';
import path from 'node:path';

const mockSettings: SettingsRepo = {
  get: () => ({
    provider: 'ollama',
    models: {},
    ollamaUrl: 'http://127.0.0.1:11434',
    reminder: { enabled: false, time: '09:00', eveningCheck: false, eveningTime: '20:00' },
    research: { enabled: true, stackexchange: true, hackernews: true, reddit: false },
    theme: 'system',
    autostart: false,
    hideToTrayOnClose: false,
    confirmBeforeCloudSend: true,
  }),
  patch: (p) => ({ ...mockSettings.get(), ...p }),
};

describe('Research Package', () => {
  it('stripHtml cleans HTML and special characters', () => {
    const raw = '<p>Hello &amp; welcome to &quot;React&quot; &#39;world&#39;!</p>';
    expect(stripHtml(raw)).toBe('Hello & welcome to "React" \'world\'!');
  });

  it('StackExchangeAdapter parses fixture and strips HTML', async () => {
    const fixturePath = path.resolve(__dirname, '../fixtures/stackexchange.json');
    const fixtureData = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => fixtureData,
    });

    const adapter = new StackExchangeAdapter(mockSettings, fetchFn);
    const sources = await adapter.search({ topic: 'React hooks', keywords: ['state'] });

    expect(sources.length).toBe(1);
    expect(sources[0].title).toBe('How to use React hooks effectively?');
    expect(sources[0].excerpt).not.toContain('<p>');
    expect(sources[0].site).toBe('stackoverflow');
    expect(sources[0].answered).toBe(true);
  });

  it('HackerNewsAdapter parses fixture', async () => {
    const fixturePath = path.resolve(__dirname, '../fixtures/hackernews.json');
    const fixtureData = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => fixtureData,
    });

    const adapter = new HackerNewsAdapter(mockSettings, fetchFn);
    const sources = await adapter.search({ topic: 'State management', keywords: ['React'] });

    expect(sources.length).toBe(1);
    expect(sources[0].site).toBe('hackernews');
    expect(sources[0].score).toBe(120);
  });

  it('ResearchService handles adapter failure as warning and uses cache', async () => {
    const seAdapter = {
      id: 'stackexchange',
      enabled: () => true,
      search: async () => {
        throw new Error('Network timeout');
      },
    };

    const hnAdapter = {
      id: 'hackernews',
      enabled: () => true,
      search: async () => [
        {
          id: 'HN-1',
          url: 'https://news.ycombinator.com/item?id=1',
          title: 'React state management',
          site: 'hackernews' as const,
          excerpt: 'Detailed discussion about React state management and hooks.',
          score: 50,
        },
      ],
    };

    let cacheStore: Source[] | null = null;
    const mockCache: SourceCacheRepo = {
      get: () => cacheStore,
      put: (_, val) => {
        cacheStore = val;
      },
    };

    const service = new StandardResearchService([seAdapter, hnAdapter], mockCache);

    // First call: SE fails, HN succeeds
    const res1 = await service.gather({ topic: 'React', keywords: ['state'] });
    expect(res1.sources.length).toBe(1);
    expect(res1.warnings.length).toBe(1);
    expect(res1.warnings[0]).toContain('stackexchange failed');

    // Second call: Cache hit (warnings empty, cache skipped adapters)
    const res2 = await service.gather({ topic: 'React', keywords: ['state'] });
    expect(res2.sources.length).toBe(1);
    expect(res2.warnings.length).toBe(0);
  });
});
