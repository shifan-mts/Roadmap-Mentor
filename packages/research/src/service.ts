import type {
  ResearchQuery,
  ResearchService,
  Source,
  SourceAdapter,
  SourceCacheRepo,
} from '@rm/contracts';
import { rankAndFilterSources } from './rank';

export class StandardResearchService implements ResearchService {
  constructor(
    private adapters: SourceAdapter[],
    private cacheRepo: SourceCacheRepo,
  ) {}

  async gather(q: ResearchQuery): Promise<{ sources: Source[]; warnings: string[] }> {
    const maxResults = q.maxResults ?? 5;
    const cacheKey = JSON.stringify({
      topic: q.topic,
      keywords: q.keywords,
      struggle: q.struggle,
      maxResults,
    });
    const TTL_24H = 24 * 60 * 60 * 1000;

    // Check cache first
    const cached = this.cacheRepo.get(cacheKey, TTL_24H);
    if (cached) {
      return { sources: cached, warnings: [] };
    }

    const enabledAdapters = this.adapters.filter((a) => a.enabled());
    if (enabledAdapters.length === 0) {
      return { sources: [], warnings: ['No research adapters enabled'] };
    }

    const warnings: string[] = [];
    const allSources: Source[] = [];

    // Run adapters in parallel with an 8s timeout each
    const promises = enabledAdapters.map(async (adapter) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const sources = await adapter.search(q, controller.signal);
        clearTimeout(timeoutId);
        return { adapterId: adapter.id, sources, error: null };
      } catch (err: unknown) {
        clearTimeout(timeoutId);
        const errorObj = err as { message?: string };
        return {
          adapterId: adapter.id,
          sources: [],
          error: errorObj.message || 'Unknown adapter error',
        };
      }
    });

    const results = await Promise.all(promises);

    for (const res of results) {
      if (res.error) {
        warnings.push(`Adapter ${res.adapterId} failed: ${res.error}`);
      } else {
        allSources.push(...res.sources);
      }
    }

    const ranked = rankAndFilterSources(allSources, q, maxResults);

    // Save to cache
    this.cacheRepo.put(cacheKey, ranked);

    return { sources: ranked, warnings };
  }
}
