import type { ResearchQuery, Source, SourceAdapter, SettingsRepo } from '@rm/contracts';
import { truncateExcerpt } from '../normalize';

export class StackExchangeAdapter implements SourceAdapter {
  readonly id = 'stackexchange';

  constructor(
    private settings: SettingsRepo,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  enabled(): boolean {
    const s = this.settings.get();
    return s.research.enabled && s.research.stackexchange;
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

    const items = data.items || [];
    return items.map((item, idx) => ({
      id: `SE-${item.question_id || idx}`,
      url: item.link || 'https://stackoverflow.com',
      title: stripHtmlTags(item.title || 'Stack Overflow Question'),
      site: 'stackoverflow' as const,
      excerpt: truncateExcerpt(item.body || ''),
      score: item.score,
      answered: item.is_answered,
      createdAt: item.creation_date
        ? new Date(item.creation_date * 1000).toISOString().split('T')[0]
        : undefined,
    }));
  }
}

function stripHtmlTags(str: string): string {
  return str.replace(/<[^>]*>/g, '').trim();
}
