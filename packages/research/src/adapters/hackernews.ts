import type { ResearchQuery, Source, SourceAdapter, SettingsRepo } from '@rm/contracts';
import { truncateExcerpt } from '../normalize';

export class HackerNewsAdapter implements SourceAdapter {
  readonly id = 'hackernews';

  constructor(
    private settings: SettingsRepo,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  enabled(): boolean {
    const s = this.settings.get();
    return s.research.enabled && s.research.hackernews;
  }

  async search(q: ResearchQuery, signal?: AbortSignal): Promise<Source[]> {
    if (!this.enabled()) return [];

    const queryParts = [q.topic, ...q.keywords].filter(Boolean);
    const searchQuery = encodeURIComponent(queryParts.join(' '));
    const url = `https://hn.algolia.com/api/v1/search?query=${searchQuery}&tags=(story,comment)`;

    const resp = await this.fetchFn(url, { signal });
    if (!resp.ok) {
      throw new Error(`HackerNews API error: ${resp.status} ${resp.statusText}`);
    }

    const data = (await resp.json()) as {
      hits?: Array<{
        objectID?: string;
        title?: string;
        story_title?: string;
        url?: string;
        story_url?: string;
        comment_text?: string;
        points?: number;
        created_at?: string;
      }>;
    };

    const hits = data.hits || [];
    return hits.map((hit, idx) => {
      const title = hit.title || hit.story_title || 'Hacker News Discussion';
      const link =
        hit.url || hit.story_url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      const text = hit.comment_text || hit.title || '';
      const createdAt = hit.created_at ? hit.created_at.split('T')[0] : undefined;

      return {
        id: `HN-${hit.objectID || idx}`,
        url: link,
        title: stripHtmlTags(title),
        site: 'hackernews' as const,
        excerpt: truncateExcerpt(text),
        score: hit.points,
        createdAt,
      };
    });
  }
}

function stripHtmlTags(str: string): string {
  return str.replace(/<[^>]*>/g, '').trim();
}
