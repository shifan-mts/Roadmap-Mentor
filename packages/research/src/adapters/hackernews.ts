import type { ResearchQuery, Source, SourceAdapter, SettingsRepo } from '@rm/contracts';
import { stripHtml, truncateExcerpt } from '../normalize';

export class HackerNewsAdapter implements SourceAdapter {
  readonly id = 'hackernews';

  constructor(
    private settings: SettingsRepo,
    private fetchFn: typeof globalThis.fetch,
  ) {}

  enabled(): boolean {
    const settings = this.settings.get();
    return settings.research.enabled && settings.research.hackernews;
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

    return (data.hits ?? []).map((hit, index) => {
      const title = hit.title ?? hit.story_title ?? 'Hacker News Discussion';
      const link =
        hit.url ??
        hit.story_url ??
        (hit.objectID
          ? `https://news.ycombinator.com/item?id=${hit.objectID}`
          : 'https://news.ycombinator.com');
      const text = hit.comment_text ?? hit.title ?? '';

      return {
        id: `HN-${hit.objectID ?? index}`,
        url: link,
        title: stripHtml(title),
        site: 'hackernews' as const,
        excerpt: truncateExcerpt(text),
        score: hit.points,
        createdAt: hit.created_at?.split('T')[0],
      };
    });
  }
}
