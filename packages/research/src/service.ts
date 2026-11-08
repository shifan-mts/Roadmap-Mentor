import type {
  Clock,
  ResearchQuery,
  ResearchService,
  Source,
  SourceAdapter,
  SourceCacheRepo,
} from '@rm/contracts';
import { rankAndFilterSources } from './rank';

const ADAPTER_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface AdapterResult {
  adapterId: string;
  sources: Source[];
  error: string | null;
}

async function runAdapter(adapter: SourceAdapter, q: ResearchQuery): Promise<AdapterResult> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new Error(`timed out after ${ADAPTER_TIMEOUT_MS}ms`));
    }, ADAPTER_TIMEOUT_MS);
  });

  try {
    const sources = await Promise.race([adapter.search(q, controller.signal), timeout]);
    return { adapterId: adapter.id, sources, error: null };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown adapter error';
    return { adapterId: adapter.id, sources: [], error: message };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function cacheKey(q: ResearchQuery, maxResults: number): string {
  return JSON.stringify({
    topic: q.topic,
    keywords: [...q.keywords].sort(),
    struggle: q.struggle,
    maxResults,
  });
}

export interface ResearchServiceDeps {
  adapters: SourceAdapter[];
  cache: SourceCacheRepo;
  clock: Clock;
  fetch?: typeof globalThis.fetch;
}

export class StandardResearchService implements ResearchService {
  constructor(
    private adapters: SourceAdapter[],
    private cacheRepo: SourceCacheRepo,
    private clock: Clock,
  ) {}

  async gather(q: ResearchQuery): Promise<{ sources: Source[]; warnings: string[] }> {
    const maxResults = q.maxResults ?? 5;
    const key = cacheKey(q, maxResults);

    try {
      const cached = this.cacheRepo.get(key, CACHE_TTL_MS);
      if (cached) return { sources: cached, warnings: [] };
    } catch {
      // A cache failure must not block a fresh research run.
    }

    const enabled = this.adapters.filter((adapter) => adapter.enabled());
    if (enabled.length === 0) {
      return { sources: [], warnings: ['No research adapters enabled'] };
    }

    const warnings: string[] = [];
    const allSources: Source[] = [];
    const results = await Promise.all(enabled.map((adapter) => runAdapter(adapter, q)));

    for (const result of results) {
      if (result.error) {
        warnings.push(`Adapter ${result.adapterId} failed: ${result.error}`);
      } else {
        allSources.push(...result.sources);
      }
    }

    const ranked = rankAndFilterSources(allSources, q, maxResults, this.clock.now());

    try {
      this.cacheRepo.put(key, ranked);
    } catch {
      // Cache writes are best effort; the caller still gets fresh sources.
    }

    return { sources: ranked, warnings };
  }
}

export function createResearchService(deps: ResearchServiceDeps): ResearchService {
  return new StandardResearchService(deps.adapters, deps.cache, deps.clock);
}
