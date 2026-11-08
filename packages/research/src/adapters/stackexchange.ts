import type { ResearchQuery, Source, SourceAdapter, SettingsRepo } from '@rm/contracts';
import { stripHtml, truncateExcerpt } from '../normalize';

export class StackExchangeAdapter implements SourceAdapter {
  readonly id = 'stackexchange';

  constructor(
    private settings: SettingsRepo,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  enabled(): boolean {
    const settings = this.settings.get();
    return settings.research.enabled && settings.research.stackexchange;
  }

  async search(q: ResearchQuery, signal?: AbortSignal): Promise<Source[]> {
    if (!this.enabled()) return [];

    const queryParts = [q.topic, ...q.keywords, q.struggle].filter(Boolean);
    const searchQuery = encodeURIComponent(queryParts.join(' '));
    const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&q=${searchQuery}&filter=withbody`;

    const resp = await this.fetchFn(url, { signal });
    if (!resp.ok) {
      throw new Error(`StackExchange API error: ${resp.status} ${resp.statusText}`);
    }

    const data = (await resp.json()) as {
      items?: Array<{
        question_id?: number;
        title?: string;
        link?: string;
        body?: string;
        score?: number;
        is_answered?: boolean;
        creation_date?: number;
      }>;
      quota_remaining?: number;
      backoff?: number;
    };

    if (data.backoff) {
      throw new Error(`StackExchange requested a ${data.backoff}s backoff`);
    }
    if (data.quota_remaining === 0) {
      throw new Error('StackExchange quota exhausted');
    }

    return (data.items ?? []).map((item, index) => ({
      id: `SE-${item.question_id ?? index}`,
      url: item.link ?? `https://stackoverflow.com/questions/${item.question_id ?? ''}`,
      title: stripHtml(item.title ?? 'Stack Overflow Question'),
      site: 'stackoverflow' as const,
      excerpt: truncateExcerpt(item.body ?? ''),
      score: item.score,
      answered: item.is_answered,
      createdAt: item.creation_date
        ? new Date(item.creation_date * 1000).toISOString().split('T')[0]
        : undefined,
    }));
  }
}
